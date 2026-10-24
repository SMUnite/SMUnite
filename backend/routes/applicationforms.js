const express = require('express');
const router = express.Router();
const ApplicationForm = require('../models/ApplicationForm');
const ActivityLog = require('../models/ActivityLog');
const Event = require('../models/Event');
const ChedActivity = require('../models/ChedActivity');
const { protect } = require('../middleware/auth');

// GET /api/applicationforms/public-events — no auth, for public form dropdowns
router.get('/public-events', async (req, res) => {
  try {
    const [events, chedActivities] = await Promise.all([
      Event.find({ status: { $in: ['Upcoming', 'Ongoing'] } })
        .select('_id eventName startDate endDate venue status collaborators')
        .sort({ startDate: 1 }),
      ChedActivity.find({ status: { $in: ['Pending', 'Submitted'] } })
        .select('_id activityName activityType deadline dateSubmitted implementingUnit status relatedPartners')
        .sort({ createdAt: -1 }),
    ]);
    res.json({ events, chedActivities });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/applicationforms — no auth, public submission
router.post('/', async (req, res) => {
  try {
    const form = await ApplicationForm.create({
      ...req.body,
      status: 'Pending',
    });

    // Log the submission
    await ActivityLog.create({
      action:          'New Application Submitted',
      description:     `New application from ${form.name} for ${form.internalizationActivity || 'an activity'}`,
      performedByName: form.name,
      relatedTo:       form.internalizationActivity || 'Application Form',
      category:        'Other',
    });

    res.status(201).json(form);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/applicationforms — protected, admin view
router.get('/', protect, async (req, res) => {
  try {
    const forms = await ApplicationForm.find().sort({ createdAt: -1 });
    res.json(forms);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/applicationforms/:id — protected, accept/reject
router.put('/:id', protect, async (req, res) => {
  try {
    const form = await ApplicationForm.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status },
      { new: true }
    );
    if (!form) return res.status(404).json({ message: 'Application not found' });
    res.json(form);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
