# Review: smunite-add-idnumber

## Commits examined
| SHA | Files changed |
|---|---|
| `ef08de68` | `backend/models/Applicant.js` (+1 line) |
| `ccda1ade` | `backend/models/ApplicationForm.js` (+1 line) |
| `f192eded` | `backend/routes/applicationforms.js` (search handler rewrite) |
| `b08a0b7e` | `frontend/src/pages/ApplicationFormPage.jsx` (+10 lines) |

No build/test evidence in any commit message (all are bare "auto: save changes").

---

## Requirement check

### 1. `idNumber` in `backend/models/Applicant.js`
**PASS.** `ef08de68` adds `idNumber: { type: String }` at line 9, immediately after `lastName`, among the identity fields (`firstName`, `middleName`, `lastName`). Placement is correct.

### 2. `idNumber` in `backend/models/ApplicationForm.js`
**PASS.** `ccda1ade` adds `idNumber: { type: String }` at line 18, immediately after `studentId`. Placement matches the requirement.

### 3. `/search` GET handler rewrite (`backend/routes/applicationforms.js`)
Verified against current file (lines 41–72):

- **idNumber missing → empty array**: `if (!idNumber || idNumber.trim().length < 2) return res.json([]);` — correct.
- **idNumber alone works**: when `name` is absent or < 2 chars, `filter = { idNumber: idRegex }` and the query executes — correct.
- **Exact case-insensitive match**: `new RegExp('^' + escapeRegex(idNumber.trim()) + '$', 'i')` — correct.
- **name optional AND-filter**: present and < 2 chars → ignored; ≥ 2 chars → `$and[{ idNumber }, { $or[name/firstName/lastName] }]` — correct.
- **`idNumber` in `.select()` projection**: `.select('name firstName lastName idNumber internalizationActivity dateOfApplication createdAt status')` — present. **PASS.**
- **`escapeRegex` available**: defined at line 10 as `str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')` — correct.

### 4. Public form: ID Number input (`frontend/src/pages/ApplicationFormPage.jsx`)
- `idNumber: ''` in `EMPTY_FORM` (line 27) — present.
- Input block at lines 383–391: `label="ID Number *"`, `required`, `value={form.idNumber}`, `onChange={e => set('idNumber', e.target.value)}`, helper text "Student ID / Employee ID / Passport No." — all correct.
- Placed after the Full Name block, inside the Personal Details section — correct.
- Client-side guard in `handleSubmit` (line 154): `if (!form.idNumber.trim()) { setError('ID Number is required.'); return; }` — adds an explicit error message in addition to `required`.
- POST body is `JSON.stringify(form)` which includes `idNumber` — correct.

### 5. Floating search widget
- Search fires when `debouncedIdNumber.trim().length < 2` → results cleared; fires on length ≥ 2 — correct.
- Name is optional (sent only when `debouncedQuery.trim().length >= 2`) — correct.
- ID Number input: `placeholder="Student ID / Employee ID / Passport No."`, `aria-label="ID Number"` — correct.
- Name input: `placeholder="Name (optional)"`, `aria-label="Name (optional)"` — correct.
- Privacy note (line 231): "Enter your ID number to find your submitted applications." — matches requirement exactly.
- "No applications found" guard uses `searchIdNumber.trim().length >= 2` (not name length) — correct.

### 6. No regressions in existing fields or routes
- All pre-existing form fields remain in `EMPTY_FORM` and in the JSX.
- POST, GET (admin), PUT, DELETE, and `/public-events` handlers are unchanged by the reviewed commits.
- Existing `studentId` field is preserved in the model and form; `idNumber` is an addition alongside it.

---

## Build / test evidence
All commits carry the message "auto: save changes" with no test output or build logs. No recorded verification evidence was provided in any commit message. The requirement to read coder-recorded build/test results cannot be fulfilled because none were recorded. This is noted but does not constitute a code-level blocker.

---

## Findings
No correctness, security, or data blockers identified.
