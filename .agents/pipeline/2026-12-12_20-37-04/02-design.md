# Technical Design: Partner Engagement and Activeness Ranking System

**Project:** SMUnite — revamp branch  
**Based on:** `01-requirements.md`  
**Stack locked:** Node.js/Express, Mongoose (MongoDB), React 18 + Vite, MUI icons (already installed)

---

## Overview

The ranking system is implemented as a self-contained vertical slice: two new Mongoose models (`RankingConfig`, `PartnerEvaluation`), one new Express router (`backend/routes/ranking.js`), one new seeder function (`backend/seedRankingConfig.js`), one new frontend page (`frontend/src/pages/Ranking.jsx` + `Ranking.css`), and minimal additive edits to `server.js`, `App.jsx`, and `Sidebar.jsx`. Nothing in those three files is removed or reordered — existing lines are appended to only. No existing model, route, or page file is touched.

The backend calculation engine lives in a standalone module (`backend/utils/rankingEngine.js`) that the route delegates to. This separation keeps the route thin and makes the engine unit-testable in isolation. The seeder is a separate file from `seed.js`, called after `seedAdmin()` completes in `server.js`.

---

## Technology Choices

**No new npm packages.** All dependencies are already present: `mongoose`, `express`, `jsonwebtoken`, MUI icons. The frontend uses the existing `api` axios instance and `useAuth` context — no new state-management libraries.

**Dense ranking** (ties share the same rank number, next rank is not skipped) is computed in-memory in the GET /api/ranking handler after fetching all evaluated partners. It is not stored; it is derived on every list request so it stays consistent with the data.

**Synchronous calculation.** `POST /api/ranking/calculate` runs all partner queries serially in a `for...of` loop within a single async function. Using `Promise.all` across all partners simultaneously risks overwhelming MongoDB connection pooling on larger datasets; the serial approach is slower but safer and still meets the 30-second requirement for ≤200 partners.

---

## File Map

| File | Action |
|------|--------|
| `backend/models/RankingConfig.js` | **Create** |
| `backend/models/PartnerEvaluation.js` | **Create** |
| `backend/utils/rankingEngine.js` | **Create** |
| `backend/seedRankingConfig.js` | **Create** |
| `backend/routes/ranking.js` | **Create** |
| `backend/server.js` | **Modify** — add `require('./seedRankingConfig')` call after `seedAdmin()`, and add `app.use('/api/ranking', require('./routes/ranking'))` |
| `frontend/src/pages/Ranking.jsx` | **Create** |
| `frontend/src/pages/Ranking.css` | **Create** |
| `frontend/src/App.jsx` | **Modify** — add `import Ranking` and the `/ranking` route |
| `frontend/src/components/Sidebar.jsx` | **Modify** — add one entry to `navItems` array after the Partners entry |

---

## Backend Models

### `RankingConfig.js`

```js
const rankingConfigSchema = new mongoose.Schema({
  criteria: [{
    name:               String,
    description:        String,
    weight:             Number,          // 0.0–1.0
    ratingDescriptions: {               // { "1": "Poor", ... "5": "Excellent" }
      type: mongoose.Schema.Types.Mixed,
      default: { "1":"Poor","2":"Fair","3":"Good","4":"Very Good","5":"Excellent" }
    },
    ratingThresholds: {                  // { "0":"NA","1":1,"2":2,"4":3,"7":4,"10":5 }
      type: mongoose.Schema.Types.Mixed
    },
  }],
  classificationTiers: [{
    label:    String,
    minScore: Number,
    maxScore: Number,
  }],
  evaluationPeriodYears: { type: Number, default: 3 },
  updatedBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedAt:  Date,
}, { timestamps: true });
```

There is no singleton enforcement at the schema level. The seeder inserts only when `countDocuments() === 0`. The `PUT /api/ranking/config` route uses `findOneAndUpdate({}, payload, { upsert: true, new: true })` to ensure exactly one document is ever written.

### `PartnerEvaluation.js`

