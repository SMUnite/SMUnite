# Design Review: Partner Engagement and Activeness Ranking System

**Design file:** `02-design.md`  
**Requirements file:** `01-requirements.md`  
**Reviewer:** Design Review Agent (fresh, no prior context)  
**Verdict:** CHANGES_REQUESTED

---

## Findings

### Finding 1 — HIGH · Wrong assumption: `RenewalHistory` has no `schoolYear` field

**Location:** Calculation Engine section, Criterion 4 (Partnership Continuity) query description; also Assumption E in requirements.

**Problem:** The design directs the engine to `project schoolYear` from `RenewalHistory` documents for the distinct-school-year count. The actual `RenewalHistory` model (`backend/models/RenewalHistory.js`) has no `schoolYear` field. The field exists on `Partner`, `Applicant`, `ParticipationHistory`, and `ChedActivity`, but not on `RenewalHistory`.

As written, every `RenewalHistory` document will contribute `undefined` to the `Set`, which the engine then drops. The result is that `RenewalHistory` contributes zero school years to Criterion 4 regardless of how many activity records a partner has. Partners who have entries in `RenewalHistory` but not in `Applicant` or `ParticipationHistory` will receive a lower continuity rating than their actual history warrants, silently and without error.

**Concrete fix:** Derive the school year from `dateConducted` (the date field that RenewalHistory entries use for Event/Activity records). Add a helper that converts a date to a school year string matching the format used in `Applicant.schoolYear` and `ParticipationHistory.schoolYear` (e.g., `"2023–2024"`). Apply it in `gatherCriteriaData` when processing RenewalHistory records for Criterion 4:

```js
// In gatherCriteriaData, Criterion 4 — RenewalHistory query
const rhDocs = await RenewalHistory.find({
  partner: partnerId,
  $or: [
    { dateConducted: { $gte: periodStart, $lte: periodEnd } },
    { dateSigned:    { $gte: periodStart, $lte: periodEnd } },
    { createdAt:     { $gte: periodStart, $lte: periodEnd } },
  ],
}).lean().select('dateConducted dateSigned createdAt schoolYear');

// schoolYear is absent on RenewalHistory; derive from dateConducted or dateSigned
function toSchoolYear(date) {
  if (!date) return null;
  const d = new Date(date);
  const yr = d.getFullYear();
  const mo = d.getMonth() + 1; // 1-indexed
  // Philippine school year: June–May
  return mo >= 6 ? `${yr}–${yr + 1}` : `${yr - 1}–${yr}`;
}

rhDocs.forEach(doc => {
  const sy = toSchoolYear(doc.dateConducted || doc.dateSigned || doc.createdAt);
  if (sy) schoolYearSet.add(sy);
});
```

Also update Assumption E in the design to note this derivation and confirm that the derived format must match the format in the other three collections.

---

### Finding 2 — HIGH · Recent Engagement threshold algorithm is described with inverted logic

**Location:** Calculation Engine section, "Threshold interpretation" paragraph.

**Problem:** The design states for Criterion 5 (Recent Engagement): *"the engine computes `daysSinceLast` and assigns the rating of the smallest key (days boundary) that the value falls under."*

"Falls under" reads as `daysSinceLast < key`, meaning for `daysSinceLast = 100` with sorted keys `[0, 91, 181, 366, 731]`, the smallest key where `100 < key` is `181`, yielding rating `3`. But the requirements specify 91–180 days → rating 4. The correct algorithm is "largest key ≤ daysSinceLast": for 100 days, the largest key `≤ 100` is `91` → rating `4`. This matches the seeded threshold data `{ "0": 5, "91": 4, "181": 3, "366": 2, "731": 1, "noActivity": "NA" }`.

The seeded data is correct; the prose description of the lookup algorithm is wrong. Any implementer following the description literally will produce inverted ratings for Criterion 5.

**Concrete fix:** Replace the prose description with:

> For Recent Engagement (Criterion 5), the threshold keys represent the **minimum** elapsed-day value that earns that rating. The engine sorts the numeric keys ascending, then assigns the rating of the **largest key whose value is ≤ `daysSinceLast`**. For example, with keys `[0, 91, 181, 366, 731]` and `daysSinceLast = 100`: largest key ≤ 100 is `91` → rating `4`. If `daysSinceLast ≥ 731`, rating is `1`. If no activity exists, check for the `"noActivity"` key → `isNA = true`.

