const express = require('express');
const router = express.Router();
const https = require('https');
const http = require('http');
const Partner = require('../models/Partner');
const Applicant = require('../models/Applicant');
const Document = require('../models/Document');
const ActivityLog = require('../models/ActivityLog');
const RenewalHistory = require('../models/RenewalHistory');
const Event = require('../models/Event');
const ChedActivity = require('../models/ChedActivity');
const { protect, staffOrAdmin, adminOnly } = require('../middleware/auth');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Parse lat/lng from a full Google Maps URL
const parseGoogleMapsLink = (url) => {
  if (!url) return null;
  // @lat,lng,zoom pattern  (standard map links)
  let m = url.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
  if (m) return { latitude: parseFloat(m[1]), longitude: parseFloat(m[2]) };
  // ?q=lat,lng pattern
  m = url.match(/[?&]q=(-?\d+\.?\d*),(-?\d+\.?\d*)/);
  if (m) return { latitude: parseFloat(m[1]), longitude: parseFloat(m[2]) };
  // !3d<lat>!4d<lng> pattern  (place page links embed coords this way)
  m = url.match(/!3d(-?\d+\.?\d*).*?!4d(-?\d+\.?\d*)/);
  if (m) return { latitude: parseFloat(m[1]), longitude: parseFloat(m[2]) };
  // ll=lat,lng pattern
  m = url.match(/[?&]ll=(-?\d+\.?\d*),(-?\d+\.?\d*)/);
  if (m) return { latitude: parseFloat(m[1]), longitude: parseFloat(m[2]) };
  // OpenStreetMap: #map=zoom/lat/lng
  m = url.match(/#map=\d+\/(-?\d+\.?\d*)\/(-?\d+\.?\d*)/);
  if (m) return { latitude: parseFloat(m[1]), longitude: parseFloat(m[2]) };
  // OpenStreetMap: ?mlat=lat&mlon=lng
  m = url.match(/[?&]mlat=(-?\d+\.?\d*).*?[?&]mlon=(-?\d+\.?\d*)/);
  if (m) return { latitude: parseFloat(m[1]), longitude: parseFloat(m[2]) };
  // Plain lat,lng pair (e.g. copied directly from Google Maps "What's here?")
  m = url.match(/^(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)$/);
  if (m) return { latitude: parseFloat(m[1]), longitude: parseFloat(m[2]) };
  return null;
};

// Allowlist of trusted map domains ΓÇö prevents SSRF via arbitrary URLs
const ALLOWED_MAP_HOSTS = [
  'maps.google.com', 'www.google.com', 'google.com',
  'maps.app.goo.gl', 'goo.gl',
  'www.openstreetmap.org', 'openstreetmap.org',
];

const isAllowedMapUrl = (url) => {
  try {
    const { hostname } = new URL(url);
    return ALLOWED_MAP_HOSTS.includes(hostname);
  } catch { return false; }
};

// Follow redirects (for short links like maps.app.goo.gl) and return final URL
const resolveRedirect = (url) =>
  new Promise((resolve) => {
    if (!isAllowedMapUrl(url)) return resolve(url); // block non-map URLs
    try {
      const lib = url.startsWith('https') ? https : http;
      lib.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
        if (res.headers.location) {
          resolve(res.headers.location);
        } else {
          resolve(url);
        }
        res.destroy();
      }).on('error', () => resolve(url));
    } catch {
      resolve(url);
    }
  });

// Resolve a Google Maps link (short or full) to coordinates
const resolveCoords = async (url) => {
  if (!url) return null;
  // Try parsing directly first
  let coords = parseGoogleMapsLink(url);
  if (coords) return coords;
  // Follow redirects for short links OR place page links (which may redirect to a URL with @lat,lng)
  if (url.includes('goo.gl') || url.includes('maps.app') || url.includes('/maps/place/')) {
    const resolved = await resolveRedirect(url);
    coords = parseGoogleMapsLink(resolved);
    if (coords) return coords;
  }
  return null;
};

// Helper: compute effective status based on expiration date
const effectiveStatus = (partner) => {
  // Terminated partners keep their status regardless of expiry
  if (partner.mouStatus === 'Terminated') return 'Terminated';
  if (partner.expirationDate) {
    const now = new Date();
    const expiry = new Date(partner.expirationDate);
    if (expiry < now) return 'Expired';
    // Within 90 days and currently Active → show as Expiring Soon
    const ninetyDaysFromNow = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
    if (expiry <= ninetyDaysFromNow && partner.mouStatus === 'Active') return 'Expiring Soon';
  }
  return partner.mouStatus;
};

