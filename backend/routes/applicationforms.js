const express = require('express');
const router = express.Router();
const ApplicationForm = require('../models/ApplicationForm');
const ActivityLog = require('../models/ActivityLog');
const Applicant = require('../models/Applicant');
const Event = require('../models/Event');
const ChedActivity = require('../models/ChedActivity');
const { protect, adminOnly, staffOrAdmin } = require('../middleware/auth');
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/applicationforms/public-events ΓÇö no auth, for public form dropdowns
router.get('/public-events', async (req, res) => {
  try {
    // Auto-complete stale events before building the dropdown
    const now = new Date();
    await Event.updateMany(
      { endDate: { $lt: now }, status: { $in: ['Upcoming', 'Ongoing'] } },
      { $set: { status: 'Completed' } }
    );
    await Event.updateMany(
      { startDate: { $lte: now }, endDate: { $gte: now }, status: 'Upcoming' },
      { $set: { status: 'Ongoing' } }
    );

    const events = await Event.find({ status: 'Upcoming' })
      .select('_id eventName startDate endDate venue status collaborators')
      .sort({ startDate: 1 });

    res.json({ events, chedActivities: [] });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});


// GET /api/applicationforms/search?idNumber=...&name=... (public, no auth)
// idNumber is required; name is optional. idNumber must match exactly (case-insensitive).
// For faculty, name alone is accepted when applicantType=Faculty/Staff is passed.
router.get('/search', async (req, res) => {
  try {
    const { idNumber, name, applicantType } = req.query;
    const isFacultySearch = applicantType === 'Faculty/Staff';

    // Faculty search: by idNumber OR name
    if (isFacultySearch) {
      // ID search takes priority
      if (idNumber && idNumber.trim().length >= 2) {
        const idRegex = new RegExp('^' + escapeRegex(idNumber.trim()) + '$', 'i');
        const forms = await ApplicationForm.find({ applicantType: 'Faculty/Staff', idNumber: idRegex })
          .select('completeName name firstName lastName middleName idNumber internalizationActivity dateOfApplication createdAt status email contactNumber contactDialCode currentDesignation positionDesignation officeUnit department')
          .sort({ createdAt: -1 })
          .limit(20);
        return res.json(forms);
      }
      if (!name || name.trim().length < 2) return res.json([]);
      const nameRegex = new RegExp(escapeRegex(name.trim()), 'i');
      const filter = {
        applicantType: 'Faculty/Staff',
        $or: [
          { completeName: nameRegex },
          { name: nameRegex },
          { firstName: nameRegex },
          { lastName: nameRegex },
        ],
      };
      const forms = await ApplicationForm.find(filter)
        .select('completeName name firstName lastName middleName idNumber internalizationActivity dateOfApplication createdAt status email contactNumber contactDialCode currentDesignation positionDesignation officeUnit department')
        .sort({ createdAt: -1 })
        .limit(20);
      return res.json(forms);
    }

    // Default (student) search: idNumber required, exclude Faculty/Staff records
    if (!idNumber || idNumber.trim().length < 2) return res.json([]);

    const idRegex = new RegExp('^' + escapeRegex(idNumber.trim()) + '$', 'i');
    let filter = { idNumber: idRegex, applicantType: { $ne: 'Faculty/Staff' } };

    if (name && name.trim().length >= 2) {
      const nameRegex = new RegExp(escapeRegex(name.trim()), 'i');
      filter = {
        $and: [
          { idNumber: idRegex },
          {
            $or: [
              { name: nameRegex },
              { firstName: nameRegex },
              { lastName: nameRegex },
            ],
          },
        ],
      };
    }

    const forms = await ApplicationForm.find(filter)
      .select('name firstName lastName idNumber internalizationActivity dateOfApplication createdAt status')
      .sort({ createdAt: -1 })
      .limit(20);
    res.json(forms);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});
// POST /api/applicationforms ΓÇö no auth, public submission
router.post('/', async (req, res) => {
  try {
    const body = { ...req.body, status: 'Pending' };

    // Strip empty-string ObjectId refs ΓÇö Mongoose cannot cast '' to ObjectId
    if (!body.eventRef)        delete body.eventRef;
    if (!body.chedActivityRef) delete body.chedActivityRef;

    // Compose full name from parts for display / logging
    const nameParts = [
      (body.firstName  || '').trim(),
      (body.middleName || '').trim(),
      (body.lastName   || '').trim(),
    ].filter(Boolean);
    const base = nameParts.join(' ');
    body.name = body.suffix ? `${base} ${body.suffix}` : base;

    const form = await ApplicationForm.create(body);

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

// GET /api/applicationforms ΓÇö protected, admin view
router.get('/', protect, async (req, res) => {
  try {
    const filter = {};
    if (req.query.eventRef)        filter.eventRef        = req.query.eventRef;
    if (req.query.chedActivityRef) filter.chedActivityRef = req.query.chedActivityRef;
    const forms = await ApplicationForm.find(filter).sort({ createdAt: -1 });
    res.json(forms);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});


// POST /api/applicationforms/repair-accepted ΓÇö backfill Applicant records for already-accepted forms
router.post('/repair-accepted', protect, adminOnly, async (req, res) => {
  try {
    const acceptedForms = await ApplicationForm.find({ status: 'Accepted' });
    const results = [];

    for (const form of acceptedForms) {
      const displayName = form.name || [form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ') || 'Unknown';

      // Check if applicant already exists
      let applicantDoc = await Applicant.findOne({
        studentName: { $regex: new RegExp(`^${displayName.trim()}$`, 'i') },
      });

      if (!applicantDoc) {
        applicantDoc = await Applicant.create({
          studentName:    displayName,
          firstName:      form.firstName  || '',
          middleName:     form.middleName || '',
          lastName:       form.lastName   || '',
          courseAndYear:  form.courseAndYear || '',
          mobilityType:   'Outbound Filipino Students',
          programType:    form.internalizationActivity || 'Internationalization Activity',
          activityStatus: 'Planned',
          status:         'Accepted',
          notes:          `Backfilled from accepted application form on ${new Date().toLocaleDateString('en-PH')}`,
        });

        // Also wire into event/ched if refs exist
        const participantEntry = {
          applicant:       applicantDoc._id,
          participantName: displayName,
          role:            form.positionRole || 'Participant',
        };

        if (form.eventRef) {
          const event = await Event.findById(form.eventRef);
          if (event) {
            const alreadyIn = event.participants.some(
              p => p.applicant?.toString() === applicantDoc._id.toString() ||
                   p.participantName?.toLowerCase() === displayName.toLowerCase()
            );
            if (!alreadyIn) { event.participants.push(participantEntry); await event.save(); }
          }
        }

        if (form.chedActivityRef) {
          const ched = await ChedActivity.findById(form.chedActivityRef);
          if (ched) {
            const alreadyIn = ched.relatedParticipants.some(
              p => p.applicant?.toString() === applicantDoc._id.toString() ||
                   p.participantName?.toLowerCase() === displayName.toLowerCase()
            );
            if (!alreadyIn) { ched.relatedParticipants.push(participantEntry); await ched.save(); }
          }
        }

        results.push({ created: true, name: displayName });
      } else {
        results.push({ created: false, name: displayName, existing: applicantDoc._id });
      }
    }

    res.json({ fixed: results.filter(r => r.created).length, skipped: results.filter(r => !r.created).length, results });
  } catch (err) {
    console.error('repair-accepted error:', err.message);
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/applicationforms/:id ΓÇö protected, accept/reject
router.put('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const form = await ApplicationForm.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status },
      { new: true }
    );
    if (!form) return res.status(404).json({ message: 'Application not found' });

    const displayName = form.name || [form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ') || 'Unknown';

    // ΓöÇΓöÇ ACCEPTED ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
    if (req.body.status === 'Accepted') {

      // Find by _id if already linked, otherwise by exact studentName (no regex, no injection)
      let applicantDoc = await Applicant.findOne({ studentName: displayName });

      if (!applicantDoc) {
        applicantDoc = await Applicant.create({
          studentName:    displayName,
          firstName:      form.firstName  || '',
          middleName:     form.middleName || '',
          lastName:       form.lastName   || '',
          courseAndYear:  form.courseAndYear || '',
          mobilityType:   'Outbound Filipino Students',
          programType:    form.internalizationActivity || 'Internationalization Activity',
          activityStatus: 'Planned',
          status:         'Accepted',
          notes:          `Auto-created from application form submission on ${new Date().toLocaleDateString('en-PH')}`,
        });
      } else {
        await Applicant.findByIdAndUpdate(applicantDoc._id, { status: 'Accepted' });
      }

      const participantEntry = {
        applicant:       applicantDoc._id,
        participantName: displayName,
        role:            form.positionRole || 'Participant',
      };

      // Add to Event participants
      if (form.eventRef) {
        const event = await Event.findById(form.eventRef);
        if (event) {
          const alreadyIn = event.participants.some(
            p => p.applicant?.toString() === applicantDoc._id.toString()
          );
          if (!alreadyIn) { event.participants.push(participantEntry); await event.save(); }
        }
      }

      // Add to ChedActivity relatedParticipants
      if (form.chedActivityRef) {
        const ched = await ChedActivity.findById(form.chedActivityRef);
        if (ched) {
          const alreadyIn = ched.relatedParticipants.some(
            p => p.applicant?.toString() === applicantDoc._id.toString()
          );
          if (!alreadyIn) { ched.relatedParticipants.push(participantEntry); await ched.save(); }
        }
      }

      await ActivityLog.create({
        action:          'Application Accepted',
        description:     `${displayName}'s application for "${form.internalizationActivity || 'activity'}" was accepted`,
        performedBy:     req.user._id,
        performedByName: req.user.name,
        relatedTo:       displayName,
        category:        'Application Approved',
      });
    }

    // ΓöÇΓöÇ REJECTED ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
    if (req.body.status === 'Rejected') {

      // Find by exact name (no regex ΓÇö safe even with special characters)
      const applicantDoc = await Applicant.findOne({ studentName: displayName });

      if (applicantDoc) {
        await Applicant.findByIdAndUpdate(applicantDoc._id, { status: 'Rejected' });

        // Pull by applicant ObjectId only ΓÇö no $or, no regex, works on all MongoDB versions
        if (form.eventRef) {
          await Event.findByIdAndUpdate(form.eventRef, {
            $pull: { participants: { applicant: applicantDoc._id } },
          });
        }

        if (form.chedActivityRef) {
          await ChedActivity.findByIdAndUpdate(form.chedActivityRef, {
            $pull: { relatedParticipants: { applicant: applicantDoc._id } },
          });
        }
      }

      await ActivityLog.create({
        action:          'Application Rejected',
        description:     `${displayName}'s application for "${form.internalizationActivity || 'activity'}" was rejected`,
        performedBy:     req.user._id,
        performedByName: req.user.name,
        relatedTo:       displayName,
        category:        'Application Rejected',
      });
    }

    res.json(form);
  } catch (err) {
    console.error('applicationforms PUT error:', err.message);
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/applicationforms/:id ΓÇö protected, admin delete
router.delete('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const form = await ApplicationForm.findByIdAndDelete(req.params.id);
    if (!form) return res.status(404).json({ message: 'Application not found' });

    await ActivityLog.create({
      action:          'Application Deleted',
      description:     `Application from ${form.name || 'unknown'} for "${form.internalizationActivity || 'activity'}" was deleted`,
      performedBy:     req.user._id,
      performedByName: req.user.name,
      relatedTo:       form.name || '',
      category:        'Other',
    });

    res.json({ message: 'Application deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
