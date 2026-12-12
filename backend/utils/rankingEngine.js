const Event = require('../models/Event');
const RenewalHistory = require('../models/RenewalHistory');
const Applicant = require('../models/Applicant');
const ParticipationHistory = require('../models/ParticipationHistory');
const ChedActivity = require('../models/ChedActivity');

function toSchoolYear(date) {
  if (!date) return null;
  const d = new Date(date);
  const yr = d.getFullYear();
  const mo = d.getMonth() + 1;
  return mo >= 6 ? `${yr}\u2013${yr + 1}` : `${yr - 1}\u2013${yr}`;
}

function lookupRating(value, ratingsArray) {
  for (const r of ratingsArray) {
    if (value >= r.minValue && value <= r.maxValue) return r.rating;
  }
  const sorted = [...ratingsArray].sort((a, b) => a.minValue - b.minValue);
  if (value < sorted[0].minValue) return sorted[0].rating;
  return sorted[sorted.length - 1].rating;
}

async function gatherCriteriaData(partnerId, periodStart, periodEnd, config) {
  const criteria = config.criteria;

  // --- Criterion 1: Collaboration Activities ---
  const [eventsCount, renewalEventCount] = await Promise.all([
    Event.countDocuments({
      'collaborators.partner': partnerId,
      status: 'Completed',
      endDate: { $gte: periodStart, $lte: periodEnd },
    }),
    RenewalHistory.countDocuments({
      partner: partnerId,
      entryType: 'Event/Activity',
      dateConducted: { $gte: periodStart, $lte: periodEnd },
    }),
  ]);
  const c1Count = eventsCount + renewalEventCount;
  const c1IsNA = c1Count === 0;
  const c1Rating = c1IsNA ? null : lookupRating(c1Count, criteria[0].ratingThresholds.ratings);

  // --- Criterion 2: Student and Faculty Mobility ---
  const [applicantCount, participationCount] = await Promise.all([
    Applicant.countDocuments({
      partnerInstitution: partnerId,
      status: 'Accepted',
      $or: [
        { activityEndDate: { $gte: periodStart, $lte: periodEnd } },
        { submittedDate: { $gte: periodStart, $lte: periodEnd } },
      ],
    }),
    ParticipationHistory.countDocuments({
      partnerInstitution: partnerId,
      status: 'Accepted',
      $or: [
        { activityEndDate: { $gte: periodStart, $lte: periodEnd } },
        { activityStartDate: { $gte: periodStart, $lte: periodEnd } },
      ],
    }),
  ]);
  const c2Count = applicantCount + participationCount;
  const c2IsNA = c2Count === 0;
  const c2Rating = c2IsNA ? null : lookupRating(c2Count, criteria[1].ratingThresholds.ratings);

  // --- Criterion 3: Joint Academic and Research Engagement ---
  const chedCount = await ChedActivity.countDocuments({
    'relatedPartners.partner': partnerId,
    status: { $in: ['Approved', 'Submitted'] },
    $or: [
      { dateApproved: { $gte: periodStart, $lte: periodEnd } },
      { dateSubmitted: { $gte: periodStart, $lte: periodEnd } },
    ],
  });
  const c3IsNA = chedCount === 0;
  const c3Rating = c3IsNA ? null : lookupRating(chedCount, criteria[2].ratingThresholds.ratings);

  // --- Criterion 4: Partnership Continuity ---
  const [renewalDocs, participationDocs, applicantDocs] = await Promise.all([
    RenewalHistory.find({
      partner: partnerId,
      $or: [
        { dateConducted: { $gte: periodStart, $lte: periodEnd } },
        { dateSigned: { $gte: periodStart, $lte: periodEnd } },
        { createdAt: { $gte: periodStart, $lte: periodEnd } },
      ],
    }).select('dateConducted dateSigned createdAt').lean(),
    ParticipationHistory.find({
      partnerInstitution: partnerId,
      status: 'Accepted',
      $or: [
        { activityEndDate: { $gte: periodStart, $lte: periodEnd } },
        { activityStartDate: { $gte: periodStart, $lte: periodEnd } },
      ],
    }).select('schoolYear activityEndDate activityStartDate').lean(),
    Applicant.find({
      partnerInstitution: partnerId,
      status: 'Accepted',
      $or: [
        { activityEndDate: { $gte: periodStart, $lte: periodEnd } },
        { submittedDate: { $gte: periodStart, $lte: periodEnd } },
      ],
    }).select('schoolYear activityEndDate submittedDate').lean(),
  ]);

  const schoolYearSet = new Set();

  for (const doc of renewalDocs) {
    const sy = toSchoolYear(doc.dateConducted || doc.dateSigned || doc.createdAt);
    if (sy) schoolYearSet.add(sy);
  }
  for (const doc of participationDocs) {
    const sy = doc.schoolYear || toSchoolYear(doc.activityEndDate || doc.activityStartDate);
    if (sy) schoolYearSet.add(sy);
  }
  for (const doc of applicantDocs) {
    const sy = doc.schoolYear || toSchoolYear(doc.activityEndDate || doc.submittedDate);
    if (sy) schoolYearSet.add(sy);
  }

  const c4Size = schoolYearSet.size;
  const c4IsNA = c4Size === 0;
  const c4Rating = c4IsNA ? null : lookupRating(c4Size, criteria[3].ratingThresholds.ratings);

  // --- Criterion 5: Recent Engagement ---
  const [lastEvent, lastRenewal, lastApplicant, lastParticipation] = await Promise.all([
    Event.findOne({
      'collaborators.partner': partnerId,
      status: 'Completed',
      endDate: { $gte: periodStart, $lte: periodEnd },
    }).sort({ endDate: -1 }).select('endDate').lean(),
    RenewalHistory.findOne({
      partner: partnerId,
      entryType: 'Event/Activity',
      dateConducted: { $gte: periodStart, $lte: periodEnd },
    }).sort({ dateConducted: -1 }).select('dateConducted').lean(),
    Applicant.findOne({
      partnerInstitution: partnerId,
      status: 'Accepted',
      $or: [
        { activityEndDate: { $gte: periodStart, $lte: periodEnd } },
        { submittedDate: { $gte: periodStart, $lte: periodEnd } },
      ],
    }).sort({ activityEndDate: -1 }).select('activityEndDate submittedDate').lean(),
    ParticipationHistory.findOne({
      partnerInstitution: partnerId,
      status: 'Accepted',
      $or: [
        { activityEndDate: { $gte: periodStart, $lte: periodEnd } },
        { activityStartDate: { $gte: periodStart, $lte: periodEnd } },
      ],
    }).sort({ activityEndDate: -1 }).select('activityEndDate activityStartDate').lean(),
  ]);

  const candidateDates = [
    lastEvent ? new Date(lastEvent.endDate) : null,
    lastRenewal ? new Date(lastRenewal.dateConducted) : null,
    lastApplicant ? new Date(lastApplicant.activityEndDate || lastApplicant.submittedDate) : null,
    lastParticipation ? new Date(lastParticipation.activityEndDate || lastParticipation.activityStartDate) : null,
  ].filter(Boolean);

  let c5IsNA = false;
  let c5Rating = null;
  let lastCollaborationDate = null;

  if (candidateDates.length === 0) {
    c5IsNA = true;
  } else {
    lastCollaborationDate = new Date(Math.max(...candidateDates.map(d => d.getTime())));
    const daysSinceLast = Math.floor((Date.now() - lastCollaborationDate.getTime()) / 86400000);
    c5Rating = lookupRating(daysSinceLast, criteria[4].ratingThresholds.ratings);
  }

  // completedActivityCount = sum of c1Count (events + renewals) + c2Count (applicants + participation)
  const completedActivityCount = c1Count + c2Count;

  const criteriaRatings = [
    {
      criteriaName: criteria[0].name,
      systemSuggestedRating: c1Rating,
      rating: c1Rating,
      isNA: c1IsNA,
      weightUsed: criteria[0].weight,
      effectiveWeight: 0,
      weightedScore: null,
      supportingRecords: [],
    },
    {
      criteriaName: criteria[1].name,
      systemSuggestedRating: c2Rating,
      rating: c2Rating,
      isNA: c2IsNA,
      weightUsed: criteria[1].weight,
      effectiveWeight: 0,
      weightedScore: null,
      supportingRecords: [],
    },
    {
      criteriaName: criteria[2].name,
      systemSuggestedRating: c3Rating,
      rating: c3Rating,
      isNA: c3IsNA,
      weightUsed: criteria[2].weight,
      effectiveWeight: 0,
      weightedScore: null,
      supportingRecords: [],
    },
    {
      criteriaName: criteria[3].name,
      systemSuggestedRating: c4Rating,
      rating: c4Rating,
      isNA: c4IsNA,
      weightUsed: criteria[3].weight,
      effectiveWeight: 0,
      weightedScore: null,
      supportingRecords: [],
    },
    {
      criteriaName: criteria[4].name,
      systemSuggestedRating: c5Rating,
      rating: c5Rating,
      isNA: c5IsNA,
      weightUsed: criteria[4].weight,
      effectiveWeight: 0,
      weightedScore: null,
      supportingRecords: [],
    },
  ];

  return { criteriaRatings, lastCollaborationDate, completedActivityCount };
}

