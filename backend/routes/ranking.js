const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

const { protect, adminOnly, staffOrAdmin } = require('../middleware/auth');
const RankingConfig = require('../models/RankingConfig');
const PartnerEvaluation = require('../models/PartnerEvaluation');
const Partner = require('../models/Partner');
const ActivityLog = require('../models/ActivityLog');
const { gatherCriteriaData, computeScore } = require('../utils/rankingEngine');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function validateConfig(body) {
  const errors = [];

  // evaluationPeriodYears
  if (body.evaluationPeriodYears !== undefined) {
    const y = body.evaluationPeriodYears;
    if (!Number.isInteger(y) || y < 1) {
      errors.push('evaluationPeriodYears must be a positive integer >= 1.');
    }
  }

  // criteria weights
  if (Array.isArray(body.criteria)) {
    const weightSum = body.criteria.reduce((s, c) => s + (c.weight || 0), 0);
    if (Math.abs(weightSum - 1.0) > 0.001) {
      errors.push(`Criteria weights must sum to 1.00 (current sum: ${weightSum.toFixed(4)}).`);
    }

    // ratingThresholds per criterion
    for (const c of body.criteria) {
      if (!c.ratingThresholds || typeof c.ratingThresholds !== 'object') {
        errors.push(`Criterion "${c.name || '?'}" has a missing or invalid ratingThresholds.`);
        continue;
      }
      const ratings = c.ratingThresholds.ratings;
      if (!Array.isArray(ratings) || ratings.length === 0) {
        errors.push(`Criterion "${c.name || '?'}" ratingThresholds.ratings must be a non-empty array.`);
        continue;
      }

      // Check overlaps within this criterion's ratings
      const sorted = [...ratings].sort((a, b) => a.minValue - b.minValue);
      for (let i = 0; i < sorted.length - 1; i++) {
        if (sorted[i].maxValue >= sorted[i + 1].minValue) {
          errors.push(`Criterion "${c.name || '?'}" has overlapping rating ranges.`);
          break;
        }
        if (sorted[i].maxValue + 1 < sorted[i + 1].minValue) {
          errors.push(`Criterion "${c.name || '?'}" has a gap in rating ranges.`);
          break;
        }
      }
    }
  }

  // classificationTiers
  if (Array.isArray(body.classificationTiers)) {
    const sorted = [...body.classificationTiers].sort((a, b) => a.minScore - b.minScore);
    for (let i = 0; i < sorted.length - 1; i++) {
      if (sorted[i].maxScore >= sorted[i + 1].minScore) {
        errors.push(`Classification tiers "${sorted[i].label}" and "${sorted[i + 1].label}" overlap.`);
      }
    }
  }

  return errors;
}

// ---------------------------------------------------------------------------
// Routes — static routes BEFORE /:partnerId
// ---------------------------------------------------------------------------