```js
const supportingRecordSchema = new mongoose.Schema({
  recordType:  String,                                        // 'Event','RenewalHistory','Applicant','ParticipationHistory','ChedActivity'
  recordId:    mongoose.Schema.Types.ObjectId,
  description: String,
}, { _id: false });

const criteriaRatingSchema = new mongoose.Schema({
  criteriaName:        String,
  systemSuggestedRating: { type: Number, default: null },     // what the engine computed
  rating:              { type: Number, default: null },       // final stored value (may differ if overridden)
  isNA:                { type: Boolean, default: false },
  weightUsed:          Number,
  effectiveWeight:     Number,                                // after redistribution
  weightedScore:       { type: Number, default: null },
  supportingRecords:   [supportingRecordSchema],
  manualNote:          String,                                // per-criterion override justification
}, { _id: false });

const partnerEvaluationSchema = new mongoose.Schema({
  partner:         { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', required: true, index: true },
  evaluationPeriod: {
    startDate: Date,
    endDate:   Date,
  },
  criteriaRatings:          [criteriaRatingSchema],
  totalScore:               { type: Number, default: null },
  classification:           { type: String, default: 'Not Yet Evaluated' },
  lastCollaborationDate:    { type: Date,   default: null },
  completedActivityCount:   { type: Number, default: 0 },
  evaluatedBy:              { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  evaluatedAt:              { type: Date,   default: Date.now },
  adjustmentReason:         String,
  rankingConfigSnapshot:    mongoose.Schema.Types.Mixed,
  isManualOverride:         { type: Boolean, default: false },
}, { timestamps: true });

// Compound index: get the latest evaluation for a partner quickly
partnerEvaluationSchema.index({ partner: 1, evaluatedAt: -1 });
```

The `systemSuggestedRating` field is stored alongside `rating` so the detail panel can always show both values, even after a manual override.

---

## Seeder: `seedRankingConfig.js`

```js
const mongoose = require('mongoose');
const RankingConfig = require('./models/RankingConfig');

const DEFAULT_CONFIG = {
  criteria: [
    {
      name: 'Collaboration Activities',
      description: 'Completed collaborative activities ...',
      weight: 0.30,
      ratingDescriptions: { "1":"Poor","2":"Fair","3":"Good","4":"Very Good","5":"Excellent" },
      ratingThresholds: { "0":"NA","1":1,"2":2,"4":3,"7":4,"10":5 },
    },
    {
      name: 'Student and Faculty Mobility',
      description: 'Student/faculty exchanges and mobility programs ...',
      weight: 0.25,
      ratingDescriptions: { "1":"Poor","2":"Fair","3":"Good","4":"Very Good","5":"Excellent" },
      ratingThresholds: { "0":"NA","1":1,"2":2,"4":3,"7":4,"10":5 },
    },
    {
      name: 'Joint Academic and Research Engagement',
      description: 'Joint research, seminars, and academic projects ...',
      weight: 0.20,
      ratingDescriptions: { "1":"Poor","2":"Fair","3":"Good","4":"Very Good","5":"Excellent" },
      ratingThresholds: { "0":"NA","1":1,"2":2,"4":3,"7":4,"10":5 },
    },
    {
      name: 'Partnership Continuity',
      description: 'Consistency of collaboration across school years ...',
      weight: 0.15,
      ratingDescriptions: { "1":"Poor","2":"Fair","3":"Good","4":"Very Good","5":"Excellent" },
      ratingThresholds: { "0":"NA","1":1,"2":2,"3":3,"4":4,"5":5 },
    },
    {
      name: 'Recent Engagement',
      description: 'Days since the most recent completed collaboration ...',
      weight: 0.10,
      ratingDescriptions: { "1":"Poor","2":"Fair","3":"Good","4":"Very Good","5":"Excellent" },
      ratingThresholds: { "noActivity":"NA","731":1,"366":2,"181":3,"91":4,"0":5 },
    },
  ],
  classificationTiers: [
    { label: 'Highly Active',     minScore: 4.50, maxScore: 5.00 },
    { label: 'Active',            minScore: 3.50, maxScore: 4.49 },
    { label: 'Moderately Active', minScore: 2.50, maxScore: 3.49 },
    { label: 'Low Activity',      minScore: 1.50, maxScore: 2.49 },
    { label: 'Inactive',          minScore: 1.00, maxScore: 1.49 },
  ],
  evaluationPeriodYears: 3,
};

const seedRankingConfig = async () => {
  try {
    const count = await RankingConfig.countDocuments();
    if (count > 0) {
      console.log('RankingConfig already exists, skipping seed.');
      return;
    }
    await RankingConfig.create(DEFAULT_CONFIG);
    console.log('RankingConfig seeded with defaults.');
  } catch (err) {
    console.error('RankingConfig seed error:', err.message);
  }
};

module.exports = seedRankingConfig;
```