// Attach computed status to every partner object
const withEffectiveStatus = (partners) =>
  partners.map(p => {
    const obj = p.toJSON();
    obj.mouStatus = effectiveStatus(p);
    return obj;
  });

// GET /api/partners
// GET /api/partners
router.get('/', protect, async (req, res) => {
  try {
    const { region, collabType, mouStatus, search, sort } = req.query;
    const filter = {};
    if (region && region !== 'All') filter.region = region;
    if (collabType && collabType !== 'All') filter.collabType = collabType;
    if (search) filter.institutionName = { $regex: escapeRegex(search), $options: 'i' };

    // Sort mapping
    const sortMap = {
      'name-asc':      { institutionName:  1 },
      'name-desc':     { institutionName: -1 },
      'dateSigned-desc': { dateSigned: -1, createdAt: -1 },
      'dateSigned-asc':  { dateSigned:  1, createdAt:  1 },
      'added-desc':    { createdAt: -1 },
      'added-asc':     { createdAt:  1 },
    };
    const sortObj = sortMap[sort] || { institutionName: 1 };

    let partners = await Partner.find(filter)
      .collation({ locale: 'en', strength: 2 })
      .sort(sortObj);

    // Compute effective status
    let result = withEffectiveStatus(partners);

    // Filter by effective status after computation
    if (mouStatus && mouStatus !== 'All') {
      result = result.filter(p => p.mouStatus === mouStatus);
    }

    // Attach applicant counts using a single aggregation
    const counts = await Applicant.aggregate([
      { $match: { partnerInstitution: { $in: partners.map(p => p._id) } } },
      { $group: { _id: '$partnerInstitution', count: { $sum: 1 } } },
    ]);
    const countMap = {};
    counts.forEach(c => { countMap[c._id.toString()] = c.count; });

    // Attach renewal counts
    const renewalCounts = await RenewalHistory.aggregate([
      { $match: { partner: { $in: partners.map(p => p._id) } } },
      { $group: { _id: '$partner', count: { $sum: 1 } } },
    ]);
    const renewalCountMap = {};
    renewalCounts.forEach(c => { renewalCountMap[c._id.toString()] = c.count; });

    result = result.map(p => ({
      ...p,
      applicantCount: countMap[p._id?.toString() || p.id] || 0,
      renewalCount:   renewalCountMap[p._id?.toString() || p.id] || 0,
    }));

    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/partners/stats
router.get('/stats', protect, async (req, res) => {
  try {
    const total = await Partner.countDocuments();
    const all = await Partner.find();
    const now = new Date();

    let active = 0, pending = 0, expired = 0;
    const regionMap = {};

    all.forEach(p => {
      const status = (p.expirationDate && new Date(p.expirationDate) < now)
        ? 'Expired'
        : p.mouStatus;
      if (status === 'Active') active++;
      else if (status === 'Pending') pending++;
      else expired++;
      regionMap[p.region] = (regionMap[p.region] || 0) + 1;
    });

    const byRegion = Object.entries(regionMap).map(([_id, count]) => ({ _id, count }));
    res.json({ total, active, pending, expired, byRegion });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/partners/:id/documents ΓÇö all documents linked to this partner
router.get('/:id/documents', protect, async (req, res) => {
  try {
    const docs = await Document.find({ partner: req.params.id }).sort({ createdAt: -1 });
    res.json(docs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/partners/:id/applicants ΓÇö all participants linked to this partner
router.get('/:id/applicants', protect, async (req, res) => {
  try {
    const applicants = await Applicant.find({ partnerInstitution: req.params.id })
      .sort({ createdAt: -1 });
    res.json(applicants);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/partners/:id/events ΓÇö events where this partner is a collaborator
router.get('/:id/events', protect, async (req, res) => {
  try {
    const events = await Event.find({ 'collaborators.partner': req.params.id })
      .sort({ startDate: -1, createdAt: -1 });
    res.json(events);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/partners/:id/chedactivities ΓÇö CHED activities linked to this partner
router.get('/:id/chedactivities', protect, async (req, res) => {
  try {
    const activities = await ChedActivity.find({
      'relatedPartners.partner': req.params.id,
    }).sort({ createdAt: -1 });
    res.json(activities);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/partners/:id/renewals ΓÇö all renewal records for a partner (newest first)
router.get('/:id/renewals', protect, async (req, res) => {
  try {
    const renewals = await RenewalHistory.find({ partner: req.params.id })
      .sort({ recordedDate: -1, dateConducted: -1, dateSigned: -1, createdAt: -1 });
    res.json(renewals);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/partners/:id/renewals ΓÇö log a new renewal or event/activity record
router.post('/:id/renewals', protect, staffOrAdmin, async (req, res) => {
  try {
    const partner = await Partner.findById(req.params.id);
    if (!partner) return res.status(404).json({ message: 'Partner not found' });

    const isEvent = req.body.entryType === 'Event/Activity';

    const renewal = await RenewalHistory.create({
      partner:    req.params.id,
      entryType:  req.body.entryType || 'Renewal',

      // Renewal fields ΓÇö use req.body first, fall back to partner data for Renewals only
      titleOfAgreement: req.body.titleOfAgreement || (!isEvent ? partner.titleOfAgreement : ''),
      documents:        req.body.documents        || (!isEvent ? partner.documents        : []),
      mouStatus:        req.body.mouStatus        || (!isEvent ? partner.mouStatus        : 'Active'),
      dateSigned:       req.body.dateSigned       || (!isEvent ? partner.dateSigned       : null),
      expirationDate:   req.body.expirationDate   || (!isEvent ? partner.expirationDate   : null),

      // Event fields
      activityName:         req.body.activityName         || '',
      activityType:         req.body.activityType         || null,
      dateConducted:        req.body.dateConducted        || null,
      participantsInvolved: req.body.participantsInvolved || '',
      description:          req.body.description         || '',

      // Shared
      notes:        req.body.notes        || '',
      recordedDate: req.body.recordedDate || null,
      renewedBy:    req.user._id,
      renewedByName: req.user.name,
    });

    // Only sync partner's live agreement fields for Renewal entries
    if (!isEvent) {
      const updateFields = {};
      if (req.body.mouStatus)        updateFields.mouStatus        = req.body.mouStatus;
      if (req.body.titleOfAgreement) updateFields.titleOfAgreement = req.body.titleOfAgreement;
      if (req.body.dateSigned)       updateFields.dateSigned       = req.body.dateSigned;
      if (req.body.expirationDate)   updateFields.expirationDate   = req.body.expirationDate;
      if (Object.keys(updateFields).length > 0) {
        await Partner.findByIdAndUpdate(req.params.id, updateFields);
      }
    }

    await ActivityLog.create({
      action: isEvent ? 'Event/Activity Logged' : 'Renewal Logged',
      description: isEvent
        ? `Logged event "${req.body.activityName || 'Activity'}" for ${partner.institutionName}`
        : `Logged renewal for ${partner.institutionName}`,
      performedBy:     req.user._id,
      performedByName: req.user.name,
      relatedTo:       partner.institutionName,
      category:        'Partner Updated',
    });

    res.status(201).json(renewal);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/partners/:id/renewals/:renewalId ΓÇö remove a renewal record
router.delete('/:id/renewals/:renewalId', protect, staffOrAdmin, async (req, res) => {
  try {
    const renewal = await RenewalHistory.findOneAndDelete({
      _id: req.params.renewalId,
      partner: req.params.id,
    });
    if (!renewal) return res.status(404).json({ message: 'Renewal record not found' });
    res.json({ message: 'Renewal record deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/partners/:id ΓÇö single partner by ID
router.get('/:id', protect, async (req, res) => {
  try {
    const partner = await Partner.findById(req.params.id);
    if (!partner) return res.status(404).json({ message: 'Partner not found' });
    res.json(partner);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/partners
router.post('/', protect, staffOrAdmin, async (req, res) => {
  try {
    const data = { ...req.body };

    // Duplicate check — block exact same institution name (case-insensitive)
    if (data.institutionName) {
      const existing = await Partner.findOne({
        institutionName: { $regex: `^${escapeRegex(data.institutionName.trim())}$`, $options: 'i' },
      });
      if (existing) {
        return res.status(409).json({
          message: `A partner named "${data.institutionName.trim()}" already exists.`,
        });
      }
    }

    // Auto-parse coordinates from Google Maps link if provided
    if (data.googleMapsLink) {
      const coords = await resolveCoords(data.googleMapsLink);
      if (coords) {
        data.latitude  = coords.latitude;
        data.longitude = coords.longitude;
      }
    }
    // Fall back to manually entered lat/lng if link parsing didn't yield coords
    if (!data.latitude && req.body.latitude)   data.latitude  = parseFloat(req.body.latitude);
    if (!data.longitude && req.body.longitude) data.longitude = parseFloat(req.body.longitude);
    const partner = await Partner.create(data);

    // Auto-log initial history entry when a partner is created
    await RenewalHistory.create({
      partner:          partner._id,
      titleOfAgreement: partner.titleOfAgreement || '',
      documents:        partner.documents        || [],
      mouStatus:        effectiveStatus(partner),
      dateSigned:       partner.dateSigned       || null,
      expirationDate:   partner.expirationDate   || null,
      notes:            'Initial partner record created.',
      recordedDate:     partner.dateSigned       || partner.createdAt,
      renewedBy:        req.user._id,
      renewedByName:    req.user.name,
    });

    await ActivityLog.create({
      action: 'Partner Added',
      description: `Created initial partner profile for ${partner.institutionName}`,
      performedBy: req.user._id,
      performedByName: req.user.name,
      relatedTo: partner.institutionName,
      category: 'Partner Added',
    });
    res.status(201).json(partner);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/partners/:id
router.put('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const data = { ...req.body };
    // Auto-parse coordinates from Google Maps link if provided
    if (data.googleMapsLink) {
      const coords = await resolveCoords(data.googleMapsLink);
      if (coords) {
        data.latitude  = coords.latitude;
        data.longitude = coords.longitude;
      }
    }
    // Fall back to manually entered lat/lng if link parsing didn't yield coords
    if (!data.latitude && req.body.latitude)   data.latitude  = parseFloat(req.body.latitude);
    if (!data.longitude && req.body.longitude) data.longitude = parseFloat(req.body.longitude);

    // Capture before-state for audit trail
    const before = await Partner.findById(req.params.id);

    // Compare fields and collect only what changed
    const TRACKED_FIELDS = [
      'institutionName', 'country', 'region', 'mouStatus', 'dateSigned', 'expirationDate',
      'titleOfAgreement', 'areasOfCollaboration', 'documents', 'implementingUnit',
      'schoolYear', 'disciplineCovered', 'natureOfCooperation', 'notes', 'website',
    ];

    const partner = await Partner.findByIdAndUpdate(req.params.id, data, { new: true });
    if (!partner) return res.status(404).json({ message: 'Partner not found' });

    // Build diff of only changed fields
    const previousValue = {};
    const newValue = {};
    if (before) {
      TRACKED_FIELDS.forEach(field => {
        const oldVal = before[field];
        const newVal = partner[field];
        const oldStr = JSON.stringify(oldVal);
        const newStr = JSON.stringify(newVal);
        if (oldStr !== newStr) {
          previousValue[field] = oldVal;
          newValue[field] = newVal;
        }
      });
    }

    try {
      await ActivityLog.create({
        action: 'Partner Updated',
        description: `Updated partner profile for ${partner.institutionName}`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: partner.institutionName,
        category: 'Partner Updated',
        previousValue: Object.keys(previousValue).length ? previousValue : undefined,
        newValue: Object.keys(newValue).length ? newValue : undefined,
      });
    } catch (logErr) {
      console.error('ActivityLog error (partner update):', logErr.message);
    }
    res.json(partner);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/partners/:id
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const partner = await Partner.findByIdAndDelete(req.params.id);
    if (!partner) return res.status(404).json({ message: 'Partner not found' });
    try {
      await ActivityLog.create({
        action: 'Partner Deleted',
        description: `Deleted partner: ${partner.institutionName}`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: partner.institutionName,
        category: 'Other',
      });
    } catch (logErr) {
      console.error('ActivityLog error (partner delete):', logErr.message);
    }
    res.json({ message: 'Partner deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/partners/:id/terminate — set status to Terminated
router.put('/:id/terminate', protect, staffOrAdmin, async (req, res) => {
  try {
    const { terminationDate, terminationReason } = req.body;
    const partner = await Partner.findByIdAndUpdate(
      req.params.id,
      {
        mouStatus:         'Terminated',
        terminationDate:   terminationDate || new Date(),
        terminationReason: terminationReason || '',
      },
      { new: true }
    );
    if (!partner) return res.status(404).json({ message: 'Partner not found' });

    await ActivityLog.create({
      action:          'Partnership Terminated',
      description:     `Partnership with ${partner.institutionName} was terminated.`,
      performedBy:     req.user._id,
      performedByName: req.user.name,
      relatedTo:       partner.institutionName,
      category:        'Partner Updated',
    });

    res.json(partner);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