Provide a matching code snippet:

```js
function recentEngagementRating(daysSinceLast, thresholds) {
  if (daysSinceLast === null) return { isNA: true, rating: null }; // "noActivity"
  const numericKeys = Object.keys(thresholds)
    .filter(k => k !== 'noActivity' && !isNaN(Number(k)))
    .map(Number)
    .sort((a, b) => a - b);
  let rating = thresholds[String(numericKeys[0])]; // fallback to lowest key
  for (const k of numericKeys) {
    if (daysSinceLast >= k) rating = thresholds[String(k)];
    else break;
  }
  return { isNA: false, rating };
}
```

---

### Finding 3 — HIGH · Frontend axios instance has a 10-second timeout; `POST /api/ranking/calculate` requires up to 30 seconds

**Location:** Frontend page section ("Recalculate button"), NFR-1.

**Problem:** The existing `frontend/src/api/axios.js` creates the shared axios instance with `timeout: 10000` (10 s). NFR-1 permits the bulk calculate endpoint to run up to 30 seconds for ≤200 partners. The design calls the calculate endpoint using `api.post('/ranking/calculate')` without any timeout override. For partner counts where the backend legitimately takes 15–30 s, the frontend will throw an `ECONNABORTED` error (timeout) before the response arrives, leaving the user seeing an error even though the calculation succeeded server-side. The rankings list would then show stale data until the user manually refreshes.

**Concrete fix:** Override the timeout for this specific call:

```js
// In Ranking.jsx — Recalculate button handler
const res = await api.post('/ranking/calculate', {}, { timeout: 60000 }); // 60 s
```

Using 60 s gives a comfortable margin above the 30 s NFR-1 limit. Update the design to document this per-call timeout override in the "Recalculate button" paragraph.

---

### Finding 4 — MEDIUM · `modal-box` CSS class does not exist; the correct class is `modal`

**Location:** Detail panel section: *"Opens as an overlay modal using the same pattern as Partners.jsx detail modal (`.modal-overlay` → `.modal-box`)"*; also the matching description in the Config panel section.

**Problem:** `index.css` defines `.modal-overlay` and `.modal` (not `.modal-box`). `Partners.jsx` uses `<div className="modal modal-wide modal-partner-details">` — there is no `.modal-box` class anywhere in the codebase. An implementer using `.modal-box` will get an unstyled container.

**Concrete fix:** Replace every reference to `.modal-box` in the design with `.modal`. The detail panel markup should follow Partners.jsx's pattern:

```jsx
<div className="modal-overlay" onClick={closeDetail}>
  <div className="modal" onClick={e => e.stopPropagation()}>
    <div className="modal-header">...</div>
    ...
  </div>
</div>
```

---

### Finding 5 — MEDIUM · `filter-row` class is defined in `Partners.css`, not globally available to `Ranking.jsx`

**Location:** `Ranking.css` section: *"All other layout classes (`.card`, `.filter-row`, `.table-wrapper`, `.modal-overlay`, `.modal-box`, `.form-group`, `.btn-primary`, etc.) are reused from `index.css` and `Partners.css` (which are globally available because `Partners.jsx` imports `Partners.css`)"*

**Problem:** With Vite and plain (non-module) CSS imports, an imported CSS file is injected into the global stylesheet, but only after the importing component has been parsed by the bundler. At the time `Ranking.jsx` renders, `Partners.jsx` may or may not have been imported into the bundle depending on code-splitting. More critically, `.filter-row` is defined in `Partners.css`, not in `index.css`. The design's claim that this is "globally available" is unreliable. A build in which only the `/ranking` route is loaded (e.g., cold navigation) will omit `Partners.css`, and `.filter-row` will have no styles.

**Concrete fix:** Add `.filter-row` and all other classes that `Ranking.jsx` needs but that only exist in `Partners.css` to `Ranking.css`. The specific classes to include are: `.filter-row`, `.filter-row select`, and `.filter-search`. `.card`, `.table-wrapper`, `.form-group`, `.btn-primary`, `.btn-outline`, `.modal-overlay`, `.modal`, `.modal-header` are all in `index.css` and are genuinely safe to reuse without redeclaring.

