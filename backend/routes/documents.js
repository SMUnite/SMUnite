const express = require('express');
const router = express.Router();
const multer = require('multer');
const { createClient } = require('@supabase/supabase-js');
const Document = require('../models/Document');
const ActivityLog = require('../models/ActivityLog');
const { protect, staffOrAdmin } = require('../middleware/auth');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Supabase client ΓÇö service role key for server-side uploads
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

// Multer — store in memory (no disk), then upload to Supabase
const ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ACCEPTED_EXTENSIONS = new Set(['.pdf', '.doc', '.docx']);

const fileFilter = (req, file, cb) => {
  const ext = require('path').extname(file.originalname).toLowerCase();
  if (ACCEPTED_MIME_TYPES.has(file.mimetype) && ACCEPTED_EXTENSIONS.has(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF and Word documents (.doc, .docx) are accepted.'));
  }
};

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 }, fileFilter });

// Helper: upload buffer to Supabase Storage, return public URL
const uploadToSupabase = async (file) => {
  const filename = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`;
  const { data, error } = await supabase.storage
    .from('documents')
    .upload(filename, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });
  if (error) throw new Error(`Supabase upload failed: ${error.message}`);
  const { data: urlData } = supabase.storage.from('documents').getPublicUrl(filename);
  return { path: filename, url: urlData.publicUrl };
};

// Helper: delete file from Supabase Storage
const deleteFromSupabase = async (filePath) => {
  if (!filePath) return;
  await supabase.storage.from('documents').remove([filePath]);
};

// GET /api/documents
router.get('/', protect, async (req, res) => {
  try {
    const { type, types, status, search, year, partnerId, applicantId, includeArchived } = req.query;
    const filter = {};

    // By default hide archived documents; pass ?includeArchived=true to show all
    if (includeArchived !== 'true') {
      filter.isArchived = { $ne: true };
    }

    if (types) {
      filter.type = { $in: types.split(',').map(t => t.trim()) };
    } else if (type && type !== 'All') {
      filter.type = type;
    }
    if (status     && status !== 'All') filter.status = status;
    if (year)                           filter.year   = Number(year);
    if (search)                         filter.documentName = { $regex: escapeRegex(search), $options: 'i' };
    if (partnerId)                      filter.partner   = partnerId;
    if (applicantId)                    filter.applicant = applicantId;

    const docs = await Document.find(filter)
      .populate('partner',   'institutionName country')
      .populate('applicant', 'studentName school')
      .sort({ createdAt: -1 });
    res.json(docs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/documents/stats
router.get('/stats', protect, async (req, res) => {
  try {
    const total  = await Document.countDocuments();
    const byType = await Document.aggregate([
      { $group: { _id: '$type', count: { $sum: 1 } } },
    ]);
    res.json({ total, byType });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/documents/storage
// Returns total bytes stored across all uploaded documents and a 50 GB cap.
router.get('/storage', protect, async (req, res) => {
  try {
    const docs = await Document.find(
      { fileSize: { $exists: true, $nin: ['', '0 MB', '0.0 MB', null] } },
      'fileSize'
    );

    // fileSize is stored as a human-readable string like "2.4 MB" or "512.0 KB"
    const parseBytes = (str) => {
      if (!str) return 0;
      const match = str.match(/([\d.]+)\s*(KB|MB|GB|B)?/i);
      if (!match) return 0;
      const value = parseFloat(match[1]);
      const unit  = (match[2] || 'B').toUpperCase();
      const multipliers = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 };
      return value * (multipliers[unit] || 1);
    };

    const usedBytes = docs.reduce((sum, d) => sum + parseBytes(d.fileSize), 0);
    const capBytes  = 50 * 1024 ** 3; // 50 GB hard cap
    const usedMB    = usedBytes / 1024 ** 2;
    const usedGB    = usedBytes / 1024 ** 3;

    // Use MB when under 1 GB so small uploads show a non-zero value
    const displayUsed = usedGB >= 1
      ? `${usedGB.toFixed(2)} GB`
      : `${usedMB.toFixed(1)} MB`;

    const percent = parseFloat(((usedBytes / capBytes) * 100).toFixed(2));

    res.json({
      usedBytes,
      capBytes,
      usedGB:      parseFloat(usedGB.toFixed(4)),
      capGB:       50,
      displayUsed, // e.g. "3.2 MB" or "1.45 GB"
      displayCap:  '50 GB',
      percent,     // e.g. 0.01 for a small file
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/documents (with file upload)
router.post('/', protect, staffOrAdmin, upload.single('file'), async (req, res) => {
  try {
    const body = { ...req.body };
    if (!body.partner)   delete body.partner;
    if (!body.applicant) delete body.applicant;

    let filePath = '';
    let fileUrl  = '';
    let fileSize = '0 MB';

    if (req.file) {
      const uploaded = await uploadToSupabase(req.file);
      filePath = uploaded.path;
      fileUrl  = uploaded.url;
      fileSize = `${(req.file.size / (1024 * 1024)).toFixed(1)} MB`;
    }

    const doc = await Document.create({
      ...body,
      filePath,
      externalLink: fileUrl || body.externalLink || '',
      fileSize,
      uploadedBy:       req.user._id,
      uploadedByName:   req.user.name,
    });

    await doc.populate('partner',   'institutionName country');
    await doc.populate('applicant', 'studentName school');

    await ActivityLog.create({
      action:          'Document Upload',
      description:     `Uploaded "${doc.documentName}"${doc.partner ? ` for ${doc.partner.institutionName}` : ''}`,
      performedBy:     req.user._id,
      performedByName: req.user.name,
      relatedTo:       doc.documentName,
      category:        'Document Upload',
    });

    res.status(201).json(doc);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/documents/:id
router.put('/:id', protect, staffOrAdmin, upload.single('file'), async (req, res) => {
  try {
    const body = { ...req.body };
    if (!body.partner)   delete body.partner;
    if (!body.applicant) delete body.applicant;

    // Capture before-state for audit trail
    const existing = await Document.findById(req.params.id);
    const previousValue = existing ? {
      documentName: existing.documentName,
      status: existing.status,
      type: existing.type,
    } : undefined;

    if (req.file) {
      // Delete old file from Supabase if it exists
      if (existing?.filePath) await deleteFromSupabase(existing.filePath);

      const uploaded = await uploadToSupabase(req.file);
      body.filePath    = uploaded.path;
      body.externalLink = uploaded.url;
      body.fileSize    = `${(req.file.size / (1024 * 1024)).toFixed(1)} MB`;
    }

    const doc = await Document.findByIdAndUpdate(req.params.id, body, { new: true })
      .populate('partner',   'institutionName country')
      .populate('applicant', 'studentName school');

    if (!doc) return res.status(404).json({ message: 'Document not found' });

    const newValue = {
      documentName: doc.documentName,
      status: doc.status,
      type: doc.type,
    };

    try {
      await ActivityLog.create({
        action: 'Document Updated',
        description: `Updated document "${doc.documentName}"`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: doc.documentName,
        category: 'Document Upload',
        previousValue,
        newValue,
      });
    } catch (logErr) {
      console.error('ActivityLog error (document update):', logErr.message);
    }

    res.json(doc);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/documents/:id/archive
router.put('/:id/archive', protect, async (req, res) => {
  try {
    const doc = await Document.findByIdAndUpdate(
      req.params.id,
      { isArchived: true },
      { new: true }
    ).populate('partner', 'institutionName country').populate('applicant', 'studentName school');
    if (!doc) return res.status(404).json({ message: 'Document not found' });
    try {
      await ActivityLog.create({
        action: 'Document Archived',
        description: `Archived document "${doc.documentName}"`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: doc.documentName,
        category: 'Document Upload',
      });
    } catch (logErr) {
      console.error('ActivityLog error (document archive):', logErr.message);
    }
    res.json(doc);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/documents/:id/unarchive
router.put('/:id/unarchive', protect, async (req, res) => {
  try {
    const doc = await Document.findByIdAndUpdate(
      req.params.id,
      { isArchived: false },
      { new: true }
    ).populate('partner', 'institutionName country').populate('applicant', 'studentName school');
    if (!doc) return res.status(404).json({ message: 'Document not found' });
    try {
      await ActivityLog.create({
        action: 'Document Unarchived',
        description: `Unarchived document "${doc.documentName}"`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: doc.documentName,
        category: 'Document Upload',
      });
    } catch (logErr) {
      console.error('ActivityLog error (document unarchive):', logErr.message);
    }
    res.json(doc);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/documents/:id
router.delete('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const doc = await Document.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Document not found' });
    // Remove the uploaded file from Supabase Storage
    if (doc.filePath) await deleteFromSupabase(doc.filePath);
    try {
      await ActivityLog.create({
        action: 'Document Deleted',
        description: `Deleted document "${doc.documentName}"`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: doc.documentName,
        category: 'Other',
      });
    } catch (logErr) {
      console.error('ActivityLog error (document delete):', logErr.message);
    }
    res.json({ message: 'Document deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;

// Handle multer file-filter errors (wrong file type)
// eslint-disable-next-line no-unused-vars
router.use((err, req, res, next) => {
  if (err && err.message && err.message.includes('Only PDF')) {
    return res.status(400).json({ message: err.message });
  }
  if (err) return res.status(500).json({ message: err.message });
  next();
});