`server.js` calls it in the `.then()` block of `mongoose.connect()`, after `await seedAdmin()`:

```js
await seedAdmin();
const seedRankingConfig = require('./seedRankingConfig');
await seedRankingConfig();
```

---

## Calculation Engine: `rankingEngine.js`

This module exports two pure(ish) functions: `gatherCriteriaData(partnerId, periodStart, periodEnd)` and `computeScore(criteriaRatings, config)`. Both are async.

### Threshold interpretation

The `ratingThresholds` object uses numeric string keys as breakpoints. For count-based criteria (1–4), the engine sorts the keys numerically ascending and assigns the rating of the highest key that is `≤ count`. For Recent Engagement (criterion 5), the thresholds represent maximum-day values: the engine computes `daysSinceLast` and assigns the rating of the smallest key (days boundary) that the value falls under. If `count === 0` / no activity, the engine looks for a `"0"` key set to `"NA"` (criteria 1–4) or a `"noActivity"` key (criterion 5) and marks `isNA = true`.

The `gatherCriteriaData` function returns, for each criterion, a plain object: `{ count, suggestedRating, isNA, supportingRecords: [], lastActivityDate }`.

### Data queries per criterion

All queries scope to `periodStart ≤ date ≤ periodEnd`. Date fields checked per model:

**Criterion 1 — Collaboration Activities:**
- `Event`: `{ 'collaborators.partner': partnerId, status: 'Completed', endDate: { $gte: periodStart, $lte: periodEnd } }` — project `_id`, `eventName`, `endDate`.
- `RenewalHistory`: `{ partner: partnerId, entryType: 'Event/Activity', dateConducted: { $gte: periodStart, $lte: periodEnd } }` — project `_id`, `activityName`, `dateConducted`.

Deduplication: none required (the two collections are distinct).

**Criterion 2 — Student and Faculty Mobility:**
- `Applicant`: `{ partnerInstitution: partnerId, status: 'Accepted' }` where `activityEndDate || submittedDate` falls in period — use `$or` with two date conditions.
- `ParticipationHistory`: `{ partnerInstitution: partnerId, status: 'Accepted' }` where `activityEndDate || activityStartDate` falls in period.

The engine counts both independently and sums them. The limitation (potential overlap between Applicant and ParticipationHistory for the same person) is documented in the `supportingRecords` description field.

**Criterion 3 — Joint Academic and Research Engagement:**
- `ChedActivity`: `{ 'relatedPartners.partner': partnerId, status: { $in: ['Approved', 'Submitted'] } }` where `dateApproved || dateSubmitted` falls in period — use `$or`.
- Events are excluded (no `activityType` field on the Event model; documented in requirements Assumption A).

**Criterion 4 — Partnership Continuity:**
Collect distinct `schoolYear` values from three queries:
- `RenewalHistory`: `{ partner: partnerId }` where `dateConducted || dateSigned || createdAt` falls in period — project `schoolYear`.
- `ParticipationHistory`: `{ partnerInstitution: partnerId }` where `activityEndDate || activityStartDate` falls in period — project `schoolYear`.
- `Applicant`: `{ partnerInstitution: partnerId, status: 'Accepted' }` where relevant date falls in period — project `schoolYear`.

The engine merges all `schoolYear` strings into a `Set`, drops `null`/`undefined`/`""`, and counts the size. The count feeds into thresholds.

**Criterion 5 — Recent Engagement:**
The engine runs four queries (one per collection), each selecting only the most recent relevant date, using `.sort({ dateField: -1 }).limit(1).lean()`. The four queries are:
- `Event` (Completed, within period): sort by `endDate`.
- `RenewalHistory` (Event/Activity, within period): sort by `dateConducted`.
- `Applicant` (Accepted, within period): sort by `activityEndDate || submittedDate`.
- `ParticipationHistory` (Accepted, within period): sort by `activityEndDate || activityStartDate`.