---

### Finding 6 — MEDIUM · Route registration order is unspecified; `GET /api/ranking/stats` and `GET /api/ranking/config` will be shadowed by `GET /api/ranking/:partnerId` if registered after it

**Location:** API Route section, all five `GET` route descriptions.

**Problem:** Express matches routes in registration order. If `router.get('/:partnerId', ...)` is registered before `router.get('/stats', ...)` or `router.get('/config', ...)`, then requests to `GET /api/ranking/stats` and `GET /api/ranking/config` will be caught by the `:partnerId` handler with `req.params.partnerId = "stats"` or `"config"`. The design describes routes in a logical order in its documentation but does not explicitly instruct the implementer that static routes must be registered first.

**Concrete fix:** Add an explicit implementation note to the API Route section:

> **Route registration order in `ranking.js`:** Register all static-path routes before parameterized routes. The required order is:
> 1. `GET /config`
> 2. `PUT /config`
> 3. `GET /` (the ranked list)
> 4. `GET /stats`
> 5. `POST /calculate`
> 6. `GET /:partnerId`
> 7. `PUT /:partnerId`
> 8. `GET /:partnerId/history`

---

### Finding 7 — MEDIUM · `validateConfig` code snippet omits `evaluationPeriodYears` validation

**Location:** API Route section, "Weight and tier validation (shared helper)" code block; Input Validation table row for `evaluationPeriodYears`.

**Problem:** The Input Validation table specifies that `evaluationPeriodYears` must be a positive integer ≥ 1 and that violation returns HTTP 422. The `validateConfig` function shown in the design only validates criterion weights and classification tier ranges — it does not validate `evaluationPeriodYears`. An implementer copying the snippet verbatim will omit this check.

**Concrete fix:** Add to the `validateConfig` function:

```js
if (body.evaluationPeriodYears !== undefined) {
  const y = body.evaluationPeriodYears;
  if (!Number.isInteger(y) || y < 1) {
    errors.push(`evaluationPeriodYears must be a positive integer ≥ 1 (got ${y})`);
  }
}
```

---

### Finding 8 — NIT · `ActivityLog` creation entries omit `performedBy`, `performedByName`, and `description` fields

**Location:** FR-9 integration specs ("Logs one ActivityLog entry per execution"); API Route descriptions for `POST /api/ranking/calculate`, `PUT /api/ranking/config`, and `PUT /api/ranking/:partnerId`.

**Problem:** The design specifies `action`, `category`, and (for FR-9.3) `relatedTo` for each log entry, but does not mention `performedBy`, `performedByName`, or `description`. All three existing routes that create `ActivityLog` entries (`partners.js`, `events.js`, etc.) include all five fields. Omitting them produces log entries with no attribution — `performedBy` is null and `performedByName` is undefined — which will show as blank in the Activity Logs page.

**Concrete fix:** Add to all three log-creation descriptions:

```js
await ActivityLog.create({
  action: 'Rankings Calculated',  // or 'Ranking Config Updated' / 'Partner Evaluation Updated'
  description: `Calculated rankings for ${successCount} partner(s)`,
  performedBy:     req.user._id,
  performedByName: req.user.name,
  relatedTo: /* partner institutionName for FR-9.3, omit for FR-9.1/9.2 */,
  category: 'Other',
});
```

---

## Verified Assumptions

