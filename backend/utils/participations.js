const Applicant = require('../models/Applicant');
const ParticipationHistory = require('../models/ParticipationHistory');

// Normalize school-year strings to a canonical ASCII-hyphen form so the
// same academic year never splits into two buckets (user-entered values
// use "2024-2025" while some derived/legacy values use an en dash).
const normalizeSchoolYear = (sy) => {
  if (!sy || typeof sy !== 'string') return '';
  return sy.replace(/[\u2013\u2014]/g, '-').trim();
};

// Derive Philippine school year (June–May) from a date
// e.g. Aug 2024 → "2024-2025", Feb 2024 → "2023-2024"
const getSchoolYear = (date) => {
  if (!date) return null;
  const d     = new Date(date);
  const month = d.getMonth() + 1; // 1–12
  const year  = d.getFullYear();
  const start = month >= 6 ? year : year - 1;
  return `${start}-${start + 1}`;
};

/**
 * Every participation in the system, merged from both sources:
 *  - one entry per ParticipationHistory record (the source of truth for
 *    participations, including those added via "Record under existing profile")
 *  - one synthetic entry per Applicant that has no ParticipationHistory
 *    records (rows that pre-date the profile/history split), so no
 *    participation is ever dropped from report counts.
 *
 * Each entry carries `applicantId` for joining the parent profile.
 * Returns `{ participations, applicantsById }` where `applicantsById` maps
 * the parent Applicant _id (string) to its lean document.
 */
async function getMergedParticipations() {
  const [histories, applicants] = await Promise.all([
    ParticipationHistory.find().lean(),
    Applicant.find().lean(),
  ]);

  const applicantsById = new Map(applicants.map(a => [String(a._id), a]));
  const withHistory = new Set(histories.map(h => String(h.applicant)));

  // Skip orphaned history records (parent profile deleted) so deleted
  // applicants' participations never appear in stats or exports.
  const participations = histories
    .filter(h => applicantsById.has(String(h.applicant)))
    .map(h => ({
      ...h,
      applicantId: String(h.applicant),
      schoolYear: normalizeSchoolYear(h.schoolYear) || getSchoolYear(h.activityStartDate || h.activityEndDate) || '',
    }));

  applicants.forEach(a => {
    if (withHistory.has(String(a._id))) return;
    participations.push({ ...a, applicantId: String(a._id), schoolYear: normalizeSchoolYear(a.schoolYear) });
  });

  return { participations, applicantsById };
}

module.exports = { getMergedParticipations, getSchoolYear, normalizeSchoolYear };