The maximum of the four candidate dates is `lastCollaborationDate`. Days elapsed = `Math.floor((Date.now() - lastCollaborationDate) / 86400000)`. Applied to the threshold map.

### Score computation (`computeScore`)

```
Input:  criteriaRatings[] each with { rating, isNA, weightUsed }
        config (for 50%-NA guard)

1. Separate into rated (isNA=false, rating≠null) and NA groups.
2. If sum(weightUsed for NA) > 0.5 → return { totalScore: null, classification: 'Not Yet Evaluated' }
3. totalNonNAWeight = sum(weightUsed for rated)
4. For each rated criterion:
     effectiveWeight = weightUsed / totalNonNAWeight
     weightedScore   = rating × effectiveWeight
5. totalScore = sum(weightedScore) — capped at 5.00, floored at 1.00
6. totalScore = Math.round(totalScore * 100) / 100
7. classification = look up tier in configSnapshot where minScore ≤ totalScore ≤ maxScore
                    (if no tier matches, 'Not Yet Evaluated')
```

The engine returns `{ criteriaRatings: updatedArray, totalScore, classification, lastCollaborationDate, completedActivityCount }`.

### Edge cases

- **All criteria N/A:** sum of NA weights = 1.0 > 0.5 → `Not Yet Evaluated`.
- **Zero supporting records across all criteria:** engine marks all criteria `isNA = true` → `Not Yet Evaluated`.
- **Floating-point guard:** `Math.min(5.00, Math.max(1.00, rawScore))` applied before rounding. In practice a fully-rated partner with valid 1–5 ratings and weights summing to 1.0 cannot exceed 5.00, but the guard prevents surprising output from manual overrides.
- **Config tier gaps/overlaps:** detected during `PUT /api/ranking/config` (see validation section).

---

## API Route: `ranking.js`

The router follows the same structure as `partners.js`: `const router = express.Router()`, each handler is `async (req, res)` with a top-level `try/catch` returning `res.status(500).json({ message: err.message })` on unexpected errors. All handlers import `RankingConfig`, `PartnerEvaluation`, `Partner`, `ActivityLog`, and the middleware directly at the top.

### Weight and tier validation (shared helper)

```js
function validateConfig(body) {
  const errors = [];
  if (body.criteria) {
    const sum = body.criteria.reduce((s, c) => s + (c.weight || 0), 0);
    if (Math.abs(sum - 1.0) > 0.001) errors.push(`Criterion weights sum to ${sum.toFixed(4)}, must equal 1.000`);
  }
  if (body.classificationTiers && body.classificationTiers.length > 1) {
    const sorted = [...body.classificationTiers].sort((a, b) => a.minScore - b.minScore);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].minScore <= sorted[i-1].maxScore)
        errors.push(`Tier "${sorted[i].label}" overlaps with "${sorted[i-1].label}"`);
      if (sorted[i].minScore > sorted[i-1].maxScore + 0.001)
        errors.push(`Gap between tier "${sorted[i-1].label}" (max ${sorted[i-1].maxScore}) and "${sorted[i].label}" (min ${sorted[i].minScore})`);
    }
  }
  return errors;
}
```

### `GET /api/ranking/config` — `protect`

Calls `RankingConfig.findOne()`. If none exists, returns `{}` with HTTP 200 (the seed will not have run yet only in an edge case; the client handles empty gracefully). No failure modes beyond DB errors.

### `PUT /api/ranking/config` — `protect, adminOnly`

1. Run `validateConfig(req.body)` → if errors, return HTTP 422 `{ message: errors[0], errors }`.
2. `RankingConfig.findOneAndUpdate({}, { ...req.body, updatedBy: req.user._id, updatedAt: new Date() }, { upsert: true, new: true, runValidators: false })`.
3. Create `ActivityLog` entry.
4. Return updated document.

Failure: DB write error → HTTP 500 with `message`.

### `GET /api/ranking` — `protect`

