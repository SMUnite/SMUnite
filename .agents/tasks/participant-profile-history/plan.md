# Implementation Plan — Participant Profile and Participation History

All changes go into the worktree at:
`c:/Users/Liatris/Documents/SMUnite/.worktrees/participant-profile-history/`

Use `git -C c:/Users/Liatris/Documents/SMUnite/.worktrees/participant-profile-history` for all git operations.

---

## Dependency order

Items 1–3 are pure backend and have no frontend dependency.
Item 4 depends on items 1–3 (uses the new routes and model).
Item 5 depends on item 1 (reads the model).
Items 4 and 5 are independent of each other and can be done in any order once 1–3 are done.

---

- [ ] 1. Create `ParticipationHistory` model

  Create the file. The schema mirrors the participation-specific fields from `Applicant.js` plus a required `applicant` ref. Field list (all optional unless noted):

  ```
  applicant        ObjectId ref:'Applicant'  required, indexed
  schoolYear       String
  programType      String          (maps to Applicant.programType / activityName)
  activityName     String          (alias / display name)
  mobilityType     String  enum: same four values as Applicant.mobilityType
  activityType     String  enum: same eight values as Applicant.activityType
  activityStatus   String  enum: ['Planned','Ongoing','Completed']  default:'Planned'
  activityStartDate Date
  activityEndDate   Date
  dateOfActivity   String
  platform         String
  natureOfInvolvement String
  partnerInstitution  ObjectId ref:'Partner'
  partnerInstitutionName String
  sendingInstitution   String
  narrativeReport      Boolean  default:false
  evaluation           Boolean  default:false
  socialMediaChecklist Boolean  default:false
  socialMediaLink      String
  chedIASRegistration  Boolean  default:false
  chedR02Submission    Boolean  default:false
  chedEndorsement      Boolean  default:false
  globalMobilityAwardQualifier Boolean  default:false
  awardReceived        String
  iznAwardReceived     String
  status   String  enum:['New','Under Review','Accepted','Rejected']  default:'New'
  notes    String
  recordedBy     ObjectId ref:'User'
  recordedByName String
  ```

  Include `{ timestamps: true }`.  
  Export as `mongoose.model('ParticipationHistory', participationHistorySchema)`.

  Files: `backend/models/ParticipationHistory.js` *(create)*

  Verify: `node -e "require('./backend/models/ParticipationHistory')"` run from the worktree root exits with code 0 and no errors.

---

- [ ] 2. Add participation sub-routes to `backend/routes/applicants.js`

  Add `const ParticipationHistory = require('../models/ParticipationHistory');` at the top with the other requires.

  **Insert all four new route handlers before `module.exports = router;`**. Place them after the existing `/:id/documents` route so the specific static path `/check-duplicate` is registered before `/:id` to avoid Express matching `check-duplicate` as an `:id`.

  ### 2a — GET `/api/applicants/check-duplicate`

  Register this route **before** `GET /:id` (it already lives before /:id if placed before the /:id block).

  ```js
  router.get('/check-duplicate', protect, async (req, res) => {
    try {
      const { name } = req.query;
      if (!name || !name.trim()) return res.json([]);
      const regex = new RegExp(`^${escapeRegex(name.trim())}$`, 'i');
      const applicants = await Applicant.find({ studentName: regex })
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
  ```

  **Important**: this route must be inserted in `applicants.js` **before** the existing `GET /:id` route. In the current file, `GET /stats` already sits before `GET /:id`. Insert `GET /check-duplicate` immediately after `GET /stats` and before `GET /:id`.

  ### 2b — GET `/api/applicants/:id/participations`

  ```js
  router.get('/:id/participations', protect, async (req, res) => {
    try {
      const participations = await ParticipationHistory.find({ applicant: req.params.id })
        .sort({ createdAt: -1 });
      res.json(participations);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });
  ```

  ### 2c — POST `/api/applicants/:id/participations`

  ```js
  router.post('/:id/participations', protect, async (req, res) => {
    try {
      const applicant = await Applicant.findById(req.params.id);
      if (!applicant) return res.status(404).json({ message: 'Applicant not found' });
      const record = await ParticipationHistory.create({
        ...req.body,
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
  ```

  ### 2d — PUT `/api/applicants/:id/participations/:histId`

  ```js
  router.put('/:id/participations/:histId', protect, async (req, res) => {
    try {
      const record = await ParticipationHistory.findOneAndUpdate(
        { _id: req.params.histId, applicant: req.params.id },
        req.body,
        { new: true }
      );
      if (!record) return res.status(404).json({ message: 'Participation record not found' });
      res.json(record);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });
  ```

  ### 2e — DELETE `/api/applicants/:id/participations/:histId`

  ```js
  router.delete('/:id/participations/:histId', protect, async (req, res) => {
    try {
      const record = await ParticipationHistory.findOneAndDelete({
        _id: req.params.histId,
        applicant: req.params.id,
      });
      if (!record) return res.status(404).json({ message: 'Participation record not found' });
      res.json({ message: 'Participation record deleted' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });
  ```

  Files: `backend/routes/applicants.js` *(modify)*

  Verify: `node -e "require('./backend/routes/applicants')"` from the worktree root exits 0. No syntax errors.

