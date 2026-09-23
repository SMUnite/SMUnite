const express = require('express');
const router = express.Router();
const ActivityLog = require('../models/ActivityLog');
const { protect } = require('../middleware/auth');

// GET /api/activitylogs
router.get('/', protect, async (req, res) => {
  try {
    const { category, search } = req.query;
    const filter = {};
    if (category && category !== 'All') filter.category = category;
    if (search) {
      filter.$or = [
        { action: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { relatedTo: { $regex: search, $options: 'i' } },
      ];
    }
    const logs = await ActivityLog.find(filter).sort({ createdAt: -1 }).limit(100);
    res.json(logs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/activitylogs/stats
router.get('/stats', protect, async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const actionsToday = await ActivityLog.countDocuments({
      createdAt: { $gte: today },
    });
    const mouSignings = await ActivityLog.countDocuments({
      category: 'MOU Signed',
    });
    const pendingApprovals = await ActivityLog.countDocuments({
      category: 'Renewal Pending',
    });
    res.json({ actionsToday, mouSignings, pendingApprovals });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