1. Fetch all `Partner` documents (lean).
2. For each partner, find the latest `PartnerEvaluation` using `PartnerEvaluation.findOne({ partner: p._id }).sort({ evaluatedAt: -1 }).lean()`. To avoid N+1, use an aggregation: `PartnerEvaluation.aggregate([{ $sort: { evaluatedAt: -1 } }, { $group: { _id: '$partner', doc: { $first: '$$ROOT' } } }])` — this gets the latest eval per partner in one query. Build a Map keyed by `partnerId.toString()`.
3. Apply `search`, `classification`, `country` filters (in-memory after fetch, since partner collection is small).
4. Sort evaluated partners by score (desc by default), append Not-Yet-Evaluated at end.
5. Assign dense rank numbers: iterate sorted evaluated list, increment rank only when score changes.
6. Return array of `{ rank, partner: { _id, institutionName, country }, evaluation: { totalScore, classification, lastCollaborationDate, completedActivityCount, evaluationPeriod, evaluatedAt } }`.

Failure: DB error → HTTP 500.

### `GET /api/ranking/stats` — `protect`

Aggregate using the same latest-eval map approach. Count by classification label. Add a `"Not Yet Evaluated"` count for partners with no evaluation document. Return `{ [label]: count, ... }`.

### `POST /api/ranking/calculate` — `protect, staffOrAdmin`

1. Determine target partners: if `req.body.partnerId`, fetch that one Partner; otherwise fetch all Partners via `Partner.find().lean()`.
2. Fetch the current `RankingConfig` via `RankingConfig.findOne()`. If none exists, return HTTP 500 `{ message: 'RankingConfig not found. Run the server once to seed defaults.' }`.
3. Compute `periodEnd = new Date()`, `periodStart = new Date()` with `setFullYear(periodEnd.getFullYear() - config.evaluationPeriodYears)`.
4. For each partner (serial `for...of`):
   a. Call `gatherCriteriaData(partner._id, periodStart, periodEnd, config)` — returns per-criterion data including `supportingRecords`.
   b. Call `computeScore(criteriaData, config)`.
   c. `PartnerEvaluation.create({ partner: partner._id, evaluationPeriod: { startDate: periodStart, endDate: periodEnd }, criteriaRatings: computed, totalScore, classification, lastCollaborationDate, completedActivityCount, evaluatedBy: req.user._id, evaluatedAt: new Date(), rankingConfigSnapshot: config.toObject(), isManualOverride: false })`.
   d. On error for a single partner: push `{ partnerId, error: err.message }` to `errors[]` and continue.
5. Log `ActivityLog`.
6. Return `{ calculated: successCount, errors }`.

Failure modes: single-partner query error is non-fatal (logged in errors array); config-not-found is fatal (HTTP 500); unhandled DB error in create is non-fatal per partner.

### `GET /api/ranking/:partnerId` — `protect`

`PartnerEvaluation.findOne({ partner: req.params.partnerId }).sort({ evaluatedAt: -1 }).lean()`. If none, return `{ partner: req.params.partnerId, classification: 'Not Yet Evaluated', totalScore: null }` with HTTP 200 (not 404 — the partner exists, just has no evaluation). If `req.params.partnerId` is not a valid ObjectId, return HTTP 400.

### `PUT /api/ranking/:partnerId` — `protect, staffOrAdmin`

1. Validate: `req.body.adjustmentReason` must be a non-empty string → HTTP 422 if missing.
2. Find the latest `PartnerEvaluation` for the partner.
3. If none exists, return HTTP 404 `{ message: 'No evaluation found. Run calculate first.' }`.
4. Apply manual overrides: merge `req.body.criteriaRatings` into the stored `criteriaRatings` array by matching on `criteriaName`.
5. Recompute score with `computeScore()` using the stored `rankingConfigSnapshot`.
6. Update fields: `criteriaRatings`, `totalScore`, `classification`, `adjustmentReason`, `isManualOverride = true`, `evaluatedBy = req.user._id`, `evaluatedAt = new Date()`.
7. Save and return.
8. Log `ActivityLog`.

Failure: partner not found → HTTP 404; adjustment reason missing → HTTP 422; DB error → HTTP 500.

### `GET /api/ranking/:partnerId/history` — `protect`

`PartnerEvaluation.find({ partner: req.params.partnerId }).sort({ evaluatedAt: -1 }).lean()`. Returns full array. If empty, returns `[]`.

---

## `server.js` Modifications

