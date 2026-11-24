require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const Applicant = require('../models/Applicant');
const ParticipationHistory = require('../models/ParticipationHistory');

async function migrate() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected.');

  const applicants = await Applicant.find({});
  let created = 0;
  let skipped = 0;

  for (const a of applicants) {
    const existing = await ParticipationHistory.findOne({ applicant: a._id });
    if (existing) { skipped++; continue; }

    try {
      await ParticipationHistory.create({
        applicant:              a._id,
        schoolYear:             a.schoolYear             || '',
        programType:            a.programType            || '',
        activityName:           a.activityName           || a.programType || '',
        mobilityType:           a.mobilityType           || 'Outbound Filipino Students',
        activityType:           a.activityType           || undefined,
        activityStatus:         a.activityStatus         || 'Planned',
        activityStartDate:      a.activityStartDate      || undefined,
        activityEndDate:        a.activityEndDate        || undefined,
        dateOfActivity:         a.dateOfActivity         || '',
        platform:               a.platform               || '',
        natureOfInvolvement:    a.natureOfInvolvement    || '',
        partnerInstitution:     a.partnerInstitution     || undefined,
        partnerInstitutionName: a.partnerInstitutionName || '',
        sendingInstitution:     a.sendingInstitution     || '',
        narrativeReport:        a.narrativeReport        || false,
        evaluation:             a.evaluation             || false,
        socialMediaChecklist:   a.socialMediaChecklist   || false,
        socialMediaLink:        a.socialMediaLink        || '',
        chedIASRegistration:    a.chedIASRegistration    || false,
        chedR02Submission:      a.chedR02Submission      || false,
        chedEndorsement:        a.chedEndorsement        || false,
        globalMobilityAwardQualifier: a.globalMobilityAwardQualifier || false,
        awardReceived:          a.awardReceived          || '',
        iznAwardReceived:       a.iznAwardReceived        || '',
        status:                 a.status                 || 'New',
        notes:                  'Migrated from existing Applicant record.',
      });
      created++;
    } catch (err) {
      console.error(`Failed to migrate applicant ${a._id} (${a.studentName || 'unknown'}): ${err.message}`);
    }
  }

  console.log(`Done. Created: ${created}, Skipped (already had record): ${skipped}`);
  await mongoose.disconnect();
}

migrate().catch(err => { console.error(err); process.exit(1); });
