const express  = require('express');
const router   = express.Router();
const Event    = require('../models/Event');
const ActivityLog = require('../models/ActivityLog');
const { protect, staffOrAdmin } = require('../middleware/auth');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ΓöÇΓöÇ GET /api/events ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
router.get('/', protect, async (req, res) => {
  try {
    // Auto-complete events whose end date has passed
    const now = new Date();
    await Event.updateMany(
      { endDate: { $lt: now }, status: { $in: ['Upcoming', 'Ongoing'] } },
      { $set: { status: 'Completed' } }
    );
    // Auto-set Upcoming ΓåÆ Ongoing when start date has passed but end date hasn't
    await Event.updateMany(
      { startDate: { $lte: now }, endDate: { $gte: now }, status: 'Upcoming' },
      { $set: { status: 'Ongoing' } }
    );

    const { status, search, from, to, sort } = req.query;
    const filter = {};
    if (status && status !== 'All') {
      // 'Active' is a virtual filter meaning Upcoming + Ongoing
      filter.status = status === 'Active'
        ? { $in: ['Upcoming', 'Ongoing'] }
        : status;
    }
    if (search)  filter.eventName = { $regex: escapeRegex(search), $options: 'i' };
    if (from || to) {
      filter.startDate = {};
      if (from) filter.startDate.$gte = new Date(from);
      if (to)   filter.startDate.$lte = new Date(to);
    }

    const sortMap = {
      'name-asc':    { eventName:  1 },
      'name-desc':   { eventName: -1 },
      'date-asc':    { startDate:  1, createdAt: -1 },
      'date-desc':   { startDate: -1, createdAt: -1 },
      'added-desc':  { createdAt: -1 },
      'added-asc':   { createdAt:  1 },
    };
    const sortObj = sortMap[sort] || { eventName: 1 };

    const events = await Event.find(filter)
      .collation({ locale: 'en', strength: 2 })
      .sort(sortObj);
    res.json(events);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ΓöÇΓöÇ GET /api/events/stats ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
router.get('/stats', protect, async (req, res) => {
  try {
    const all       = await Event.find().lean();
    const total     = all.length;
    const upcoming  = all.filter(e => e.status === 'Upcoming').length;
    const ongoing   = all.filter(e => e.status === 'Ongoing').length;
    const completed = all.filter(e => e.status === 'Completed').length;
    const cancelled = all.filter(e => e.status === 'Cancelled').length;
    res.json({ total, upcoming, ongoing, completed, cancelled });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ΓöÇΓöÇ GET /api/events/:id ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
router.get('/:id', protect, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    res.json(event);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ΓöÇΓöÇ POST /api/events ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
router.post('/', protect, staffOrAdmin, async (req, res) => {
  try {
    const event = await Event.create({
      ...req.body,
      createdBy:     req.user._id,
      createdByName: req.user.name,
    });
    await ActivityLog.create({
      action: 'Event Created',
      description: `Created event "${event.eventName}"`,
      performedBy: req.user._id,
      performedByName: req.user.name,
      relatedTo: event.eventName,
      category: 'User Action',
    });
    res.status(201).json(event);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ΓöÇΓöÇ PUT /api/events/:id ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
router.put('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const event = await Event.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!event) return res.status(404).json({ message: 'Event not found' });
    try {
      await ActivityLog.create({
        action: 'Event Updated',
        description: `Updated event "${event.eventName}"`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: event.eventName,
        category: 'User Action',
      });
    } catch (logErr) {
      console.error('ActivityLog error (event update):', logErr.message);
    }
    res.json(event);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ΓöÇΓöÇ DELETE /api/events/:id ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
router.delete('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const event = await Event.findByIdAndDelete(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    try {
      await ActivityLog.create({
        action: 'Activity Deleted',
        description: `Deleted event "${event.eventName}"`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: event.eventName,
        category: 'User Action',
      });
    } catch (logErr) {
      console.error('ActivityLog error (event delete):', logErr.message);
    }
    res.json({ message: 'Event deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