function computeScore(criteriaRatings, config) {
  const sumNAWeight = criteriaRatings
    .filter(c => c.isNA)
    .reduce((sum, c) => sum + c.weightUsed, 0);

  if (sumNAWeight > 0.5) {
    return { criteriaRatings, totalScore: null, classification: 'Not Yet Evaluated' };
  }

  const totalNonNAWeight = criteriaRatings
    .filter(c => !c.isNA && c.rating != null)
    .reduce((sum, c) => sum + c.weightUsed, 0);

  if (totalNonNAWeight === 0) {
    return { criteriaRatings, totalScore: null, classification: 'Not Yet Evaluated' };
  }

  const updatedRatings = criteriaRatings.map(c => {
    if (c.isNA || c.rating == null) {
      return { ...c, effectiveWeight: 0, weightedScore: null };
    }
    const effectiveWeight = c.weightUsed / totalNonNAWeight;
    const weightedScore = c.rating * effectiveWeight;
    return { ...c, effectiveWeight, weightedScore };
  });

  const rawScore = updatedRatings.reduce((sum, c) => sum + (c.weightedScore || 0), 0);
  const totalScore = Math.min(5.0, Math.max(1.0, rawScore));

  const tiers = config.classificationTiers;
  const tier = tiers.find(t => totalScore >= t.minScore && totalScore <= t.maxScore);
  const classification = tier ? tier.label : 'Not Yet Evaluated';

  return { criteriaRatings: updatedRatings, totalScore, classification };
}

module.exports = { gatherCriteriaData, computeScore };
