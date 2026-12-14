const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Applicant = require('../models/Applicant');
const ActivityLog = require('../models/ActivityLog');
const Document = require('../models/Document');
const Event = require('../models/Event');
const ParticipationHistory = require('../models/ParticipationHistory');
const { getMergedParticipations } = require('../utils/participations');

// One-time cleanup: remove empty-string partnerInstitution values that cause CastError on populate
ParticipationHistory.updateMany({ partnerInstitution: '' }, { $unset: { partnerInstitution: 1 } })
  .catch(err => console.error('Cleanup partnerInstitution:', err.message));

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ChedActivity = require('../models/ChedActivity');
const { protect, staffOrAdmin } = require('../middleware/auth');

// GET /api/applicants
router.get('/', protect, async (req, res) => {
  try {
    const { programType, mobilityType, status, search, partnerId, sort } = req.query;
    const filter = {};
    if (programType  && programType  !== 'All') filter.programType  = programType;
    if (mobilityType && mobilityType !== 'All') filter.mobilityType = mobilityType;
    if (status       && status       !== 'All') filter.status       = status;
    if (search)   filter.studentName = { $regex: escapeRegex(search), $options: 'i' };
    if (partnerId) filter.partnerInstitution = mongoose.Types.ObjectId.isValid(partnerId)
      ? new mongoose.Types.ObjectId(partnerId) : partnerId;

    const isNameSort     = sort === 'name-asc'     || sort === 'name-desc';
    const isLastNameSort = sort === 'lastname-asc'  || sort === 'lastname-desc';
    const nameDir        = (sort === 'name-desc' || sort === 'lastname-desc') ? -1 : 1;

    let applicants;

    if (isNameSort || isLastNameSort) {
      // Aggregation so we can use $ifNull / computed sort key uniformly
      const sortKeyExpr = isLastNameSort
        // Last name sort: use lastName when present, push empties to end
        ? {
            $toLower: {
              $ifNull: [
                { $cond: [{ $gt: ['$lastName', ''] }, '$lastName', null] },
                // Push records with no lastName to the very end by using a high char
                '~~~~~',
              ],
            },
          }
        // Full-name sort: lastName ?? studentName (unified, no floating nulls)
        : {
            $toLower: {
              $ifNull: [
                { $cond: [{ $gt: ['$lastName', ''] }, '$lastName', null] },
                '$studentName',
              ],
            },
          };

      const pipeline = [
        { $match: filter },
        { $addFields: { _sortKey: sortKeyExpr } },
        { $sort: { _sortKey: nameDir } },
        {
          $lookup: {
            from: 'partners',
            localField: 'partnerInstitution',
            foreignField: '_id',
            as: '_partnerArr',
          },
        },
        { $addFields: { partnerInstitution: { $arrayElemAt: ['$_partnerArr', 0] } } },
        { $unset: ['_sortKey', '_partnerArr'] },
      ];
      applicants = await Applicant.aggregate(pipeline).collation({ locale: 'en', strength: 2 });
    } else {
      const sortMap = {
        'added-desc': { createdAt: -1 },
        'added-asc':  { createdAt:  1 },
      };
      const sortObj = sortMap[sort] || { createdAt: -1 };
      applicants = await Applicant.find(filter)
        .populate('partnerInstitution', 'institutionName country region collabType mouStatus')
        .collation({ locale: 'en', strength: 2 })
        .sort(sortObj);
    }

    res.json(applicants);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/applicants/stats
router.get('/stats', protect, async (req, res) => {
  try {
    // Total participants = unique Applicant profiles
    const total = await Applicant.countDocuments();

    // Participation-based counts merge ParticipationHistory records with
    // Applicant documents (Applicants without history count once each).
    const { participations, applicantsById } = await getMergedParticipations();
    let inbound = 0, outbound = 0;
    participations.forEach(p => {
      const mob = p.mobilityType;
      if (mob === 'Inbound Foreign Students' || mob === 'Inbound') inbound++;
      else if (mob === 'Outbound Filipino Students' || mob === 'Outbound') outbound++;
    });

    // Award qualifiers are counted per unique person (participation records
    // flagged OR the Applicant profile itself flagged).
    const awarded = new Set();
    participations.forEach(p => {
      if (p.globalMobilityAwardQualifier) awarded.add(p.applicantId);
    });
    applicantsById.forEach((a, id) => {
      if (a.globalMobilityAwardQualifier) awarded.add(id);
    });
    const awardQualifiers = awarded.size;

    // Accepted / pending: person-level application status comes from the
    // Applicant profile (the profile is what status updates write to), not
    // from "any history record ever" — every profile auto-creates an initial
    // history record with status 'New', which would inflate pending.
    const [accepted, pending] = await Promise.all([
      Applicant.countDocuments({ status: 'Accepted' }),
      Applicant.countDocuments({ status: { $in: ['New', 'Under Review'] } }),
    ]);

    res.json({ total, inbound, outbound, accepted, pending, awardQualifiers });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/applicants/check-duplicate?name=<fullName>&firstName=<first>&lastName=<last>
router.get('/check-duplicate', protect, async (req, res) => {
  try {
    const { name, firstName, lastName } = req.query;
    let query;
    if (firstName && lastName && firstName.trim() && lastName.trim()) {
      // Match by first + last name fields (middle name optional)
      query = {
        firstName: { $regex: `^${escapeRegex(firstName.trim())}$`, $options: 'i' },
        lastName:  { $regex: `^${escapeRegex(lastName.trim())}$`,  $options: 'i' },
      };
    } else if (name && name.trim()) {
      // Fallback: exact studentName match for backward compatibility
      const regex = new RegExp(`^${escapeRegex(name.trim())}$`, 'i');
      query = { studentName: regex };
    } else {
      return res.json([]);
    }
    const applicants = await Applicant.find(query)
      .populate('partnerInstitution', 'institutionName country');
    const results = await Promise.all(
      applicants.map(async (a) => {
        const participations = await ParticipationHistory.find({ applicant: a._id })
          .sort({ createdAt: -1 });
        return { ...a.toJSON(), participations };
      })
    );
    res.json(results);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/applicants/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const applicant = await Applicant.findById(req.params.id)
      .populate('partnerInstitution', 'institutionName country region collabType mouStatus');
    if (!applicant) return res.status(404).json({ message: 'Applicant not found' });
    res.json(applicant);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/applicants
router.post('/', protect, staffOrAdmin, async (req, res) => {
  try {
    const applicant = await Applicant.create(req.body);
    // Auto-log the initial participation record (mirrors Partner → RenewalHistory pattern)
    await ParticipationHistory.create({
      applicant:              applicant._id,
      schoolYear:             applicant.schoolYear             || '',
      programType:            applicant.programType            || '',
      activityName:           applicant.activityName           || applicant.programType || '',
      mobilityType:           applicant.mobilityType           || 'Outbound Filipino Students',
      activityType:           applicant.activityType           || undefined,
      activityStatus:         applicant.activityStatus         || 'Planned',
      activityStartDate:      applicant.activityStartDate      || undefined,
      activityEndDate:        applicant.activityEndDate        || undefined,
      dateOfActivity:         applicant.dateOfActivity         || '',
      platform:               applicant.platform               || '',
      natureOfInvolvement:    applicant.natureOfInvolvement    || '',
      partnerInstitution:     applicant.partnerInstitution     || undefined,
      partnerInstitutionName: applicant.partnerInstitutionName || '',
      sendingInstitution:     applicant.sendingInstitution     || '',
      narrativeReport:        applicant.narrativeReport        || false,
      evaluation:             applicant.evaluation             || false,
      socialMediaChecklist:   applicant.socialMediaChecklist   || false,
      socialMediaLink:        applicant.socialMediaLink        || '',
      chedIASRegistration:    applicant.chedIASRegistration    || false,
      chedR02Submission:      applicant.chedR02Submission      || false,
      chedEndorsement:        applicant.chedEndorsement        || false,
      globalMobilityAwardQualifier: applicant.globalMobilityAwardQualifier || false,
      awardReceived:          applicant.awardReceived          || '',
      iznAwardReceived:       applicant.iznAwardReceived        || '',
      status:                 applicant.status                 || 'New',
      notes:                  'Initial participation record created.',
      recordedBy:             req.user._id,
      recordedByName:         req.user.name,
    });
    await ActivityLog.create({
      action: 'Participant Added',
      description: `Added new participant: ${applicant.studentName} for ${applicant.programType}`,
      performedBy: req.user._id,
      performedByName: req.user.name,
      relatedTo: applicant.studentName,
      category: 'User Action',
    });
    res.status(201).json(applicant);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/applicants/:id
router.put('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const before = await Applicant.findById(req.params.id);

    const TRACKED_FIELDS = [
      'studentName', 'firstName', 'lastName', 'middleName', 'courseAndYear', 'school',
      'mobilityType', 'programType', 'activityType', 'activityStatus',
      'activityStartDate', 'activityEndDate', 'dateOfActivity',
      'partnerInstitutionName', 'sendingInstitution', 'status', 'notes',
      'awardReceived', 'iznAwardReceived',
    ];

    const applicant = await Applicant.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    if (!applicant) return res.status(404).json({ message: 'Applicant not found' });

    // Build diff
    const previousValue = {};
    const newValue = {};
    if (before) {
      TRACKED_FIELDS.forEach(field => {
        const oldStr = JSON.stringify(before[field]);
        const newStr = JSON.stringify(applicant[field]);
        if (oldStr !== newStr) {
          previousValue[field] = before[field];
          newValue[field] = applicant[field];
        }
      });
    }

    if (req.body.status === 'Accepted') {
      try {
        await ActivityLog.create({
          action: 'Application Approved',
          description: `Approved application for ${applicant.studentName}`,
          performedBy: req.user._id,
          performedByName: req.user.name,
          relatedTo: applicant.studentName,
          category: 'Application Approved',
          previousValue: Object.keys(previousValue).length ? previousValue : undefined,
          newValue: Object.keys(newValue).length ? newValue : undefined,
        });
      } catch (logErr) {
        console.error('ActivityLog error (applicant approved):', logErr.message);
      }
    } else {
      try {
        await ActivityLog.create({
          action: 'Participant Updated',
          description: `Updated participant record for ${applicant.studentName}`,
          performedBy: req.user._id,
          performedByName: req.user.name,
          relatedTo: applicant.studentName,
          category: 'User Action',
          previousValue: Object.keys(previousValue).length ? previousValue : undefined,
          newValue: Object.keys(newValue).length ? newValue : undefined,
        });
      } catch (logErr) {
        console.error('ActivityLog error (applicant update):', logErr.message);
      }
    }
    res.json(applicant);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/applicants/:id
router.delete('/:id', protect, staffOrAdmin, async (req, res) => {
  try {
    const applicant = await Applicant.findByIdAndDelete(req.params.id);
    if (!applicant) return res.status(404).json({ message: 'Applicant not found' });
    // Cascade: remove the applicant's participation history so no orphaned
    // records linger in report counts and exports.
    await ParticipationHistory.deleteMany({ applicant: req.params.id });
    try {
      await ActivityLog.create({
        action: 'Participant Deleted',
        description: `Deleted participant: ${applicant.studentName}`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: applicant.studentName,
        category: 'User Action',
      });
    } catch (logErr) {
      console.error('ActivityLog error (applicant delete):', logErr.message);
    }
    res.json({ message: 'Applicant deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/applicants/:id/events ΓÇö events where this applicant is a participant
router.get('/:id/events', protect, async (req, res) => {
  try {
    const events = await Event.find({ 'participants.applicant': req.params.id })
      .sort({ startDate: -1, createdAt: -1 });
    res.json(events);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/applicants/:id/chedactivities ΓÇö CHED activities linked to this applicant
router.get('/:id/chedactivities', protect, async (req, res) => {
  try {
    const activities = await ChedActivity.find({
      'relatedParticipants.applicant': req.params.id,
    }).sort({ createdAt: -1 });
    res.json(activities);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/applicants/:id/documents ΓÇö documents linked to this applicant
router.get('/:id/documents', protect, async (req, res) => {
  try {
    const docs = await Document.find({ applicant: req.params.id })
      .sort({ createdAt: -1 });
    res.json(docs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/applicants/:id/participations
router.get('/:id/participations', protect, async (req, res) => {
  try {
    const participations = await ParticipationHistory.find({ applicant: req.params.id })
      .populate('partnerInstitution', 'institutionName country')
      .sort({ createdAt: -1 });
    res.json(participations);
  } catch (err) {
    if (err.name === 'CastError') {
      // Fallback: return records without populated partner
      const participations = await ParticipationHistory.find({ applicant: req.params.id })
        .sort({ createdAt: -1 });
      return res.json(participations);
    }
    res.status(500).json({ message: err.message });
  }
});

// POST /api/applicants/:id/participations
router.post('/:id/participations', protect, staffOrAdmin, async (req, res) => {
  try {
    const applicant = await Applicant.findById(req.params.id);
    if (!applicant) return res.status(404).json({ message: 'Applicant not found' });
    const body = { ...req.body };
    if (!body.partnerInstitution || !mongoose.Types.ObjectId.isValid(body.partnerInstitution)) {
      delete body.partnerInstitution;
    }
    const record = await ParticipationHistory.create({
      ...body,
      applicant: req.params.id,
      recordedBy: req.user._id,
      recordedByName: req.user.name,
    });
    await ActivityLog.create({
      action: 'Participation Record Added',
      description: `Added participation record for ${applicant.studentName}`,
      performedBy: req.user._id,
      performedByName: req.user.name,
      relatedTo: applicant.studentName,
      category: 'User Action',
    });
    res.status(201).json(record);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/applicants/:id/participations/:histId
router.put('/:id/participations/:histId', protect, staffOrAdmin, async (req, res) => {
  try {
    const updateBody = { ...req.body };
    if (updateBody.hasOwnProperty('partnerInstitution') &&
        (!updateBody.partnerInstitution || !mongoose.Types.ObjectId.isValid(updateBody.partnerInstitution))) {
      delete updateBody.partnerInstitution;
    }
    const record = await ParticipationHistory.findOneAndUpdate(
      { _id: req.params.histId, applicant: req.params.id },
      updateBody,
      { new: true }
    );
    if (!record) return res.status(404).json({ message: 'Participation record not found' });
    const applicant = await Applicant.findById(req.params.id);
    try {
      await ActivityLog.create({
        action: 'Participation Record Updated',
        description: `Updated participation record for ${applicant ? applicant.studentName : req.params.id}`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: applicant ? applicant.studentName : req.params.id,
        category: 'User Action',
      });
    } catch (logErr) {
      console.error('ActivityLog error (participation update):', logErr.message);
    }
    res.json(record);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/applicants/:id/participations/:histId
router.delete('/:id/participations/:histId', protect, staffOrAdmin, async (req, res) => {
  try {
    const record = await ParticipationHistory.findOneAndDelete({
      _id: req.params.histId,
      applicant: req.params.id,
    });
    if (!record) return res.status(404).json({ message: 'Participation record not found' });
    const applicant = await Applicant.findById(req.params.id);
    try {
      await ActivityLog.create({
        action: 'Participation Record Deleted',
        description: `Deleted participation record for ${applicant ? applicant.studentName : req.params.id}`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: applicant ? applicant.studentName : req.params.id,
        category: 'User Action',
      });
    } catch (logErr) {
      console.error('ActivityLog error (participation delete):', logErr.message);
    }
    res.json({ message: 'Participation record deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