---

- [ ] 3. Update `POST /api/applicants` — remove duplicate-block, auto-create first `ParticipationHistory`

  ### 3a — Remove the duplicate-block

  In the existing `POST /api/applicants` handler, delete the entire block:

  ```js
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
  ```

  ### 3b — Auto-create a `ParticipationHistory` record when a new Applicant is created

  After `const applicant = await Applicant.create(req.body);` and before the `ActivityLog.create(...)` call, insert:

  ```js
  // Auto-log the initial participation record (mirrors Partner → RenewalHistory pattern)
  await ParticipationHistory.create({
    applicant:              applicant._id,
    schoolYear:             applicant.schoolYear             || '',
    programType:            applicant.programType            || '',
    activityName:           applicant.programType            || '',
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
    iznAwardReceived:       applicant.iznAwardReceived       || '',
    status:                 applicant.status                 || 'New',
    notes:                  'Initial participation record created.',
    recordedBy:             req.user._id,
    recordedByName:         req.user.name,
  });
  ```

  Files: `backend/routes/applicants.js` *(modify)*

  Verify: `node -e "require('./backend/routes/applicants')"` from the worktree root exits 0.

---

- [ ] 4. Create migration script `backend/scripts/migrateParticipationHistory.js`

  Create the `backend/scripts/` directory and this file. The script connects to MongoDB using `process.env.MONGO_URI` from `dotenv`, then for every existing `Applicant` document that has no `ParticipationHistory` record yet, creates one from the participation fields on the Applicant. It never modifies or deletes any Applicant document.

  ```js
  require('dotenv').config({ path: require('path').join(__dirname, '../../backend/.env') });
  // If .env is at root: require('dotenv').config();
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

      await ParticipationHistory.create({
        applicant:              a._id,
        schoolYear:             a.schoolYear             || '',
        programType:            a.programType            || '',
        activityName:           a.programType            || '',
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
    }

    console.log(`Done. Created: ${created}, Skipped (already had record): ${skipped}`);
    await mongoose.disconnect();
  }

  migrate().catch(err => { console.error(err); process.exit(1); });
  ```

  The dotenv path: the `.env` file lives at `backend/.env`. Use `require('dotenv').config({ path: require('path').join(__dirname, '../.env') })` since the script sits at `backend/scripts/`.

  Files: `backend/scripts/migrateParticipationHistory.js` *(create)*

  Verify: `node -e "require('./backend/scripts/migrateParticipationHistory')"` from the worktree root exits 0 (dry require — no DB connection is attempted by require alone).

---

