const express    = require('express');
const router     = express.Router();
const Membership = require('../models/Membership');
const ActivityLog = require('../models/ActivityLog');
const { protect, staffOrAdmin } = require('../middleware/auth');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/memberships
router.get('/', protect, async (req, res) => {
  try {
    const { status, type, search, sort } = req.query;
    const filter = {};
    if (status && status !== 'All') filter.membershipStatus = status;
    if (type   && type   !== 'All') filter.organizationType = type;
    if (search) filter.organizationName = { $regex: escapeRegex(search), $options: 'i' };

    const sortMap = {
      'name-asc':    { organizationName:  1 },
      'name-desc':   { organizationName: -1 },
      'joined-desc': { dateJoined: -1, createdAt: -1 },
      'joined-asc':  { dateJoined:  1, createdAt:  1 },
      'added-desc':  { createdAt:  -1 },
      'added-asc':   { createdAt:   1 },
    };
    const sortObj = sortMap[sort] || { organizationName: 1 };

    const memberships = await Membership.find(filter)
      .collation({ locale: 'en', strength: 2 })
      .sort(sortObj);
    res.json(memberships);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/memberships/stats
router.get('/stats', protect, async (req, res) => {
  try {
    const all = await Membership.find();
    const total    = all.length;
    const active   = all.filter(m => m.membershipStatus === 'Active').length;
    const inactive = all.filter(m => m.membershipStatus === 'Inactive').length;
    const expiring = all.filter(m => {
      if (!m.expiryDate) return false;
      const days = Math.ceil((new Date(m.expiryDate) - new Date()) / (1000 * 60 * 60 * 24));
      return days >= 0 && days <= 90;
    }).length;
    res.json({ total, active, inactive, expiring });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/memberships/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const m = await Membership.findById(req.params.id);
    if (!m) return res.status(404).json({ message: 'Membership not found' });
    res.json(m);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/memberships
router.post('/', protect, staffOrAdmin, async (req, res) => {
  try {
    const membership = await Membership.create({
      ...req.body,
      createdBy:     req.user._id,
      createdByName: req.user.name,
    });
    try {
      await ActivityLog.create({
        action: 'Membership Added',
        description: `Added membership to ${membership.organizationName}`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: membership.organizationName,
        category: 'User Action',
      });
    } catch (logErr) {
      console.error('ActivityLog error (membership add):', logErr.message);
    }
    res.status(201).json(membership);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/memberships/:id
router.put('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const membership = await Membership.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!membership) return res.status(404).json({ message: 'Membership not found' });
    try {
      await ActivityLog.create({
        action: 'Membership Updated',
        description: `Updated membership for ${membership.organizationName}`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: membership.organizationName,
        category: 'User Action',
      });
    } catch (logErr) {
      console.error('ActivityLog error (membership update):', logErr.message);
    }
    res.json(membership);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/memberships/:id
router.delete('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const membership = await Membership.findByIdAndDelete(req.params.id);
    if (!membership) return res.status(404).json({ message: 'Membership not found' });
    try {
      await ActivityLog.create({
        action: 'Membership Deleted',
        description: `Deleted membership: ${membership.organizationName}`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: membership.organizationName,
        category: 'User Action',
      });
    } catch (logErr) {
      console.error('ActivityLog error (membership delete):', logErr.message);
    }
    res.json({ message: 'Membership deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