Two additions only. After the `chedactivities` route line:

```js
app.use('/api/ranking', require('./routes/ranking'));
```

In the `.then()` block of `mongoose.connect()`, after `await seedAdmin()`:

```js
const seedRankingConfig = require('./seedRankingConfig');
await seedRankingConfig();
```

---

## Frontend Page: `Ranking.jsx`

The page follows the same structure as `Partners.jsx`: a top-level `<div className="ranking-page">`, a filter/action card at the top, and a table card below. All state is local (`useState`). Data is fetched with the existing `api` axios instance. The `useAuth` hook provides role checks.

### State shape

```js
const [rankings, setRankings] = useState([]);       // list from GET /api/ranking
const [loading, setLoading] = useState(true);
const [error, setError] = useState('');
const [search, setSearch] = useState('');
const debouncedSearch = useDebounce(search, 400);    // existing hook
const [filterClass, setFilterClass] = useState('All');
const [filterCountry, setFilterCountry] = useState('All');
const [sort, setSort] = useState('score_desc');
const [calculating, setCalculating] = useState(false);

// Detail panel
const [showDetail, setShowDetail] = useState(false);
const [detailPartnerId, setDetailPartnerId] = useState(null);
const [evaluation, setEvaluation] = useState(null);
const [detailLoading, setDetailLoading] = useState(false);
const [overrides, setOverrides] = useState({});     // { criteriaName: { rating, isNA } }
const [adjReason, setAdjReason] = useState('');
const [saving, setSaving] = useState(false);

// Config panel
const [showConfig, setShowConfig] = useState(false);
const [config, setConfig] = useState(null);
const [configSaving, setConfigSaving] = useState(false);
const [configError, setConfigError] = useState('');
```

### Data fetch

`fetchRankings()` calls `GET /api/ranking` with `{ params: { search: debouncedSearch, classification: filterClass !== 'All' ? filterClass : undefined, country: filterCountry !== 'All' ? filterCountry : undefined, sort } }`. Called in `useEffect` on `[debouncedSearch, filterClass, filterCountry, sort]`.

`fetchConfig()` calls `GET /api/ranking/config` once on mount if `user.role === 'admin'`.

### Ranking table

Renders inside a `.card` with `.table-wrapper`. Columns match FR-6.4. The classification badge uses inline styles with the tier color map defined as a constant:

```js
const BADGE_COLORS = {
  'Highly Active':     { bg: '#dcfce7', color: '#16a34a' },
  'Active':            { bg: '#dbeafe', color: '#2563eb' },
  'Moderately Active': { bg: '#fef3c7', color: '#d97706' },
  'Low Activity':      { bg: '#ffedd5', color: '#ea580c' },
  'Inactive':          { bg: '#fee2e2', color: '#dc2626' },
  'Not Yet Evaluated': { bg: '#f3f4f6', color: '#6b7280' },
};
```

Rank column shows `"—"` for Not-Yet-Evaluated partners (they come after ranked partners in the response).

### Recalculate button

Visible when `user.role === 'admin' || user.role === 'staff'`. On click: `setCalculating(true)`, call `api.post('/ranking/calculate')`, then call `fetchRankings()`. On error: set `error` state to show an inline message. The button is disabled while `calculating`.

### Detail panel

Opens as an overlay modal using the same pattern as Partners.jsx detail modal (`.modal-overlay` → `.modal-box`). Fetches `GET /api/ranking/:partnerId` on open. Displays the breakdown table with columns: Criterion Name, Weight, Suggested, Final Rating (editable for admin/staff), N/A, Weighted Score, Supporting Records.

For admin/staff, each rating cell renders a `<select>` (1–5) and an N/A checkbox. The `overrides` state tracks only criteria that the user has changed. A criterion is "changed" when its current `rating`/`isNA` in `overrides` differs from `evaluation.criteriaRatings[n].systemSuggestedRating`/`evaluation.criteriaRatings[n].isNA`. The Save button is enabled only when `Object.keys(overrides).length > 0 && adjReason.trim().length > 0`.

On save: `api.put('/ranking/:partnerId', { criteriaRatings: mergedOverrides, adjustmentReason: adjReason })`, then refresh the detail and rankings list.

### Config panel

