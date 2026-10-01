const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Document = require('../models/Document');
const ActivityLog = require('../models/ActivityLog');
const { protect } = require('../middleware/auth');

// Multer storage config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename:    (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});
const upload = multer({ storage });

// GET /api/documents
router.get('/', protect, async (req, res) => {
  try {
    const { type, types, status, search, year, partnerId, applicantId } = req.query;
    const filter = {};

    if (types) {
      filter.type = { $in: types.split(',').map(t => t.trim()) };
    } else if (type && type !== 'All') {
      filter.type = type;
    }
    if (status     && status !== 'All') filter.status = status;
    if (year)                           filter.year   = Number(year);
    if (search)                         filter.documentName = { $regex: search, $options: 'i' };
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
router.post('/', protect, upload.single('file'), async (req, res) => {
  try {
    const body = { ...req.body };

    // Normalise: empty string ObjectIds should be undefined so Mongoose doesn't error
    if (!body.partner)   delete body.partner;
    if (!body.applicant) delete body.applicant;

    const fileSize = req.file
      ? `${(req.file.size / (1024 * 1024)).toFixed(1)} MB`
      : '0 MB';

    const doc = await Document.create({
      ...body,
      filePath:         req.file ? req.file.path : '',
      fileSize,
      uploadedBy:       req.user._id,
      uploadedByName:   req.user.name,
    });

    // Populate refs before returning so the UI gets names immediately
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
router.put('/:id', protect, upload.single('file'), async (req, res) => {
  try {
    const body = { ...req.body };
    if (!body.partner)   delete body.partner;
    if (!body.applicant) delete body.applicant;

    // If a new file was uploaded, update file fields and delete the old file
    if (req.file) {
      const existing = await Document.findById(req.params.id);
      if (existing?.filePath) {
        const oldPath = path.resolve(__dirname, '..', existing.filePath.replace(/\\/g, '/'));
        fs.unlink(oldPath, () => {}); // silent — file may already be gone
      }
      body.filePath = req.file.path;
      body.fileSize = `${(req.file.size / (1024 * 1024)).toFixed(1)} MB`;
    }

    const doc = await Document.findByIdAndUpdate(req.params.id, body, { new: true })
      .populate('partner',   'institutionName country')
      .populate('applicant', 'studentName school');

    if (!doc) return res.status(404).json({ message: 'Document not found' });
    res.json(doc);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/documents/:id
router.delete('/:id', protect, async (req, res) => {
  try {
    const doc = await Document.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Document not found' });
    // Remove the uploaded file from disk if it exists
    if (doc.filePath) {
      const fullPath = path.resolve(__dirname, '..', doc.filePath.replace(/\\/g, '/'));
      fs.unlink(fullPath, () => {}); // silent — don't fail if already missing
    }
    res.json({ message: 'Document deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
