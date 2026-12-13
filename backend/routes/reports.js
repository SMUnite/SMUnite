const express = require('express');
const router = express.Router();
const Partner = require('../models/Partner');
const Applicant = require('../models/Applicant');
const Document = require('../models/Document');
const Event = require('../models/Event');
const Membership = require('../models/Membership');
const ChedActivity = require('../models/ChedActivity');
const ActivityLog = require('../models/ActivityLog');
const ApplicationForm = require('../models/ApplicationForm');
const { getMergedParticipations } = require('../utils/participations');
const { protect } = require('../middleware/auth');

// Helper: compute effective status (mirrors partners route logic)
const getEffectiveStatus = (p) => {
  if (p.expirationDate && new Date(p.expirationDate) < new Date()) return 'Expired';
  return p.mouStatus;
};

// GET /api/reports/summary
router.get('/summary', protect, async (req, res) => {
  try {
    const { schoolYear: filterSY, partnersYear: filterPY } = req.query;
    const allPartners = await Partner.find();
    const now = new Date();

    // Partners — optionally filtered by school year (overlap logic)
    let partnersForStats = allPartners;
    if (filterPY && filterPY !== 'All') {
      const parts = filterPY.split(/[-\u2013]/);
      const startYear = parseInt(parts[0], 10);
      const endYear   = parseInt(parts[1], 10);
      if (!isNaN(startYear) && !isNaN(endYear)) {
        const syStart = new Date(startYear, 5, 1);
        const syEnd   = new Date(endYear,   4, 31);
        partnersForStats = allPartners.filter(p => {
          const moStart = p.dateSigned     ? new Date(p.dateSigned)     : null;
          const moEnd   = p.expirationDate ? new Date(p.expirationDate) : null;
          const startOk = moStart ? moStart <= syEnd : true;
          const endOk   = moEnd   ? moEnd   >= syStart : true;
          return startOk && endOk;
        });
      }
    }

    // Partners by region (all including expired)
    const regionMap = {};
    const statusMap = { Active: 0, Pending: 0, Expired: 0 };
    partnersForStats.forEach(p => {
      const s = getEffectiveStatus(p);
      regionMap[p.region] = (regionMap[p.region] || 0) + 1;
      if (statusMap[s] !== undefined) statusMap[s]++;
      else statusMap['Expired']++;
    });
    const partnersByRegion = Object.entries(regionMap).map(([_id, count]) => ({ _id, count }));

    // Partners by status (Active / Pending / Expired)
    const partnersByStatus = Object.entries(statusMap).map(([_id, count]) => ({ _id, count }));

    // Expired partners list (for the report)
    const expiredPartners = partnersForStats
      .filter(p => getEffectiveStatus(p) === 'Expired')
      .map(p => ({
        _id: p._id,
        institutionName: p.institutionName,
        country: p.country,
        region: p.region,
        expirationDate: p.expirationDate,
      }));

    // Build distinct school years from all partner dates (always use all partners)
    const sySet = new Set();
    allPartners.forEach(p => {
      if (p.dateSigned)     sySet.add(getSchoolYear(p.dateSigned));
      if (p.expirationDate) sySet.add(getSchoolYear(p.expirationDate));
    });
    const partnerSchoolYears = [...sySet].filter(Boolean).sort();

    // Participation-based stats: merge ParticipationHistory records with
    // Applicant documents (Applicants that never got a mirrored history
    // record still contribute one participation each).
    const { participations: allParticipations, applicantsById } = await getMergedParticipations();

    // Filter participations by school year if requested
    const participations = filterSY && filterSY !== 'All'
      ? allParticipations.filter(p => p.schoolYear === filterSY)
      : allParticipations;

    // Distinct participant school years (from all participations)
    const participantSYSet = new Set(allParticipations.map(p => p.schoolYear).filter(Boolean));
    const participantSchoolYears = [...participantSYSet].sort();

    const programMap = {};
    const mobilityMap = {};
    let outbound = 0, inbound = 0, faculty = 0, foreignVisitors = 0;

    // Award qualifiers are counted per unique person (the original
    // semantics), not once per flagged participation record.
    const awarded = new Set();

    participations.forEach(p => {
      const program = p.programType ?? '';
      programMap[program] = (programMap[program] || 0) + 1;

      const mob = p.mobilityType ?? '';
      mobilityMap[mob] = (mobilityMap[mob] || 0) + 1;
      if (mob === 'Outbound Filipino Students' || mob === 'Outbound') outbound++;
      else if (mob === 'Inbound Foreign Students' || mob === 'Inbound') inbound++;
      else if (mob === 'IZN Involvement of Faculty') faculty++;
      else if (mob === 'Foreign Visitors') foreignVisitors++;

      if (p.globalMobilityAwardQualifier) awarded.add(p.applicantId);
    });
    if (!filterSY || filterSY === 'All') {
      applicantsById.forEach((a, id) => {
        if (a.globalMobilityAwardQualifier) awarded.add(id);
      });
    }
    const awardQualifiers = awarded.size;

    // Participations by program type
    const applicantsByProgram = Object.entries(programMap)
      .map(([_id, count]) => ({ _id, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Participations by mobility type (new 4-value enum)
    const applicantsByMobility = Object.entries(mobilityMap)
      .map(([_id, count]) => ({ _id, count }));

    // Documents by type
    const documentsByType = await Document.aggregate([
      { $group: { _id: '$type', count: { $sum: 1 } } },
    ]);

    res.json({
      partnersByRegion,
      partnersByStatus,
      expiredPartners,
      expiredCount: statusMap.Expired || 0,
      partnerSchoolYears,
      applicantsByProgram,
      applicantsByMobility,
      participantSchoolYears,
      documentsByType,
      outbound,
      inbound,
      faculty,
      foreignVisitors,
      awardQualifiers,
      totalPartners: partnersForStats.length,
      activePartners: statusMap.Active || 0,
      pendingPartners: statusMap.Pending || 0,

      // ── Events ──────────────────────────────────────────────────────────
      totalEvents:     await Event.countDocuments(),
      upcomingEvents:  await Event.countDocuments({ status: 'Upcoming' }),
      ongoingEvents:   await Event.countDocuments({ status: 'Ongoing' }),
      completedEvents: await Event.countDocuments({ status: 'Completed' }),
      eventsByStatus:  await Event.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort:  { _id: 1 } },
      ]),
      recentEvents: await Event.find()
        .sort({ startDate: -1 })
        .limit(5)
        .select('eventName startDate endDate status venue'),

      // ── Memberships ──────────────────────────────────────────────────────
      totalMemberships:  await Membership.countDocuments(),
      activeMemberships: await Membership.countDocuments({ membershipStatus: 'Active' }),
      membershipsByType: await Membership.aggregate([
        { $group: { _id: '$organizationType', count: { $sum: 1 } } },
        { $sort:  { count: -1 } },
      ]),
      expiringMemberships: await Membership.find({
        expiryDate: {
          $gte: new Date(),
          $lte: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
        },
      }).select('organizationName acronym expiryDate membershipStatus'),

      // ── CHED Activities ──────────────────────────────────────────────────
      totalChed:      await ChedActivity.countDocuments(),
      pendingChed:    await ChedActivity.countDocuments({ status: 'Pending' }),
      approvedChed:   await ChedActivity.countDocuments({ status: 'Approved' }),
      submittedChed:  await ChedActivity.countDocuments({ status: 'Submitted' }),
      chedByType:     await ChedActivity.aggregate([
        { $group: { _id: '$activityType', count: { $sum: 1 } } },
        { $sort:  { count: -1 } },
      ]),
      chedByStatus:   await ChedActivity.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/reports/enrollment-trend
// Groups applicants by schoolYear and mobilityType to show enrollment trend over time
router.get('/enrollment-trend', protect, async (req, res) => {
  try {
    // Merge ParticipationHistory records with Applicant documents so every
    // participation (including "Record under existing profile" entries) is
    // grouped, not just Applicant rows.
    const { participations } = await getMergedParticipations();

    // One row per participation with a known school year
    const raw = participations.filter(p => p.schoolYear && p.schoolYear !== '');

    // Pivot into: [{ schoolYear, Outbound, Inbound, Faculty, Visitors, total }]
    const yearMap = {};
    raw.forEach(p => {
      const yr  = p.schoolYear;
      const mob = p.mobilityType;
      if (!yearMap[yr]) yearMap[yr] = { schoolYear: yr, Outbound: 0, Inbound: 0, Faculty: 0, Visitors: 0, total: 0 };
      if (mob === 'Outbound Filipino Students' || mob === 'Outbound') yearMap[yr].Outbound++;
      else if (mob === 'Inbound Foreign Students' || mob === 'Inbound') yearMap[yr].Inbound++;
      else if (mob === 'IZN Involvement of Faculty') yearMap[yr].Faculty++;
      else if (mob === 'Foreign Visitors') yearMap[yr].Visitors++;
      yearMap[yr].total++;
    });

    const trend = Object.values(yearMap).sort((a, b) => a.schoolYear.localeCompare(b.schoolYear));

    // Compute year-over-year % change on total
    const withChange = trend.map((row, i) => {
      if (i === 0) return { ...row, pctChange: null };
      const prev = trend[i - 1].total;
      const pct  = prev === 0 ? null : parseFloat((((row.total - prev) / prev) * 100).toFixed(1));
      return { ...row, pctChange: pct };
    });

    res.json(withChange);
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

    // Mobility type breakdowns for dashboard KPI cards
    const inboundFaculty  = await Applicant.countDocuments({ mobilityType: 'IZN Involvement of Faculty', mobilityDirection: 'Inbound' });
    const inboundStudent  = await Applicant.countDocuments({ mobilityType: 'Inbound Foreign Students' });
    const outboundFaculty = await Applicant.countDocuments({ mobilityType: 'IZN Involvement of Faculty', mobilityDirection: 'Outbound' });
    const outboundStudent = await Applicant.countDocuments({ mobilityType: 'Outbound Filipino Students' });

    res.json({
      totalPartners: allPartners.length,
      activeCollaborations,
      pendingRenewals,
      expiredCount,
      totalApplicants,
      inboundFaculty,
      inboundStudent,
      outboundFaculty,
      outboundStudent,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/reports/export/partners  — CSV download
router.get('/export/partners', protect, async (req, res) => {
  try {
    const partners = await Partner.find().lean();
    const rows = [
      ['Institution Name','Country','Region','Status','Documents','Areas of Collaboration','Date Signed','Expiration Date','Contact Person','Contact Email','Website'],
      ...partners.map(p => [
        p.institutionName,
        p.country,
        p.region,
        p.mouStatus,
        (p.documents || []).join('; '),
        (p.areasOfCollaboration || []).join('; '),
        p.dateSigned     ? new Date(p.dateSigned).toISOString().slice(0,10)     : '',
        p.expirationDate ? new Date(p.expirationDate).toISOString().slice(0,10) : '',
        p.contactPerson  || (p.contactPersons?.[0]?.name  || ''),
        p.contactEmail   || (p.contactPersons?.[0]?.email || ''),
        p.website || '',
      ]),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="partners.csv"');
    res.send(csv);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/reports/export/applicants  — CSV download
router.get('/export/applicants', protect, async (req, res) => {
  try {
    // One row per participation (ParticipationHistory records plus Applicants
    // without history), joined with the parent Applicant for identity info.
    const { participations, applicantsById } = await getMergedParticipations();

    const rows = [
      ['Full Name','Course & Year','School','School Year','Mobility Type','Program / Activity','Activity Type','Activity Status','Platform','Partner Institution','Start Date','End Date','Award Received','App. Status','Narrative Report','Evaluation','Social Media','CHED IAS','CHED R02','CHED Endorsement'],
      ...participations.map(p => {
        const parent = applicantsById.get(p.applicantId);
        return [
          parent?.studentName  || p.studentName  || '',
          parent?.courseAndYear || p.courseAndYear || '',
          parent?.school       || p.school       || '',
          p.schoolYear || '',
          p.mobilityType || '',
          p.programType || p.activityName || '',
          p.activityType || p.activityTypeOther || '',
          p.activityStatus || '',
          p.platform || '',
          p.partnerInstitutionName || '',
          p.activityStartDate ? new Date(p.activityStartDate).toISOString().slice(0,10) : '',
          p.activityEndDate   ? new Date(p.activityEndDate).toISOString().slice(0,10)   : '',
          p.awardReceived || '',
          p.status || '',
          p.narrativeReport      ? 'Yes' : 'No',
          p.evaluation           ? 'Yes' : 'No',
          p.socialMediaChecklist ? 'Yes' : 'No',
          p.chedIASRegistration  ? 'Yes' : 'No',
          p.chedR02Submission    ? 'Yes' : 'No',
          p.chedEndorsement      ? 'Yes' : 'No',
        ];
      }),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="applicants.csv"');
    res.send(csv);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/reports/export/events  — CSV download
router.get('/export/events', protect, async (req, res) => {
  try {
    const events = await Event.find().lean();
    const rows = [
      ['Event Name','Status','Start Date','End Date','Venue','Collaborators','Participants','Notes'],
      ...events.map(e => [
        e.eventName, e.status,
        e.startDate ? new Date(e.startDate).toISOString().slice(0,10) : '',
        e.endDate   ? new Date(e.endDate).toISOString().slice(0,10)   : '',
        e.venue || '',
        (e.collaborators || []).map(c => c.partnerName).join('; '),
        (e.participants  || []).map(p => p.participantName).join('; '),
        e.notes || '',
      ]),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="events.csv"');
    res.send(csv);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/reports/export/memberships  — CSV download
router.get('/export/memberships', protect, async (req, res) => {
  try {
    const memberships = await Membership.find().lean();
    const rows = [
      ['Organization','Acronym','Type','Membership Type','Status','Date Joined','Expiry Date','Focal Person','Focal Email','Annual Fee'],
      ...memberships.map(m => [
        m.organizationName, m.acronym || '', m.organizationType,
        m.membershipType, m.membershipStatus,
        m.dateJoined  ? new Date(m.dateJoined).toISOString().slice(0,10)  : '',
        m.expiryDate  ? new Date(m.expiryDate).toISOString().slice(0,10)  : '',
        m.focalPerson || '', m.focalEmail || '', m.annualFee || '',
      ]),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="memberships.csv"');
    res.send(csv);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/reports/export/ched  — CSV download
router.get('/export/ched', protect, async (req, res) => {
  try {
    const activities = await ChedActivity.find().lean();
    const rows = [
      ['Activity Name','Type','Status','School Year','Implementing Unit','Reference No.','Deadline','Date Submitted','Date Approved','Related Partners','Related Participants','Remarks'],
      ...activities.map(a => [
        a.activityName, a.activityType, a.status,
        a.schoolYear || '', a.implementingUnit || '', a.referenceNumber || '',
        a.deadline      ? new Date(a.deadline).toISOString().slice(0,10)      : '',
        a.dateSubmitted ? new Date(a.dateSubmitted).toISOString().slice(0,10) : '',
        a.dateApproved  ? new Date(a.dateApproved).toISOString().slice(0,10)  : '',
        (a.relatedPartners     || []).map(p => p.partnerName).filter(Boolean).join('; ')     || '',
        (a.relatedParticipants || []).map(p => p.participantName).filter(Boolean).join('; ') || '',
        a.remarks || '',
      ]),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="ched-activities.csv"');
    res.send(csv);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/reports/export/documents — CSV manifest of all documents
router.get('/export/documents', protect, async (req, res) => {
  try {
    const { types, status } = req.query;
    const filter = {};
    if (types)  filter.type   = { $in: types.split(',').map(t => t.trim()) };
    if (status && status !== 'All') filter.status = status;

    const docs = await Document.find(filter)
      .populate('partner',   'institutionName')
      .populate('applicant', 'studentName')
      .sort({ createdAt: -1 })
      .lean();

    const rows = [
      ['Document Name','Type','Status','Partner Institution','Participant','School Year','Mobility','External Link / File URL','File Size','Last Modified'],
      ...docs.map(d => [
        d.documentName || '',
        d.type         || '',
        d.status       || '',
        d.partner?.institutionName || d.partnerName   || '',
        d.applicant?.studentName   || d.applicantName || '',
        d.schoolYear   || d.year   || '',
        d.mobility     || '',
        d.externalLink || '',
        d.fileSize     || '',
        d.updatedAt ? new Date(d.updatedAt).toISOString().slice(0,10) : '',
      ]),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="documents.csv"');
    res.send(csv);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/reports/export/applications — CSV download
router.get('/export/applications', protect, async (req, res) => {
  try {
    const forms = await ApplicationForm.find().sort({ createdAt: -1 }).lean();
    const rows = [
      ['Name','Prefix','First Name','Middle Name','Last Name','Suffix',
       'Activity','Date of Activity','Place','Sponsors','International Partners',
       'Reason for Applying','Course & Year','Position / Role',
       'Email','Contact Number','Facebook','Passport No.','Passport Valid Until',
       'Co-Curricular Affiliations','Activities Conducted',
       'Extra-Curricular Affiliations','Extra Activities Conducted',
       'International Mobility Experience','Status','Date Applied'],
      ...forms.map(f => [
        f.name || '',
        f.prefix || '', f.firstName || '', f.middleName || '', f.lastName || '', f.suffix || '',
        f.internalizationActivity || '',
        f.dateOfActivity || '',
        f.placeOfActivity || '',
        f.sponsors || '',
        f.internationalPartners || '',
        f.reasonForApplying || '',
        f.courseAndYear || '',
        f.positionRole || '',
        f.email || '',
        f.contactNumber || '',
        f.facebookName || '',
        f.passportNumber || '',
        f.passportValidUntil ? new Date(f.passportValidUntil).toISOString().slice(0,10) : '',
        f.coCurricularAffiliations || '',
        f.activitiesConducted || '',
        f.extraCurricularAffiliations || '',
        f.extraActivitiesConducted || '',
        f.internationalMobilityExperience || '',
        f.status || '',
        f.createdAt ? new Date(f.createdAt).toISOString().slice(0,10) : '',
      ]),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="applications.csv"');
    res.send(csv);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/reports/export/activitylogs — CSV download
router.get('/export/activitylogs', protect, async (req, res) => {
  try {
    const logs = await ActivityLog.find().sort({ createdAt: -1 }).lean();
    const header = ['Action', 'Description', 'Category', 'Performed By', 'Related To', 'Date'];
    const rows = [
      header,
      ...logs.map(l => [
        l.action        || '',
        l.description   || '',
        l.category      || '',
        l.performedByName || '',
        l.relatedTo     || '',
        l.createdAt ? new Date(l.createdAt).toLocaleDateString('en-PH') : '',
      ]),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="activity-logs.csv"');
    res.send(csv);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// Helper: derive Philippine school year (June–May) from a date
// e.g. Aug 2024 → "2024–2025", Feb 2024 → "2023–2024"
const getSchoolYear = (date) => {
  if (!date) return null;
  const d     = new Date(date);
  const month = d.getMonth() + 1; // 1–12
  const year  = d.getFullYear();
  const start = month >= 6 ? year : year - 1;
  return `${start}–${start + 1}`;
};

// GET /api/reports/participants-by-institution
// Returns participant counts grouped by partnerInstitutionName.
// Optional query param: ?schoolYear=2024-2025
router.get('/participants-by-institution', protect, async (req, res) => {
  try {
    const { schoolYear } = req.query;
    const { participations } = await getMergedParticipations();

    const filtered = schoolYear && schoolYear !== 'All'
      ? participations.filter(p => p.schoolYear === schoolYear)
      : participations;

    const institutionMap = {};
    filtered.forEach(p => {
      const name = (p.partnerInstitutionName || '').trim() || 'Unknown';
      if (!institutionMap[name]) {
        institutionMap[name] = { students: 0, faculty: 0, visitors: 0, total: 0 };
      }
      const mob = p.mobilityType ?? '';
      if (mob === 'Outbound Filipino Students' || mob === 'Inbound Foreign Students') {
        institutionMap[name].students++;
      } else if (mob === 'IZN Involvement of Faculty') {
        institutionMap[name].faculty++;
      } else if (mob === 'Foreign Visitors') {
        institutionMap[name].visitors++;
      }
      institutionMap[name].total++;
    });

    const rows = Object.entries(institutionMap)
      .map(([institutionName, counts]) => ({ institutionName, ...counts }))
      .sort((a, b) => b.total - a.total);

    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/reports/events-by-year
// Returns all distinct school years + filtered event list
// Optional query param: ?schoolYear=2024–2025
router.get('/events-by-year', protect, async (req, res) => {
  try {
    const { schoolYear } = req.query;

    // Fetch all events with the fields we need
    const allEvents = await Event.find()
      .sort({ startDate: 1 })
      .select('eventName startDate endDate status venue collaborators participants')
      .lean();

    // Derive school year for every event
    const withSY = allEvents.map(e => ({
      ...e,
      schoolYear: getSchoolYear(e.startDate),
    }));

    // Build sorted list of distinct school years
    const schoolYears = [...new Set(
      withSY.map(e => e.schoolYear).filter(Boolean)
    )].sort();

    // Filter by requested school year
    const filtered = schoolYear && schoolYear !== 'All'
      ? withSY.filter(e => e.schoolYear === schoolYear)
      : withSY;

    // Group by school year for the summary
    const byYear = {};
    filtered.forEach(e => {
      const sy = e.schoolYear || 'Unknown';
      if (!byYear[sy]) byYear[sy] = { schoolYear: sy, total: 0, completed: 0, upcoming: 0, ongoing: 0, cancelled: 0, events: [] };
      byYear[sy].total++;
      if (e.status === 'Completed') byYear[sy].completed++;
      else if (e.status === 'Upcoming') byYear[sy].upcoming++;
      else if (e.status === 'Ongoing') byYear[sy].ongoing++;
      else if (e.status === 'Cancelled') byYear[sy].cancelled++;
      byYear[sy].events.push(e);
    });

    res.json({
      schoolYears,
      selectedYear: schoolYear || 'All',
      summary: Object.values(byYear).sort((a, b) => a.schoolYear.localeCompare(b.schoolYear)),
      events: filtered,
      total: filtered.length,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});


router.get('/notifications', protect, async (req, res) => {
  try {
    const now  = new Date();
    const soon = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000); // 90 days
    const eventStartSoon = new Date(now.getTime() + 7  * 24 * 60 * 60 * 1000); // 7 days
    const eventEndSoon   = new Date(now.getTime() + 3  * 24 * 60 * 60 * 1000); // 3 days

    const [allPartners, expiringMemberships, eventsStarting, eventsEnding, pendingApplicationsCount, pendingApplicationItems] = await Promise.all([
      Partner.find({}, 'institutionName country region mouStatus expirationDate').lean(),
      Membership.find(
        { expiryDate: { $gte: now, $lte: soon } },
        'organizationName acronym expiryDate membershipStatus'
      ).lean(),
      // upcoming events soon
      Event.find(
        { status: 'Upcoming', startDate: { $gte: now, $lte: eventStartSoon } },
        'eventName startDate endDate status venue'
      ).sort({ startDate: 1 }).lean(),
      // ongoing events ending soon
      Event.find(
        { status: 'Ongoing', endDate: { $gte: now, $lte: eventEndSoon } },
        'eventName startDate endDate status venue'
      ).sort({ endDate: 1 }).lean(),
      // count pending applications
      ApplicationForm.countDocuments({ status: 'Pending' }),
      // recent pending applications
      ApplicationForm.find({ status: 'Pending' })
        .sort({ createdAt: -1 })
        .limit(50)
        .select('_id name internalizationActivity dateOfApplication eventRef chedActivityRef')
        .populate('eventRef', 'status')
        .lean(),
    ]);

    const expiredPartners = allPartners
      .filter(p => getEffectiveStatus(p) === 'Expired')
      .map(p => ({
        _id:             p._id,
        institutionName: p.institutionName,
        country:         p.country,
        expirationDate:  p.expirationDate,
      }));

    const expiringPartners = allPartners
      .filter(p => {
        if (!p.expirationDate) return false;
        const exp = new Date(p.expirationDate);
        return exp >= now && exp <= soon && getEffectiveStatus(p) !== 'Expired';
      })
      .map(p => ({
        _id:             p._id,
        institutionName: p.institutionName,
        country:         p.country,
        expirationDate:  p.expirationDate,
      }));

    const eventAlerts = [...eventsStarting, ...eventsEnding];

    // Filter out applications whose linked event no longer exists or is Completed/Cancelled
    const INACTIVE_EVENT_STATUSES = ['Completed', 'Cancelled'];
    const filteredApplicationItems = pendingApplicationItems.filter(a => {
      if (!a.eventRef) return false; // event was deleted
      if (INACTIVE_EVENT_STATUSES.includes(a.eventRef.status)) return false;
      return true;
    }).slice(0, 10);
    const filteredApplicationCount = filteredApplicationItems.length;

    res.json({
      expiredPartners,
      expiringPartners,
      expiringMemberships,
      eventsStarting,
      eventsEnding,
      pendingApplications: { count: filteredApplicationCount, items: filteredApplicationItems },
      totalAlerts: expiredPartners.length + expiringPartners.length + expiringMemberships.length + eventAlerts.length + filteredApplicationCount,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/reports/partners-by-year
// Returns partners whose MOU start–expiration range overlaps the selected school year.
// School year format: "2024-2025". Overlap = startDate <= SY end AND expirationDate >= SY start.
router.get('/partners-by-year', protect, async (req, res) => {
  try {
    const { schoolYear } = req.query;
    const allPartners = await Partner.find().lean();

    // Build sorted list of distinct school years from partner dates
    const sySet = new Set();
    allPartners.forEach(p => {
      if (p.dateSigned)      sySet.add(getSchoolYear(p.dateSigned));
      if (p.expirationDate)  sySet.add(getSchoolYear(p.expirationDate));
    });
    const schoolYears = [...sySet].filter(Boolean).sort();

    let filtered = allPartners;

    if (schoolYear && schoolYear !== 'All') {
      // Parse school year bounds: "2024-2025" → Jun 2024 – May 2025
      const parts = schoolYear.split('-');
      const startYear = parseInt(parts[0], 10);
      const endYear   = parseInt(parts[1], 10);
      if (!isNaN(startYear) && !isNaN(endYear)) {
        const syStart = new Date(startYear, 5, 1);  // June 1 of start year
        const syEnd   = new Date(endYear,   4, 31); // May 31 of end year
        filtered = allPartners.filter(p => {
          const moStart = p.dateSigned      ? new Date(p.dateSigned)      : null;
          const moEnd   = p.expirationDate  ? new Date(p.expirationDate)  : null;
          // Overlap: MOU must have started on or before SY end AND expired on or after SY start
          // Partners with no expiration date are treated as still active
          const startOk = moStart ? moStart <= syEnd : true;
          const endOk   = moEnd   ? moEnd   >= syStart : true;
          return startOk && endOk;
        });
      }
    }

    const result = filtered.map(p => ({
      _id:             p._id,
      institutionName: p.institutionName,
      country:         p.country,
      region:          p.region,
      mouStatus:       getEffectiveStatus(p),
      dateSigned:      p.dateSigned,
      expirationDate:  p.expirationDate,
    }));

    res.json({ partners: result, schoolYears });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
