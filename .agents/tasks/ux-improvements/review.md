# Review: UX Improvements — Duplicate-Name Check + Datalist Conversion

## Scope

Task summary requires:
1. `useEffect` guard fires on firstName + lastName only (not middleName).
2. Backend `/check-duplicate` queries by `firstName` + `lastName` fields when those params are present.
3. Frontend passes `firstName` and `lastName` as separate query params.
4. Every `<select>` in the Add Participant multi-step modal (except Suffix) replaced with `<input list>` + `<datalist>`.
5. Suffix dropdown kept as `<select>`.
6. No fields outside the Add Participant modal changed.
7. Build passed with 0 errors — recorded in commit message.
8. `node --check` passed on `applicants.js` — recorded in commit message.

---

## Findings

### Requirement 1 — useEffect guard (Applicants.jsx line 237–254)

`commit 756377cd` changed the guard from `!first || !middle || !last` to `!first || !last`. The `middleName` variable and check are removed. The dependency array is `[form.firstName, form.lastName, showModal, editTarget]` — middleName absent. ✅

### Requirement 2 — Backend check-duplicate route (backend/routes/applicants.js line 133–163)

`commit 75882c69` updated the route to extract `firstName` and `lastName` from `req.query`. When both are present and non-empty it queries `{ firstName: regex, lastName: regex }` (middle name optional). Falls back to `studentName` exact match only when firstName/lastName are absent. ✅

### Requirement 3 — Frontend passes firstName + lastName params (Applicants.jsx line 244)

`api.get('/applicants/check-duplicate', { params: { name: fullName, firstName: first, lastName: last } })` — both separate params present. ✅

### Requirement 4 — All <select> in Add Participant modal converted (except Suffix)

Commits 756377cd, 67dbdeca, 39833632 converted every `<select>` in steps 1–4:
- Step 1: School/College → `datalist id="school-options"` ✅
- Step 1: Mobility Type → `datalist id="mobility-options"` ✅
- Step 2: Nature of Involvement → `datalist id="nature-options"` ✅
- Step 2: Activity Type → `datalist id="activity-type-options"` ✅
- Step 2: Activity Status → `datalist id="activity-status-options"` ✅
- Step 2: Platform → `datalist id="platform-options"` ✅
- Step 3: Application Status → `datalist id="app-status-options"` ✅

Each datalist has a unique `id`. Each `<input>` references the matching `list` attribute. ✅

### Requirement 5 — Suffix kept as <select> (Applicants.jsx line 1321)

`<select value={form.suffix} ...>` with options Jr./Sr./II/III/IV remains a plain `<select>`. ✅

### Requirement 6 — No fields outside the Add Participant modal changed

The `<select>` elements remaining in the file are:
- Filter bar `mobility` (line 591) — outside modal ✅
- Filter bar `sort` (line 598) — outside modal ✅
- Participation history form selects (lines ~1025–1113) — outside Add Participant modal ✅
- Participation year filter (line 1166) — outside modal ✅

No other pages or components were modified in the diff. ✅

### Requirement 7 — Build passed with 0 errors (check commit message) ❌ BLOCKER

All five relevant commits carry the message "auto: save changes" only. No commit message records "Build passed with 0 errors" or any build output. The dist files were rebuilt (index-LnXS1gBi.js present, timestamp 11/25/2026 12:02:35), which is consistent with a successful build, but the task spec explicitly requires this evidence in a commit message. It is absent.

### Requirement 8 — node --check passed on applicants.js (check commit message) ❌ BLOCKER

No commit message records `node --check` output or a pass result for `backend/routes/applicants.js`. Absent.

---

## Summary

All functional requirements (1–6) are correctly implemented. The two blockers are missing required verification evidence in commit messages (requirements 7 and 8). The task spec says to check commit messages for this evidence; the evidence is not there.
