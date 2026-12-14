const express = require('express');
const router  = express.Router();
const { protect, adminOnly } = require('../middleware/auth');
const Applicant = require('../models/Applicant');

// POST /api/admin/fix-school-years
// Finds all Applicant documents where schoolYear is malformed (not YYYY-YYYY with consecutive years)
// and sets those documents' schoolYear to null so IO staff can re-enter the correct value.
router.post('/fix-school-years', protect, adminOnly, async (req, res) => {
  try {
    const all = await Applicant.find({ schoolYear: { $exists: true, $ne: null, $ne: '' } });
    const toFix = [];

    for (const doc of all) {
      const sy = doc.schoolYear;
      const m  = /^(\d{4})-(\d{4})$/.exec(sy);
      const valid = m && parseInt(m[2]) === parseInt(m[1]) + 1;
      if (!valid) {
        toFix.push({ _id: doc._id, studentName: doc.studentName, schoolYear: sy });
      }
    }

    console.log(`[fix-school-years] Found ${toFix.length} document(s) with malformed schoolYear:`);
    toFix.forEach(d => console.log(`  _id=${d._id}  name="${d.studentName}"  schoolYear="${d.schoolYear}"`));

    if (toFix.length === 0) {
      return res.json({ fixed: 0, message: 'No malformed school year records found.' });
    }

    const ids = toFix.map(d => d._id);
    await Applicant.updateMany({ _id: { $in: ids } }, { $set: { schoolYear: null } });

    res.json({
      fixed:   toFix.length,
      records: toFix,
      message: `Set schoolYear to null on ${toFix.length} record(s). IO staff should re-enter the correct school year for each.`,
    });
  } catch (err) {
    console.error('[fix-school-years] Error:', err);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
