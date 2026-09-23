const express = require('express');
const router = express.Router();
const Partner = require('../models/Partner');
const Applicant = require('../models/Applicant');
const Document = require('../models/Document');
const { protect } = require('../middleware/auth');

// Helper: compute effective status (mirrors partners route logic)
const getEffectiveStatus = (p) => {
  if (p.expirationDate && new Date(p.expirationDate) < new Date()) return 'Expired';
  return p.mouStatus;
};

// GET /api/reports/summary
router.get('/summary', protect, async (req, res) => {
  try {
    const allPartners = await Partner.find();
    const now = new Date();

    // Partners by region (all including expired)
    const regionMap = {};
    const statusMap = { Active: 0, Pending: 0, Expired: 0 };
    allPartners.forEach(p => {
      const s = getEffectiveStatus(p);
      regionMap[p.region] = (regionMap[p.region] || 0) + 1;
      if (statusMap[s] !== undefined) statusMap[s]++;
      else statusMap['Expired']++;
    });
    const partnersByRegion = Object.entries(regionMap).map(([_id, count]) => ({ _id, count }));

    // Partners by status (Active / Pending / Expired)
    const partnersByStatus = Object.entries(statusMap).map(([_id, count]) => ({ _id, count }));

    // Expired partners list (for the report)
    const expiredPartners = allPartners
      .filter(p => getEffectiveStatus(p) === 'Expired')
      .map(p => ({
        _id: p._id,
        institutionName: p.institutionName,
        country: p.country,
        region: p.region,
        expirationDate: p.expirationDate,
      }));

    // Applicants by program type
    const applicantsByProgram = await Applicant.aggregate([
      { $group: { _id: '$programType', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]);

    // Applicants by mobility type (new 4-value enum)
    const applicantsByMobility = await Applicant.aggregate([
      { $group: { _id: '$mobilityType', count: { $sum: 1 } } },
    ]);

    // Documents by type
    const documentsByType = await Document.aggregate([
      { $group: { _id: '$type', count: { $sum: 1 } } },
    ]);

    // Counts using new mobility enum values
    const outbound        = await Applicant.countDocuments({ mobilityType: 'Outbound Filipino Students' });
    const inbound         = await Applicant.countDocuments({ mobilityType: 'Inbound Foreign Students' });
    const faculty         = await Applicant.countDocuments({ mobilityType: 'IZN Involvement of Faculty' });
    const foreignVisitors = await Applicant.countDocuments({ mobilityType: 'Foreign Visitors' });

    // Legacy counts for backward compat
    const legacyOutbound = await Applicant.countDocuments({ mobilityType: 'Outbound' });
    const legacyInbound  = await Applicant.countDocuments({ mobilityType: 'Inbound' });

    const awardQualifiers = await Applicant.countDocuments({ globalMobilityAwardQualifier: true });

    res.json({
      partnersByRegion,
      partnersByStatus,
      expiredPartners,
      expiredCount: statusMap.Expired || 0,
      applicantsByProgram,
      applicantsByMobility,
      documentsByType,
      outbound:        outbound + legacyOutbound,
      inbound:         inbound  + legacyInbound,
      faculty,
      foreignVisitors,
      awardQualifiers,
      totalPartners: allPartners.length,
      activePartners: statusMap.Active || 0,
      pendingPartners: statusMap.Pending || 0,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/reports/dashboard
router.get('/dashboard', protect, async (req, res) => {
  try {
    const allPartners = await Partner.find({}, 'mouStatus expirationDate');
    const now = new Date();
    let activeCollaborations = 0, pendingRenewals = 0, expiredCount = 0;
    allPartners.forEach(p => {
      const s = getEffectiveStatus(p);
      if (s === 'Active')   activeCollaborations++;
      else if (s === 'Pending') pendingRenewals++;
      else expiredCount++;
    });

    const totalApplicants = await Applicant.countDocuments();

    res.json({
      totalPartners: allPartners.length,
      activeCollaborations,
      pendingRenewals,
      expiredCount,
      totalApplicants,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
