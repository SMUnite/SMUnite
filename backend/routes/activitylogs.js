const express = require('express');
const router = express.Router();
const ActivityLog = require('../models/ActivityLog');
const { protect, adminOnly } = require('../middleware/auth');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/activitylogs
router.get('/', protect, adminOnly, async (req, res) => {
  try {
    const { category, search } = req.query;
    const filter = {};
    if (category && category !== 'All') filter.category = category;
    if (search) {
      filter.$or = [
        { action: { $regex: escapeRegex(search), $options: 'i' } },
        { description: { $regex: escapeRegex(search), $options: 'i' } },
        { relatedTo: { $regex: escapeRegex(search), $options: 'i' } },
      ];
    }
    const logs = await ActivityLog.find(filter).sort({ createdAt: -1 }).limit(100);
    res.json(logs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/activitylogs/stats
router.get('/stats', protect, adminOnly, async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const actionsToday = await ActivityLog.countDocuments({
      createdAt: { $gte: today },
    });
    // Count actual application approvals and partner/MOU related actions
    const mouSignings = await ActivityLog.countDocuments({
      category: { $in: ['Partner Added', 'MOU Signed', 'Document Upload'] },
    });
    const pendingApprovals = await ActivityLog.countDocuments({
      category: { $in: ['Application Approved', 'Application Rejected'] },
    });
    res.json({ actionsToday, mouSignings, pendingApprovals });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
