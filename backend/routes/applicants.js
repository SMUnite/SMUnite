const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Applicant = require('../models/Applicant');
const ActivityLog = require('../models/ActivityLog');
const Document = require('../models/Document');
const Event = require('../models/Event');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ChedActivity = require('../models/ChedActivity');
const { protect } = require('../middleware/auth');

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
    const total    = await Applicant.countDocuments();
    const inbound  = await Applicant.countDocuments({ mobilityType: 'Inbound Foreign Students' });
    const outbound = await Applicant.countDocuments({ mobilityType: 'Outbound Filipino Students' });
    const accepted = await Applicant.countDocuments({ status: 'Accepted' });
    const pending  = await Applicant.countDocuments({ status: { $in: ['New', 'Under Review'] } });
    const awardQualifiers = await Applicant.countDocuments({
      globalMobilityAwardQualifier: true,
    });
    res.json({ total, inbound, outbound, accepted, pending, awardQualifiers });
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
router.post('/', protect, async (req, res) => {
  try {
    // Duplicate check — block exact same first+last name combination (case-insensitive)
    if (req.body.firstName && req.body.lastName) {
      const existing = await Applicant.findOne({
        firstName: { $regex: `^${escapeRegex(req.body.firstName.trim())}$`, $options: 'i' },
        lastName:  { $regex: `^${escapeRegex(req.body.lastName.trim())}$`,  $options: 'i' },
      });
      if (existing) {
        return res.status(409).json({
          message: `A participant named "${req.body.firstName.trim()} ${req.body.lastName.trim()}" already exists.`,
        });
      }
    }
    const applicant = await Applicant.create(req.body);
    await ActivityLog.create({
      action: 'Application Received',
      description: `New application from ${applicant.studentName} for ${applicant.programType}`,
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
router.put('/:id', protect, async (req, res) => {
  try {
    const applicant = await Applicant.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    if (!applicant) return res.status(404).json({ message: 'Applicant not found' });

    if (req.body.status === 'Accepted') {
      await ActivityLog.create({
        action: 'Application Approved',
        description: `Approved application for ${applicant.studentName}`,
        performedBy: req.user._id,
        performedByName: req.user.name,
        relatedTo: applicant.studentName,
        category: 'Application Approved',
      });
    }
    res.json(applicant);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/applicants/:id
router.delete('/:id', protect, async (req, res) => {
  try {
    const applicant = await Applicant.findByIdAndDelete(req.params.id);
    if (!applicant) return res.status(404).json({ message: 'Applicant not found' });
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

module.exports = router;
