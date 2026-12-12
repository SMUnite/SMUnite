const express      = require('express');
const router       = express.Router();
const ChedActivity = require('../models/ChedActivity');
const ActivityLog  = require('../models/ActivityLog');
const { protect, staffOrAdmin }  = require('../middleware/auth');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/chedactivities
router.get('/', protect, async (req, res) => {
  try {
    const { status, activityType, schoolYear, search, sort } = req.query;
    const filter = {};
    if (status && status !== 'All') {
      // 'Active' is a virtual filter meaning in-progress statuses (not Approved/Rejected)
      filter.status = status === 'Active'
        ? { $in: ['Pending', 'Submitted', 'For Revision'] }
        : status;
    }
    if (activityType && activityType !== 'All') filter.activityType = activityType;
    if (schoolYear   && schoolYear   !== 'All') filter.schoolYear   = schoolYear;
    if (search) filter.activityName = { $regex: escapeRegex(search), $options: 'i' };

    const sortMap = {
      'name-asc':      { activityName:  1 },
      'name-desc':     { activityName: -1 },
      'deadline-asc':  { deadline:  1, createdAt: -1 },
      'deadline-desc': { deadline: -1, createdAt: -1 },
      'added-desc':    { createdAt: -1 },
      'added-asc':     { createdAt:  1 },
    };
    const sortObj = sortMap[sort] || { activityName: 1 };

    const activities = await ChedActivity.find(filter)
      .collation({ locale: 'en', strength: 2 })
      .sort(sortObj);
    res.json(activities);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/chedactivities/stats
router.get('/stats', protect, async (req, res) => {
  try {
    const all = await ChedActivity.find();
    const total     = all.length;
    const pending   = all.filter(a => a.status === 'Pending').length;
    const submitted = all.filter(a => a.status === 'Submitted').length;
    const approved  = all.filter(a => a.status === 'Approved').length;
    const rejected  = all.filter(a => a.status === 'Rejected' || a.status === 'For Revision').length;
    res.json({ total, pending, submitted, approved, rejected });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/chedactivities/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const activity = await ChedActivity.findById(req.params.id);
    if (!activity) return res.status(404).json({ message: 'CHED activity not found' });
    res.json(activity);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/chedactivities
router.post('/', protect, staffOrAdmin, async (req, res) => {
  try {
    const activity = await ChedActivity.create({
      ...req.body,
      createdBy:     req.user._id,
      createdByName: req.user.name,
    });
    try {
      await ActivityLog.create({
        action:          'CHED Activity Added',
        description:     `Logged CHED activity: ${activity.activityName}`,
        performedBy:     req.user._id,
        performedByName: req.user.name,
        relatedTo:       activity.activityName,
        category:        'Other',
      });
    } catch (logErr) {
      console.error('ActivityLog error (ched add):', logErr.message);
    }
    res.status(201).json(activity);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/chedactivities/:id
router.put('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const activity = await ChedActivity.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!activity) return res.status(404).json({ message: 'CHED activity not found' });
    try {
      await ActivityLog.create({
        action:          'CHED Activity Updated',
        description:     `Updated CHED activity: ${activity.activityName}`,
        performedBy:     req.user._id,
        performedByName: req.user.name,
        relatedTo:       activity.activityName,
        category:        'Other',
      });
    } catch (logErr) {
      console.error('ActivityLog error (ched update):', logErr.message);
    }
    res.json(activity);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/chedactivities/:id
router.delete('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const activity = await ChedActivity.findByIdAndDelete(req.params.id);
    if (!activity) return res.status(404).json({ message: 'CHED activity not found' });
    try {
      await ActivityLog.create({
        action:          'CHED Activity Deleted',
        description:     `Deleted CHED activity: ${activity.activityName}`,
        performedBy:     req.user._id,
        performedByName: req.user.name,
        relatedTo:       activity.activityName,
        category:        'Other',
      });
    } catch (logErr) {
      console.error('ActivityLog error (ched delete):', logErr.message);
    }
    res.json({ message: 'CHED activity deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