// GET /config
router.get('/config', protect, async (req, res) => {
  try {
    const config = await RankingConfig.findOne();
    res.json(config || {});
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /config
router.put('/config', protect, adminOnly, async (req, res) => {
  const errors = validateConfig(req.body);
  if (errors.length) {
    return res.status(422).json({ message: errors[0], errors });
  }
  try {
    const updated = await RankingConfig.findOneAndUpdate(
      {},
      { ...req.body, updatedBy: req.user._id, updatedAt: new Date() },
      { upsert: true, new: true, runValidators: false }
    );
    await ActivityLog.create({
      action: 'Ranking Config Updated',
      description: 'Ranking configuration updated',
      performedBy: req.user._id,
      performedByName: req.user.name,
      category: 'Other',
    });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /
router.get('/', protect, async (req, res) => {
  try {
    const { search, classification, country, sort = 'score_desc' } = req.query;

    const partners = await Partner.find().lean();

    // Aggregate latest evaluation per partner
    const latestEvals = await PartnerEvaluation.aggregate([
      { $sort: { partner: 1, evaluatedAt: -1 } },
      { $group: { _id: '$partner', doc: { $first: '$$ROOT' } } },
      { $replaceRoot: { newRoot: '$doc' } },
    ]);

    const evalMap = new Map();
    for (const e of latestEvals) {
      evalMap.set(e.partner.toString(), e);
    }

    let results = partners.map(p => {
      const evaluation = evalMap.get(p._id.toString()) || null;
      return {
        partner: { _id: p._id, institutionName: p.institutionName, country: p.country },
        evaluation: evaluation ? {
          totalScore: evaluation.totalScore,
          classification: evaluation.classification,
          lastCollaborationDate: evaluation.lastCollaborationDate,
          completedActivityCount: evaluation.completedActivityCount,
          evaluationPeriod: evaluation.evaluationPeriod,
          evaluatedAt: evaluation.evaluatedAt,
        } : {
          totalScore: null,
          classification: 'Not Yet Evaluated',
          lastCollaborationDate: null,
          completedActivityCount: 0,
          evaluationPeriod: null,
          evaluatedAt: null,
        },
      };
    });

    // Apply filters
    if (search) {
      const re = new RegExp(search, 'i');
      results = results.filter(r => re.test(r.partner.institutionName));
    }
    if (classification) {
      results = results.filter(r => r.evaluation.classification === classification);
    }
    if (country) {
      results = results.filter(r => r.partner.country === country);
    }

    // Split evaluated vs unevaluated
    const evaluated = results.filter(r => r.evaluation.totalScore != null);
    const unevaluated = results.filter(r => r.evaluation.totalScore == null);

    // Sort evaluated
    if (sort === 'score_asc') {
      evaluated.sort((a, b) => a.evaluation.totalScore - b.evaluation.totalScore);
    } else if (sort === 'name_asc') {
      evaluated.sort((a, b) => a.partner.institutionName.localeCompare(b.partner.institutionName));
    } else if (sort === 'name_desc') {
      evaluated.sort((a, b) => b.partner.institutionName.localeCompare(a.partner.institutionName));
    } else {
      // score_desc default
      evaluated.sort((a, b) => b.evaluation.totalScore - a.evaluation.totalScore);
    }

    // Dense rank
    let rank = 1;
    let prevScore = null;
    let prevRank = 1;
    const rankedEvaluated = evaluated.map((r, idx) => {
      if (idx === 0) {
        prevScore = r.evaluation.totalScore;
        prevRank = 1;
        rank = 1;
      } else if (r.evaluation.totalScore === prevScore) {
        rank = prevRank;
      } else {
        rank = prevRank + 1;
        prevRank = rank;
        prevScore = r.evaluation.totalScore;
      }
      return { rank, ...r };
    });

    const rankedUnevaluated = unevaluated.map(r => ({ rank: null, ...r }));

    res.json([...rankedEvaluated, ...rankedUnevaluated]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /stats
router.get('/stats', protect, async (req, res) => {
  try {
    const partners = await Partner.countDocuments();
    const latestEvals = await PartnerEvaluation.aggregate([
      { $sort: { partner: 1, evaluatedAt: -1 } },
      { $group: { _id: '$partner', classification: { $first: '$classification' } } },
    ]);

    const counts = {};
    for (const e of latestEvals) {
      counts[e.classification] = (counts[e.classification] || 0) + 1;
    }

    const evaluatedCount = latestEvals.length;
    counts['Not Yet Evaluated'] = (counts['Not Yet Evaluated'] || 0) + (partners - evaluatedCount);

    res.json(counts);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /calculate
router.post('/calculate', protect, staffOrAdmin, async (req, res) => {
  try {
    const config = await RankingConfig.findOne();
    if (!config) {
      return res.status(500).json({ message: 'RankingConfig not found. Please seed the database.' });
    }

    let partners;
    if (req.body.partnerId) {
      if (!isValidObjectId(req.body.partnerId)) {
        return res.status(400).json({ message: 'Invalid partnerId.' });
      }
      const p = await Partner.findById(req.body.partnerId).lean();
      if (!p) return res.status(404).json({ message: 'Partner not found.' });
      partners = [p];
    } else {
      partners = await Partner.find().lean();
    }

    const periodEnd = new Date();
    const periodStart = new Date();
    periodStart.setFullYear(periodStart.getFullYear() - config.evaluationPeriodYears);

    let successCount = 0;
    const errors = [];

    for (const partner of partners) {
      try {
        const { criteriaRatings, lastCollaborationDate, completedActivityCount } =
          await gatherCriteriaData(partner._id, periodStart, periodEnd, config);

        const { criteriaRatings: scored, totalScore, classification } =
          computeScore(criteriaRatings, config);

        await PartnerEvaluation.create({
          partner: partner._id,
          evaluationPeriod: { startDate: periodStart, endDate: periodEnd },
          criteriaRatings: scored,
          totalScore,
          classification,
          lastCollaborationDate,
          completedActivityCount,
          evaluatedBy: req.user._id,
          evaluatedAt: new Date(),
          rankingConfigSnapshot: config.toObject ? config.toObject() : config,
        });
        successCount++;
      } catch (err) {
        errors.push({ partnerId: partner._id, message: err.message });
      }
    }

    await ActivityLog.create({
      action: 'Rankings Calculated',
      description: `Calculated rankings for ${successCount} partner(s)`,
      performedBy: req.user._id,
      performedByName: req.user.name,
      category: 'Other',
    });

    res.json({ calculated: successCount, errors });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /:partnerId
router.get('/:partnerId', protect, async (req, res) => {
  if (!isValidObjectId(req.params.partnerId)) {
    return res.status(400).json({ message: 'Invalid partnerId.' });
  }
  try {
    const evaluation = await PartnerEvaluation.findOne({ partner: req.params.partnerId })
      .sort({ evaluatedAt: -1 })
      .lean();
    if (!evaluation) {
      return res.json({ partner: req.params.partnerId, classification: 'Not Yet Evaluated', totalScore: null });
    }
    res.json(evaluation);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /:partnerId
router.put('/:partnerId', protect, staffOrAdmin, async (req, res) => {
  if (!isValidObjectId(req.params.partnerId)) {
    return res.status(400).json({ message: 'Invalid partnerId.' });
  }

  const { criteriaRatings, adjustmentReason } = req.body;

  if (!Array.isArray(criteriaRatings) || criteriaRatings.length === 0) {
    return res.status(422).json({ message: 'criteriaRatings must be a non-empty array.' });
  }
  if (!adjustmentReason || typeof adjustmentReason !== 'string' || adjustmentReason.trim() === '') {
    return res.status(422).json({ message: 'adjustmentReason is required and must not be empty.' });
  }

  try {
    const partner = await Partner.findById(req.params.partnerId).lean();
    if (!partner) return res.status(404).json({ message: 'Partner not found.' });

    const evaluation = await PartnerEvaluation.findOne({ partner: req.params.partnerId })
      .sort({ evaluatedAt: -1 });
    if (!evaluation) {
      return res.status(404).json({ message: 'No evaluation found for this partner.' });
    }

    // Merge criteriaRatings by criteriaName
    const overrideMap = new Map(criteriaRatings.map(c => [c.criteriaName, c]));
    const merged = evaluation.criteriaRatings.map(c => {
      const override = overrideMap.get(c.criteriaName);
      if (override) {
        return { ...c.toObject ? c.toObject() : c, ...override };
      }
      return c;
    });

    // Recompute using stored snapshot
    const snapshot = evaluation.rankingConfigSnapshot || {};
    const { criteriaRatings: scored, totalScore, classification } = computeScore(merged, snapshot);

    evaluation.criteriaRatings = scored;
    evaluation.totalScore = totalScore;
    evaluation.classification = classification;
    evaluation.isManualOverride = true;
    evaluation.adjustmentReason = adjustmentReason.trim();
    evaluation.evaluatedBy = req.user._id;
    evaluation.evaluatedAt = new Date();

    await evaluation.save();

    await ActivityLog.create({
      action: 'Partner Evaluation Updated',
      description: `Manual override applied for ${partner.institutionName}`,
      performedBy: req.user._id,
      performedByName: req.user.name,
      relatedTo: partner.institutionName,
      category: 'Other',
    });

    res.json(evaluation);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /:partnerId/history
router.get('/:partnerId/history', protect, async (req, res) => {
  if (!isValidObjectId(req.params.partnerId)) {
    return res.status(400).json({ message: 'Invalid partnerId.' });
  }
  try {
    const history = await PartnerEvaluation.find({ partner: req.params.partnerId })
      .sort({ evaluatedAt: -1 })
      .lean();
    res.json(history || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// (history route is grouped adjacent to the other /:partnerId handlers above)

module.exports = router;