| Assumption | What was verified |
|---|---|
| `Event` model has no `activityType` field (Assumption A) | Confirmed. `Event.js` schema has no `activityType` path. The model has `eventName`, `status`, `collaborators`, `endDate`, and `notes` only. Criterion 3 correctly falls back to `ChedActivity` only. |
| `Event.status` enum includes `'Completed'` and `'Cancelled'` | Confirmed. Enum is `['Upcoming', 'Ongoing', 'Completed', 'Cancelled']`. |
| `Applicant.status` enum includes `'Accepted'` | Confirmed. Enum is `['New', 'Under Review', 'Accepted', 'Rejected']`. |
| `ParticipationHistory.status` enum includes `'Accepted'` | Confirmed. Enum is `['New', 'Under Review', 'Accepted', 'Rejected']`. |
| `Applicant` has `partnerInstitution`, `activityEndDate`, `activityStatus`, `schoolYear` | All four fields confirmed present. |
| `ParticipationHistory` has `partnerInstitution` (not `partner`) | Confirmed. The field is named `partnerInstitution`. |
| `ParticipationHistory` has `activityStartDate`, `activityEndDate`, `activityStatus`, `schoolYear` | All four confirmed. |
| `ChedActivity.relatedPartners[].partner` exists | Confirmed. The embedded schema has `partner`, `partnerName`, and `role`. |
| `ChedActivity.status` enum includes `'Approved'` and `'Submitted'` | Confirmed. Enum is `['Pending', 'Submitted', 'Approved', 'Rejected', 'For Revision']`. |
| `ChedActivity` has `dateSubmitted` and `dateApproved` | Both confirmed. |
| `ChedActivity` has `schoolYear` | Confirmed. |
| `RenewalHistory` has `partner`, `entryType`, `dateConducted`, `dateSigned` | All confirmed. |
| Middleware exports `protect`, `adminOnly`, `staffOrAdmin` | Confirmed in `backend/middleware/auth.js`. |
| `useDebounce` hook exists at `frontend/src/hooks/useDebounce.js` | Confirmed. |
| `useAuth` context provides `user.role` | Confirmed via `AuthContext.jsx`. |
| Shared `api` axios instance exists at `frontend/src/api/axios.js` | Confirmed. |
| `LeaderboardOutlinedIcon` exists in the installed MUI icons v5.15.11 | Confirmed via `node_modules`. |
| `SettingsOutlinedIcon` exists in the installed MUI icons | Confirmed. |
| `ActivityLog.category` enum includes `'Other'` (Assumption F) | Confirmed. `ActivityLog.js` enum includes `'Other'` as one of the values. |
| `index.css` defines `.card`, `.table-wrapper`, `.modal-overlay`, `.modal`, `.form-group`, `.btn-primary`, `.btn-outline` | All confirmed present in `index.css`. |
| `Sidebar.jsx` uses a `navItems` array with `visibleNavItems` filter | Confirmed. The filter currently hides `activitylogs` from non-admin and `reports` from viewers; a Rankings entry with no visibility restriction passes through correctly. |
| `App.jsx` uses a Layout route pattern where nested routes are added as children | Confirmed. All page routes are children of the layout `<Route>`. |
| `server.js` mounts routes with `app.use('/api/routename', require('./routes/routename'))` | Confirmed. The ranking route can be added in the same pattern. |
| `seed.js` exports a single `seedAdmin` async function | Confirmed. The design correctly requires calling a new `seedRankingConfig` after it. |

---

## Unverified / Wrong Assumptions

| Assumption | Status | Detail |
|---|---|---|
| `RenewalHistory` has a `schoolYear` field (used for Criterion 4) | **WRONG** | `RenewalHistory.js` has no `schoolYear` path. The field exists on `Applicant`, `ParticipationHistory`, and `ChedActivity` but not `RenewalHistory`. The engine must derive school year from `dateConducted` or `dateSigned`. See Finding 1. |
| Recent Engagement threshold lookup: "smallest key that the value falls under" | **WRONG** | The correct algorithm is largest key ≤ daysSinceLast (ascending scan, keep updating). The design's prose describes an ascending scan for the first key greater than daysSinceLast, which produces inverted ratings. The seeded data is correct; the description is not. See Finding 2. |
| `POST /api/ranking/calculate` completes within the 10-second axios timeout | **WRONG** | NFR-1 allows up to 30 s for ≤200 partners. The shared axios instance uses `timeout: 10000`. No per-call override is specified. See Finding 3. |
| `.modal-box` class is available from `index.css` | **WRONG** | `index.css` defines `.modal`, not `.modal-box`. Neither `Partners.css` nor any other CSS file defines `.modal-box`. See Finding 4. |
| `.filter-row` is globally available because `Partners.jsx` imports `Partners.css` | **WRONG** | `.filter-row` is defined in `Partners.css`, not `index.css`. With Vite, CSS from one page component is not guaranteed to be available when a different page renders in isolation. See Finding 5. |