Opens as a modal when the settings icon is clicked (admin only). The settings icon is `SettingsOutlinedIcon`. The form renders a list of criteria, each with editable name, description, and weight (displayed as percentage, stored as decimal). A live weight-total indicator computes `config.criteria.reduce((s,c) => s + (parseFloat(c.weight)||0), 0) * 100`. The Save button is disabled unless total equals 100 (± 0.1 tolerance for display). On save: `api.put('/ranking/config', { ...config })`, handle 422 errors by showing `configError`.

---

## `Sidebar.jsx` Modification

Add one import at the top of the existing import block:

```js
import LeaderboardOutlinedIcon from '@mui/icons-material/LeaderboardOutlined';
```

Add one entry to the `navItems` array immediately after the Partners entry:

```js
{ path: '/ranking', label: 'Rankings', Icon: LeaderboardOutlinedIcon, tour: 'nav-ranking' },
```

No visibility filter is needed (all roles can view the Rankings page). The existing `visibleNavItems` filter does not need to change.

---

## `App.jsx` Modification

Add import:

```js
import Ranking from './pages/Ranking';
```

Add route inside the Layout route, after the `partnerhistory` route:

```js
<Route path="ranking" element={<Ranking />} />
```

This is a plain `PrivateRoute` child (the Layout route already wraps in `PrivateRoute`), matching the pattern of `partners`, `events`, etc. No `RoleRoute` wrapper — all authenticated roles can access it.

---

## `Ranking.css`

The CSS file introduces only ranking-specific classes; it imports nothing and does not redefine any global class. Key classes:

- `.ranking-page` — same flex layout as `.partners-page`.
- `.ranking-badge` — base badge, overridden via inline `style` for tier color (avoids adding badge-* classes to index.css).
- `.criteria-table` — a compact table for the detail panel breakdown, using existing `.table-wrapper` scroll behavior.
- `.weight-total-indicator` — green when at 100%, red otherwise.
- `.config-panel` — the config modal body layout.

All other layout classes (`.card`, `.filter-row`, `.table-wrapper`, `.modal-overlay`, `.modal-box`, `.form-group`, `.btn-primary`, etc.) are reused from `index.css` and `Partners.css` (which are globally available because `Partners.jsx` imports `Partners.css` — however, since `Ranking.jsx` does not import `Partners.css`, classes defined there are not guaranteed. Ranking.css will redeclare only the small subset of classes it needs that are not already in `index.css`.)

> **Note on global CSS:** `index.css` already defines `.card`, `.badge`, `.table-wrapper`, `.form-group`, the stat cards, and the page body layout. `Ranking.css` does not duplicate those. It adds only ranking-specific layout and the `criteria-table` styles.

---

## Error Handling — Concrete Per Operation

| Operation | Failure condition | Response | Logged? |
|-----------|------------------|----------|---------|
| `GET /api/ranking/config` | MongoDB error | HTTP 500 `{ message }` | No (console error) |
| `PUT /api/ranking/config` | Weight sum ≠ 1.0 | HTTP 422 `{ message, errors[] }` | No |
| `PUT /api/ranking/config` | Tier overlap/gap | HTTP 422 `{ message, errors[] }` | No |
| `PUT /api/ranking/config` | MongoDB write error | HTTP 500 `{ message }` | No |
| `GET /api/ranking` | MongoDB error | HTTP 500 `{ message }` | No |
| `POST /api/ranking/calculate` | Config missing | HTTP 500 `{ message }` | No |
| `POST /api/ranking/calculate` | Single-partner query error | Non-fatal; returned in `errors[]` | Console warn |
| `POST /api/ranking/calculate` | ActivityLog write error | Swallowed (non-fatal to main response) | Console warn |
| `GET /api/ranking/:partnerId` | Invalid ObjectId | HTTP 400 `{ message: 'Invalid partner ID' }` | No |
| `GET /api/ranking/:partnerId` | No evaluation exists | HTTP 200 `{ classification: 'Not Yet Evaluated' }` | No |
| `PUT /api/ranking/:partnerId` | Missing adjustmentReason | HTTP 422 `{ message: 'adjustmentReason is required' }` | No |
| `PUT /api/ranking/:partnerId` | No evaluation exists | HTTP 404 `{ message: 'No evaluation found...' }` | No |