- [ ] 5. Update `frontend/src/pages/Applicants.jsx` — duplicate-check dialog, Participation History tab, and import PartnerHistory.css

  This is the largest change. Work through the sub-sections in order; each one is independently verifiable by the browser.

  ### 5a — Import PartnerHistory.css

  Add `import './PartnerHistory.css';` at the top of `Applicants.jsx` immediately after the existing `import './Applicants.css';` line.

  ### 5b — Add state variables for participation history

  Add these new `useState` declarations in the `Applicants()` function body, after the existing detail modal state block (after `const [detailLoading, setDetailLoading] = useState(false);`):

  ```js
  // Participation History state (mirrors renewal history pattern)
  const [participations,       setParticipations]       = useState([]);
  const [participationLoading, setParticipationLoading] = useState(false);
  const [showParticipationForm, setShowParticipationForm] = useState(false);
  const [editingParticipation,  setEditingParticipation]  = useState(null); // null = add, record = edit
  const [participationForm,     setParticipationForm]     = useState({});
  const [participationSaving,   setParticipationSaving]   = useState(false);
  const [participationFormError, setParticipationFormError] = useState('');
  const [participationYearFilter, setParticipationYearFilter] = useState('All');

  // Duplicate-check dialog state
  const [dupCheckLoading, setDupCheckLoading] = useState(false);
  const [dupMatches,      setDupMatches]      = useState(null); // null = not checked, [] = no matches
  const [showDupDialog,   setShowDupDialog]   = useState(false);
  ```

  Also add a `useAuth` import and destructure `user` at the top of the component (needed for role-gated edit/delete buttons on participation records):

  ```js
  import { useAuth } from '../context/AuthContext';
  // ...inside Applicants():
  const { user: authUser } = useAuth();
  ```

  Add the import at the top of the file with the other imports. Add the destructure at the top of the `Applicants()` function body, before the existing useState declarations.

  ### 5c — EMPTY_PARTICIPATION_FORM constant

  Add this constant near the top of the file (alongside `EMPTY_FORM`):

  ```js
  const EMPTY_PARTICIPATION_FORM = {
    schoolYear: '', programType: '', activityName: '',
    mobilityType: 'Outbound Filipino Students',
    activityType: '', activityStatus: 'Planned',
    activityStartDate: '', activityEndDate: '',
    dateOfActivity: '', platform: '', natureOfInvolvement: '',
    partnerInstitution: '', partnerInstitutionName: '',
    sendingInstitution: '',
    narrativeReport: false, evaluation: false,
    socialMediaChecklist: false, socialMediaLink: '',
    chedIASRegistration: false, chedR02Submission: false, chedEndorsement: false,
    globalMobilityAwardQualifier: false,
    awardReceived: '', iznAwardReceived: '', status: 'New', notes: '',
  };
  ```

  ### 5d — Fetch participations when opening the detail modal

  In the existing `openDetails` function, extend the `Promise.all` to also fetch participations:

  ```js
  const openDetails = async (a) => {
    setDetailApplicant(a);
    setShowDetails(true);
    setDetailTab('info');
    setDetailEvents([]);
    setDetailChed([]);
    setDetailDocs([]);
    setParticipations([]);
    setShowParticipationForm(false);
    setParticipationForm(EMPTY_PARTICIPATION_FORM);
    setParticipationFormError('');
    setParticipationYearFilter('All');
    setDetailLoading(true);
    try {
      const [evRes, chedRes, docRes, partRes] = await Promise.all([
        api.get(`/applicants/${a._id}/events`),
        api.get(`/applicants/${a._id}/chedactivities`),
        api.get(`/applicants/${a._id}/documents`),
        api.get(`/applicants/${a._id}/participations`),
      ]);
      setDetailEvents(evRes.data);
      setDetailChed(chedRes.data);
      setDetailDocs(docRes.data);
      setParticipations(partRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setDetailLoading(false);
    }
  };
  ```

  ### 5e — Participation history helper functions

  Add these functions inside the `Applicants()` function body, after `openDetails`:

  ```js
  const handleOpenParticipationForm = (record = null) => {
    if (record) {
      setEditingParticipation(record);
      setParticipationForm({
        ...EMPTY_PARTICIPATION_FORM,
        ...record,
        activityStartDate: record.activityStartDate ? record.activityStartDate.slice(0, 10) : '',
        activityEndDate:   record.activityEndDate   ? record.activityEndDate.slice(0, 10)   : '',
        partnerInstitution: record.partnerInstitution?._id || record.partnerInstitution || '',
      });
    } else {
      setEditingParticipation(null);
      setParticipationForm({ ...EMPTY_PARTICIPATION_FORM });
    }
    setParticipationFormError('');
    setShowParticipationForm(true);
  };

  const handleSaveParticipation = async () => {
    if (!participationForm.programType && !participationForm.activityName) {
      setParticipationFormError('Activity / Program name is required.');
      return;
    }
    setParticipationSaving(true);
    try {
      const payload = {
        ...participationForm,
        activityName: participationForm.activityName || participationForm.programType,
      };
      if (!payload.partnerInstitution) delete payload.partnerInstitution;
      if (!payload.activityType)       delete payload.activityType;
      if (!payload.platform)           delete payload.platform;
      if (!payload.natureOfInvolvement) delete payload.natureOfInvolvement;

      let saved;
      if (editingParticipation) {
        const res = await api.put(
          `/applicants/${detailApplicant._id}/participations/${editingParticipation._id}`,
          payload
        );
        saved = res.data;
        setParticipations(prev =>
          prev.map(p => (p._id === saved._id ? saved : p))
        );
      } else {
        const res = await api.post(
          `/applicants/${detailApplicant._id}/participations`,
          payload
        );
        saved = res.data;
        setParticipations(prev => [saved, ...prev]);
      }
      setShowParticipationForm(false);
      setParticipationForm(EMPTY_PARTICIPATION_FORM);
      setEditingParticipation(null);
      setParticipationFormError('');
    } catch (err) {
      setParticipationFormError(err.response?.data?.message || 'Failed to save.');
    } finally {
      setParticipationSaving(false);
    }
  };

  const handleDeleteParticipation = async (histId) => {
    setConfirmDlg({
      message: 'Are you sure you want to delete this participation record?',
      onConfirm: async () => {
        setConfirmDlg(null);
        try {
          await api.delete(
            `/applicants/${detailApplicant._id}/participations/${histId}`
          );
          setParticipations(prev => prev.filter(p => p._id !== histId));
        } catch (err) { console.error(err); }
      },
    });
  };
  ```

  ### 5f — Add "History" tab to the detail modal tab bar

  In the JSX tab bar inside the detail modal, the current tabs array is:
  ```js
  [
    { key: 'info',   label: 'Info',            count: null },
    { key: 'events', label: 'Events',          count: detailEvents.length },
    { key: 'ched',   label: 'CHED Activities', count: detailChed.length },
    { key: 'docs',   label: 'Documents',       count: detailDocs.length },
  ]
  ```

  Add `{ key: 'history', label: 'Participation History', count: participations.length }` as the last entry in this array.

  ### 5g — Add "Participation History" tab content panel

  After the closing `{detailTab === 'docs' && (...)}` block and before `</div>{/* end modal-scrollable-body */}`, insert the history tab panel:

  ```jsx
  {/* Participation History tab */}
  {detailTab === 'history' && (
    <section className="detail-section" style={{ paddingTop: 0 }}>
      {/* Add / Edit form */}
      {!showParticipationForm ? (
        <button
          className="btn btn-primary"
          style={{ marginBottom: 20, display: 'inline-flex', alignItems: 'center', gap: 6 }}
          onClick={() => handleOpenParticipationForm()}
        >
          <AddOutlinedIcon sx={{ fontSize: 15 }} /> Add Participation Record
        </button>
      ) : (
        <div className="ph-log-form">
          <div className="ph-log-form-title">
            {editingParticipation ? 'Edit Participation Record' : 'Log a Participation Record'}
          </div>
          {participationFormError && (
            <p style={{ color: '#dc2626', fontSize: 12, marginBottom: 10 }}>{participationFormError}</p>
          )}
          <div className="ph-log-grid">
            <div className="ph-log-group ph-log-full">
              <label>Activity / Program Name *</label>
              <input
                placeholder="e.g. SEA Teacher Project Batch 10"
                value={participationForm.programType || ''}
                onChange={e => setParticipationForm({ ...participationForm, programType: e.target.value, activityName: e.target.value })}
              />
            </div>
            <div className="ph-log-group">
              <label>School Year</label>
              <input
                placeholder="e.g. 2024-2025"
                value={participationForm.schoolYear || ''}
                onChange={e => setParticipationForm({ ...participationForm, schoolYear: e.target.value })}
              />
            </div>
            <div className="ph-log-group">
              <label>Mobility Type</label>
              <select
                value={participationForm.mobilityType || 'Outbound Filipino Students'}
                onChange={e => setParticipationForm({ ...participationForm, mobilityType: e.target.value })}
              >
                <option>Outbound Filipino Students</option>
                <option>Inbound Foreign Students</option>
                <option>IZN Involvement of Faculty</option>
                <option>Foreign Visitors</option>
              </select>
            </div>
            <div className="ph-log-group">
              <label>Activity Type</label>
              <select
                value={participationForm.activityType || ''}
                onChange={e => setParticipationForm({ ...participationForm, activityType: e.target.value })}
              >
                <option value="">— Select —</option>
                <option>Student Exchange</option><option>Faculty Exchange</option>
                <option>Research</option><option>Internship / Practicum</option>
                <option>Dual Degree</option><option>Joint Program</option>
                <option>Conference / Event</option><option>Other</option>
              </select>
            </div>
            <div className="ph-log-group">
              <label>Activity Status</label>
              <select
                value={participationForm.activityStatus || 'Planned'}
                onChange={e => setParticipationForm({ ...participationForm, activityStatus: e.target.value })}
              >
                <option>Planned</option><option>Ongoing</option><option>Completed</option>
              </select>
            </div>
            <div className="ph-log-group">
              <label>Platform</label>
              <select
                value={participationForm.platform || ''}
                onChange={e => setParticipationForm({ ...participationForm, platform: e.target.value })}
              >
                <option value="">— Select —</option>
                <option>Physical</option><option>Online Course</option><option>Online</option>
              </select>
            </div>
            <div className="ph-log-group">
              <label>Start Date</label>
              <input
                type="date"
                value={participationForm.activityStartDate || ''}
                onChange={e => setParticipationForm({ ...participationForm, activityStartDate: e.target.value })}
              />
            </div>
            <div className="ph-log-group">
              <label>End Date</label>
              <input
                type="date"
                value={participationForm.activityEndDate || ''}
                onChange={e => setParticipationForm({ ...participationForm, activityEndDate: e.target.value })}
              />
            </div>
            <div className="ph-log-group">
              <label>Partner Institution Name</label>
              <input
                placeholder="e.g. Chiang Mai University"
                value={participationForm.partnerInstitutionName || ''}
                onChange={e => setParticipationForm({ ...participationForm, partnerInstitutionName: e.target.value })}
              />
            </div>
            <div className="ph-log-group">
              <label>Nature of Involvement</label>
              <select
                value={participationForm.natureOfInvolvement || ''}
                onChange={e => setParticipationForm({ ...participationForm, natureOfInvolvement: e.target.value })}
              >
                <option value="">— Select —</option>
                <option>Student Participant</option>
                <option>Student Exchange</option>
                <option>Participant</option>
              </select>
            </div>
            <div className="ph-log-group">
              <label>Award Received</label>
              <input
                placeholder="e.g. Gold Prize"
                value={participationForm.awardReceived || ''}
                onChange={e => setParticipationForm({ ...participationForm, awardReceived: e.target.value })}
              />
            </div>
            <div className="ph-log-group">
              <label>Application Status</label>
              <select
                value={participationForm.status || 'New'}
                onChange={e => setParticipationForm({ ...participationForm, status: e.target.value })}
              >
                <option>New</option><option>Under Review</option>
                <option>Accepted</option><option>Rejected</option>
              </select>
            </div>
            <div className="ph-log-group ph-log-full">
              <label>Notes</label>
              <textarea
                rows={2}
                value={participationForm.notes || ''}
                onChange={e => setParticipationForm({ ...participationForm, notes: e.target.value })}
              />
            </div>
          </div>
          <div className="ph-log-actions" style={{ gap: 8 }}>
            <button
              className="btn btn-outline"
              onClick={() => { setShowParticipationForm(false); setParticipationFormError(''); setEditingParticipation(null); }}
            >
              Cancel
            </button>
            <button className="btn btn-primary" disabled={participationSaving} onClick={handleSaveParticipation}>
              {participationSaving ? 'Saving…' : editingParticipation ? 'Update Record' : 'Save Record'}
            </button>
          </div>
        </div>
      )}

      {/* Year filter + timeline header */}
      {(() => {
        const entryDate = (r) => r.activityStartDate || r.dateOfActivity || r.createdAt;
        const years = [...new Set(
          participations.map(r => { const d = entryDate(r); return d ? new Date(d).getFullYear() : null; }).filter(Boolean)
        )].sort((a, b) => b - a);
        const filtered = participationYearFilter === 'All'
          ? participations
          : participations.filter(r => {
              const d = entryDate(r);
              return d && new Date(d).getFullYear() === parseInt(participationYearFilter);
            });
        const fmt = (d) => d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
        const canEdit = authUser?.role === 'admin' || authUser?.role === 'staff';

        return (
          <>
            <div className="ph-timeline-header">
              <div className="ph-timeline-label">
                Participation History ({participationLoading ? '…' : filtered.length}{participationYearFilter !== 'All' ? ` in ${participationYearFilter}` : ' total'})
              </div>
              {years.length > 0 && (
                <select className="ph-year-filter" value={participationYearFilter} onChange={e => setParticipationYearFilter(e.target.value)}>
                  <option value="All">All Years</option>
                  {years.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              )}
            </div>

            {participationLoading ? (
              <div className="ph-timeline-empty">Loading history…</div>
            ) : participations.length === 0 ? (
              <div className="ph-timeline-empty">No participation records yet. Click "Add Participation Record" to log one.</div>
            ) : filtered.length === 0 ? (
              <div className="ph-timeline-empty">No records for {participationYearFilter}.</div>
            ) : (
              <div className="ph-timeline">
                {filtered.map((r, idx) => (
                  <div className="ph-tl-item" key={r._id}>
                    <div className={`ph-tl-dot${r.activityStatus === 'Completed' ? '' : r.activityStatus === 'Ongoing' ? ' event' : ' pending'}`} />
                    <div className="ph-tl-card">
                      <div className="ph-tl-card-top">
                        <span className="ph-tl-title">
                          {r.programType || r.activityName || `Record #${filtered.length - idx}`}
                        </span>
                        {r.activityStatus && (
                          <span style={{
                            background: r.activityStatus === 'Ongoing' ? '#dcfce7' : r.activityStatus === 'Completed' ? '#f3f4f6' : '#d1d5e8',
                            color: r.activityStatus === 'Ongoing' ? '#16a34a' : r.activityStatus === 'Completed' ? '#6b7280' : '#292974',
                            fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10,
                          }}>{r.activityStatus}</span>
                        )}
                      </div>
                      <div className="ph-tl-meta">
                        {r.schoolYear && <span><strong>School Year:</strong> {r.schoolYear}</span>}
                        <span><strong>Start:</strong> {r.activityStartDate ? r.activityStartDate.slice(0, 10) : (r.dateOfActivity || '—')}</span>
                        {r.activityEndDate && <span><strong>End:</strong> {r.activityEndDate.slice(0, 10)}</span>}
                        {r.partnerInstitutionName && <span><strong>Partner:</strong> {r.partnerInstitutionName}</span>}
                        {r.mobilityType && <span><strong>Type:</strong> {r.mobilityType}</span>}
                      </div>
                      {r.awardReceived && (
                        <div className="ph-tl-tags">
                          <span className="ph-tl-tag">🏆 {r.awardReceived}</span>
                        </div>
                      )}
                      {r.notes && r.notes !== 'Initial participation record created.' && (
                        <div className="ph-tl-notes">{r.notes}</div>
                      )}
                      <div className="ph-tl-footer">
                        <span>Logged {fmt(r.createdAt)}{r.recordedByName ? ` by ${r.recordedByName}` : ''}</span>
                        {canEdit && (
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              className="ph-tl-delete"
                              title="Edit"
                              style={{ color: '#292974' }}
                              onClick={() => handleOpenParticipationForm(r)}
                            >
                              ✎
                            </button>
                            <button
                              className="ph-tl-delete"
                              title="Delete"
                              onClick={() => handleDeleteParticipation(r._id)}
                            >
                              <DeleteForeverOutlinedIcon sx={{ fontSize: 14 }} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        );
      })()}
    </section>
  )}
  ```

  Add `import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';` with the other MUI imports at the top (it is already imported in `Partners.jsx` and the icon package is already installed).

  ### 5h — Duplicate-check in `handleSave` (Add path only)

  Replace the existing `handleSave` function entirely with the version below. The only substantive change is: on the Add path (not `editTarget`), call the duplicate-check endpoint before `POST /api/applicants`. If matches are found, store them and show the duplicate dialog instead of creating. If the user denies the match, proceed normally. The edit path is unchanged.

  ```js
  const handleSave = async () => {
    // On Add path: check for duplicate before creating
    if (!editTarget) {
      const fullName = buildFullName(form);
      if (fullName.trim()) {
        setDupCheckLoading(true);
        try {
          const res = await api.get('/applicants/check-duplicate', { params: { name: fullName } });
          if (res.data.length > 0) {
            setDupMatches(res.data);
            setShowDupDialog(true);
            setDupCheckLoading(false);
            return; // pause — user must choose in the dialog
          }
        } catch (_) {
          // If the check fails, proceed normally so it doesn't block saves
        }
        setDupCheckLoading(false);
      }
    }
    await _doSave();
  };

  // Extracted save logic (called directly when user denies the dup dialog)
  const _doSave = async () => {
    setSaving(true);
    setSaveError('');
    try {
      const payload = {
        ...form,
        studentName: buildFullName(form),
        firstName:   (form.firstName  || '').trim(),
        middleName:  (form.middleName || '').trim(),
        lastName:    (form.lastName   || '').trim(),
      };
      if (!payload.partnerInstitution)   delete payload.partnerInstitution;
      if (!payload.activityType)         delete payload.activityType;
      if (!payload.platform)             delete payload.platform;
      if (!payload.natureOfInvolvement)  delete payload.natureOfInvolvement;
      if (editTarget) {
        await api.put(`/applicants/${editTarget._id}`, payload);
      } else {
        await api.post('/applicants', payload);
      }
      setShowModal(false);
      setStep(1);
      fetchAll();
    } catch (err) {
      setSaveError(err.response?.data?.message || 'Failed to save. Please check required fields.');
    } finally {
      setSaving(false);
    }
  };
  ```

  ### 5i — Duplicate dialog JSX

  Add the duplicate dialog to the JSX return, immediately after the existing `<ConfirmDialog>` element and before the stat cards:

  ```jsx
  {/* Duplicate participant dialog */}
  {showDupDialog && dupMatches && (
    <div className="ph-modal-overlay" onClick={() => setShowDupDialog(false)}>
      <div className="ph-modal" style={{ maxWidth: 640 }} onClick={e => e.stopPropagation()}>
        <div className="ph-modal-header">
          <div>
            <h3>Existing Participant Found</h3>
            <p>A participant with a matching name has already been recorded.</p>
          </div>
          <button className="ph-modal-close" onClick={() => setShowDupDialog(false)}>
            <CloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>
        <div className="ph-modal-body">
          {dupMatches.map(match => (
            <div key={match._id} style={{ marginBottom: 20, border: '1px solid #e5e7eb', borderRadius: 8, padding: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>{formalName(match)}</div>
              <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 10 }}>
                {match.mobilityType}{match.school ? ` — ${match.school}` : ''}
                {match.courseAndYear ? ` — ${match.courseAndYear}` : ''}
              </div>
              {/* Existing participation records */}
              {(match.participations || []).length > 0 ? (
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#9ca3af', marginBottom: 6 }}>
                    Participation History ({match.participations.length})
                  </div>
                  {match.participations.map(p => (
                    <div key={p._id} className="ph-tl-card" style={{ marginBottom: 8 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{p.programType || p.activityName || '—'}</div>
                      <div style={{ fontSize: 12, color: '#6b7280' }}>
                        {p.schoolYear && <span style={{ marginRight: 10 }}>{p.schoolYear}</span>}
                        {p.activityStatus && <span>{p.activityStatus}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ fontSize: 12, color: '#9ca3af', marginBottom: 10 }}>No participation records yet.</p>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={async () => {
                    // User confirms: add participation to this existing profile
                    setShowDupDialog(false);
                    setShowModal(false);
                    // Open the existing participant's detail modal on the history tab
                    await openDetails(match);
                    setDetailTab('history');
                    handleOpenParticipationForm();
                  }}
                >
                  Yes, add participation to this profile
                </button>
              </div>
            </div>
          ))}
          <p style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>
            If this is a different individual with the same name, click "Create new profile" below.
          </p>
        </div>
        <div className="ph-modal-footer" style={{ gap: 8 }}>
          <button className="btn btn-outline" onClick={() => setShowDupDialog(false)}>Cancel</button>
          <button
            className="btn btn-primary"
            onClick={() => { setShowDupDialog(false); _doSave(); }}
          >
            Create new profile
          </button>
        </div>
      </div>
    </div>
  )}
  ```

  Also update the submit button in the modal footer (Step 4 / last step) to show a loading state during the dup-check:
  - Change `{saving ? 'Saving—' : editTarget ? 'Update Participant' : 'Add Participant'}` to
    `{(saving || dupCheckLoading) ? 'Checking…' : editTarget ? 'Update Participant' : 'Add Participant'}`
  - Disable when `saving || dupCheckLoading`.

  Files: `frontend/src/pages/Applicants.jsx` *(modify)*

  Verify: Run the Vite dev server (`npm run dev` from `frontend/` in the worktree) and confirm the page loads without console errors. Open the "Add Participant" modal, fill out all 4 steps, and confirm the submit button triggers the dup-check. Open an existing participant's detail modal and confirm the "Participation History" tab is visible.

