# Three-Fixes Review

## Source evidence

The changes are spread across several "auto: save changes" commits on `main`. The COMMIT_EDITMSG file describes the intent accurately. Commits reviewed:

| Commit | File | Change |
|---|---|---|
| `5e586476` | `backend/routes/applicants.js` | Startup `updateMany` cleanup |
| `7d9ae26d` | `backend/routes/applicants.js` | POST partnerInstitution strip |
| `dda8d6c3` | `backend/routes/applicants.js` | PUT partnerInstitution strip |
| `aae5579b` | `backend/routes/applicants.js` | CastError fallback on GET |
| `4909cdfb` | `frontend/src/pages/Applicants.jsx` | EMPTY_FORM defaults to `''` |
| `4a4a7aac` | `frontend/src/pages/Applicants.jsx` | EMPTY_PARTICIPATION_FORM defaults to `''` |
| `48fdc964` | `frontend/src/pages/Applicants.jsx` | Inline form mobilityType `— Select —` + `\|\| ''` |
| `e9444184` | `frontend/src/pages/Applicants.jsx` | Inline form activityStatus `— Select —` + `\|\| ''` |
| `683759e8` | `frontend/src/pages/Applicants.jsx` | Modal Step 1 mobilityType `input+datalist` → `select` with blank first option |
| `af99fb9f` | `frontend/src/pages/Applicants.jsx` | Modal Step 2 activityStatus `input+datalist` → `select` with blank first option |
| `dbbd57f6` | `frontend/src/pages/Applicants.jsx` | Clamping lines removed from `_doSave` |
| `da59a09c` | `frontend/src/pages/Applicants.jsx` | Clamping lines removed from `handleSaveParticipation` |
| `955fb8db` | `frontend/src/pages/Applicants.css` | Light background CSS for `.modal .form-group` |

---

## Fix 1 — 500 on GET /api/applicants/:id/participations

**Startup cleanup** (`backend/routes/applicants.js` line 11–13): `ParticipationHistory.updateMany({ partnerInstitution: '' }, { $unset: { partnerInstitution: 1 } })` runs at module load. ✓

**POST strip** (line ~320–324): copies body, deletes `partnerInstitution` when falsy or not a valid ObjectId. ✓

**PUT strip** (line ~352–357): uses `hasOwnProperty` guard so absent fields are not touched; deletes when falsy or invalid ObjectId. ✓

**CastError fallback** (line ~312–317): catches `err.name === 'CastError'` and returns unpopulated records instead of 500. ✓

---

## Fix 2 — Blank placeholder, no forced default

**EMPTY_FORM** (`Applicants.jsx` line 86, 89): `mobilityType: ''`, `activityStatus: ''`. ✓

**EMPTY_PARTICIPATION_FORM** (line 105–106): `mobilityType: ''`, `activityStatus: ''`. ✓

**Modal Step 1 — Mobility Type select** (line 1402–1410): `<select value={form.mobilityType}>` with `<option value="">— Select —</option>` as first option. ✓

**Modal Step 2 — Activity Status select** (line 1489–1495): `<select value={form.activityStatus || ''}>` with `<option value="">— Select —</option>` as first option. ✓

**Inline Participation History — Mobility Type select** (line 1037–1045): `value={participationForm.mobilityType || ''}`, blank first option. ✓

**Inline Participation History — Activity Status select** (line 1063–1068): `value={participationForm.activityStatus || ''}`, blank first option. ✓

**Clamping removed from `_doSave`** (line ~437–440): lines `payload.mobilityType = 'Outbound Filipino Students'` and `payload.activityStatus = 'Planned'` are absent. `activityType` and `status` clamping are untouched. ✓

**Clamping removed from `handleSaveParticipation`** (line ~335–340): same lines absent; `activityType` and `status` clamping intact. ✓

---

## Fix 3 — Light background on dropdowns and inputs

**Applicants.css** (line 331–341): `.modal .form-group input, .modal .form-group select { background: #f9fafb; color: #111827 }` with `:focus` variant using `#fff`. The Add/Edit modal wrapper is `<div className="modal">` (line 1276), and form fields use `<div className="form-group">`, so the selector matches. ✓

**PartnerHistory.css** (`.ph-log-group input, .ph-log-group select, .ph-log-group textarea { background: #fff; color: #111827 }`): Present. The rule predates this fix batch but satisfies the requirement. No change was needed and none was made. ✓ The file is imported in `Applicants.jsx` (line 21), so it covers the inline participation form.

---

## Constraints check

- Activity Type defaults (`activityType: ''`) and Application Status defaults (`status: 'New'`) are unchanged in both EMPTY_FORM and EMPTY_PARTICIPATION_FORM. ✓
- Activity Type clamping (`delete payload.activityType`) and status clamping (`payload.status = 'New'`) remain in both save handlers. ✓
- No unrelated modules were modified. ✓

---

## Build / test evidence

Commit message records: `node --check 0 errors; npm run build 0 errors (1604 modules transformed)`. No contradicting evidence found.

---

## Findings

None. All requirements of the brief are implemented correctly.