Frontend error handling: every `api.get`/`api.post`/`api.put` call is wrapped in `try/catch`. Errors set the `error` state which renders an inline red message below the page header (not a modal), consistent with how `Partners.jsx` and `Events.jsx` handle errors.

---

## Input Validation

| Endpoint | Field | Rule | Failure behavior |
|----------|-------|------|-----------------|
| `PUT /api/ranking/config` | `criteria[].weight` | Sum ± 0.001 = 1.0 | HTTP 422 |
| `PUT /api/ranking/config` | `classificationTiers` | No overlaps, no gaps | HTTP 422 |
| `PUT /api/ranking/config` | `evaluationPeriodYears` | Positive integer ≥ 1 | HTTP 422 |
| `POST /api/ranking/calculate` | `partnerId` (optional) | Valid MongoDB ObjectId if present | HTTP 400 |
| `PUT /api/ranking/:partnerId` | `adjustmentReason` | Non-empty string | HTTP 422 |
| `PUT /api/ranking/:partnerId` | `criteriaRatings[n].rating` | 1–5 integer or null | Values outside range are clamped to 1–5 |
| All `:partnerId` params | URL param | Valid ObjectId | HTTP 400 |

---

## Invariant Ownership

| Invariant | Owner | Why |
|-----------|-------|-----|
| Weights sum to 1.0 | Backend (`PUT /api/ranking/config`) | Frontend validation is advisory only; the backend is the authority |
| Effective weights sum to 1.0 after NA redistribution | `computeScore()` in `rankingEngine.js` | Pure function, deterministic, easy to unit-test |
| Score ∈ [1.00, 5.00] | `computeScore()` | Capped after floating-point arithmetic |
| Classification matches tier | `computeScore()` | Uses configSnapshot, not live config |
| adjustmentReason required when overriding | Backend (`PUT /api/ranking/:partnerId`) | Cannot be bypassed client-side |
| Config singleton | Seeder + `findOneAndUpdate` upsert | DB-level atomicity |

---

## Testability

**Unit-testable in isolation (`rankingEngine.js`):**
- `computeScore()` with all criteria rated → expected totalScore and classification.
- `computeScore()` with one N/A criterion → effective weights sum to 1.0.
- `computeScore()` with >50% weight N/A → `Not Yet Evaluated`.
- Threshold lookup for count-based and days-based criteria.

**Integration-testable (require DB):**
- `gatherCriteriaData()` with seeded Event/Applicant/etc. documents.
- Full `POST /api/ranking/calculate` → `PartnerEvaluation` documents created.
- `PUT /api/ranking/config` with invalid weights → HTTP 422.
- `PUT /api/ranking/:partnerId` without adjustmentReason → HTTP 422.

**Browser-testable:**
- `/ranking` route renders without JS error.
- Classification badges render with correct colors.
- Recalculate button hidden for viewer role.
- Config panel settings icon hidden for non-admin.

---

## Indexes Summary

`PartnerEvaluation` model defines:
- `{ partner: 1 }` (single-field, for per-partner queries)
- `{ partner: 1, evaluatedAt: -1 }` (compound, for latest-eval-per-partner)

No new indexes are added to existing models. The existing collections are queried using fields that are either already indexed (e.g., `Partner._id` is the primary key) or have selectivity high enough that full collection scans on small datasets are acceptable (the collections are expected to hold hundreds, not millions, of documents).

---

## Assumptions Carried Forward from Requirements

- **Assumption A:** Events have no `activityType`. Criterion 3 uses ChedActivity only. API response notes this in the supporting-records list.
- **Assumption B:** Synchronous calculation is acceptable for ≤200 partners.
- **Assumption C:** Only `RenewalHistory.entryType === 'Event/Activity'` entries count toward Criterion 1.
- **Assumption D:** Both `Applicant` and `ParticipationHistory` are counted for Criterion 2; potential overlap is noted in supporting records.
- **Assumption E:** School year string format is consistent across collections.
- **Assumption F:** ActivityLog entries for ranking actions use `category: 'Other'` because the enum is not modified.
- **Assumption G:** `evaluatedBy` is set to the user who triggered the most recent action (calculate run or manual override save).