---

- [ ] 6. Commit all changes

  Stage all modified and new files and commit with a conventional-commit message:

  ```
  git -C c:/Users/Liatris/Documents/SMUnite/.worktrees/participant-profile-history add \
    backend/models/ParticipationHistory.js \
    backend/routes/applicants.js \
    backend/scripts/migrateParticipationHistory.js \
    frontend/src/pages/Applicants.jsx

  git -C c:/Users/Liatris/Documents/SMUnite/.worktrees/participant-profile-history \
    commit -m "feat: Participant Profile and Participation History

  - Add ParticipationHistory model (mirrors RenewalHistory pattern)
  - Add GET /check-duplicate, GET/POST/PUT/DELETE /:id/participations routes
  - Remove hard duplicate-block from POST /api/applicants
  - Auto-create initial ParticipationHistory on new Applicant creation
  - Add migration script for existing Applicant records
  - Add Participation History tab to participant detail modal
  - Add duplicate-check dialog on Add Participant submit"
  ```

  Verify: `git -C c:/Users/Liatris/Documents/SMUnite/.worktrees/participant-profile-history log --oneline -2` shows the new commit on top.

---

## Digest

### Files touched

| File | Change | Key blocks |
|------|--------|-----------|
| `backend/models/ParticipationHistory.js` | **Create** | Full schema; `applicant` ObjectId (required, indexed); all participation fields; `{ timestamps: true }` |
| `backend/routes/applicants.js` | **Modify** | Add `require('../models/ParticipationHistory')` at top; insert `GET /check-duplicate` after `GET /stats` and **before** `GET /:id`; insert `GET/POST/PUT/DELETE /:id/participations` after `GET /:id/documents`; remove 7-line duplicate-block from `POST /`; add `ParticipationHistory.create(...)` after `Applicant.create(...)` |
| `backend/scripts/migrateParticipationHistory.js` | **Create** | Standalone Node script; iterates all Applicants; skips if ParticipationHistory already exists; never modifies Applicants |
| `frontend/src/pages/Applicants.jsx` | **Modify** | Add `import './PartnerHistory.css'`; add `import { useAuth }`; add `import DeleteForeverOutlinedIcon`; add ~15 state vars; add `EMPTY_PARTICIPATION_FORM` const; replace `openDetails` to also fetch participations; add `handleOpenParticipationForm`, `handleSaveParticipation`, `handleDeleteParticipation`; add `'history'` tab to tabs array; add history tab JSX panel; replace `handleSave` with dup-check logic + extract `_doSave`; add dup dialog JSX |

### Tests / verification commands

No automated test suite exists in this repo (no `test` script in `package.json`, no `*.test.js` files found). Verification is by:

1. **Backend syntax check**: `node -e "require('./backend/models/ParticipationHistory')"` — exits 0.
2. **Route syntax check**: `node -e "require('./backend/routes/applicants')"` — exits 0.
3. **Script syntax check**: `node -e "require('./backend/scripts/migrateParticipationHistory')"` — exits 0.
4. **Frontend build**: `cd frontend && npm run build` — exits 0, no errors.
5. **Dev server smoke test**: `cd frontend && npm run dev` — open browser, confirm Applicants page loads, Add modal dup-check fires, detail modal History tab renders.

All commands run from the worktree root: `c:/Users/Liatris/Documents/SMUnite/.worktrees/participant-profile-history/`.
