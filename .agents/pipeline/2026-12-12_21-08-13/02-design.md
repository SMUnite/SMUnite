# Technical Design: Partner Engagement and Activeness Ranking System

**Project:** SMUnite — revamp branch  
**Based on:** `01-requirements.md`  
**Previous design:** `.agents/pipeline/2026-12-12_20-37-04/02-design.md`  
**Review addressed:** `.agents/pipeline/2026-12-12_20-37-04/03-design-review.md`  
**Stack locked:** Node.js/Express, Mongoose (MongoDB), React 18 + Vite, MUI icons (already installed)

---

## Overview

The ranking system is implemented as a self-contained vertical slice: two new Mongoose models (`RankingConfig`, `PartnerEvaluation`), one new Express router (`backend/routes/ranking.js`), one new seeder file (`backend/seedRankingConfig.js`), one new frontend page (`frontend/src/pages/Ranking.jsx` + `Ranking.css`), and minimal additive edits to `server.js`, `App.jsx`, and `Sidebar.jsx`. Nothing in those three files is removed or reordered — existing lines are appended to only. No existing model, route, or page file is touched.

The backend calculation engine lives in a standalone module (`backend/utils/rankingEngine.js`) that the route delegates to. This separation keeps the route thin and makes the engine unit-testable in isolation. The seeder is a separate file from `seed.js`, called after `seedAdmin()` completes in `server.js`.

This revision addresses all three HIGH findings and all four MEDIUM findings from the design review (findings 1–7). The NIT finding (8) is also addressed. See the **Review Responses** section at the end of this document.

---

## Technology Choices

**No new npm packages.** All dependencies are already present: `mongoose`, `express`, `jsonwebtoken`, MUI icons. The frontend uses the existing `api` axios instance for all calls except the calculate endpoint (which uses a per-call 120-second timeout override), and the `useAuth` context — no new state-management libraries.

**Dense ranking** (ties share the same rank number, next rank is not skipped) is computed in-memory in the GET /api/ranking handler after fetching all evaluated partners. It is not stored; it is derived on every list request so it stays consistent with the data.

**Synchronous calculation.** `POST /api/ranking/calculate` runs all partner queries serially in a `for...of` loop within a single async function. Using `Promise.all` across all partners simultaneously risks overwhelming MongoDB connection pooling on larger datasets; the serial approach is slower but safer. The server has no timeout on this endpoint. The frontend overrides the shared axios `timeout: 10000` with a per-call `timeout: 120000` specifically for this call.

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
    thresholds: {
      ratings: [{                        // array of { minValue, maxValue, rating }
        minValue: Number,
        maxValue: Number,
        rating:   Number,
        _id: false,
      }],
      metric: String,                    // human-readable unit label, e.g. "count", "days elapsed"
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

The `thresholds` field uses a structured array of `{ minValue, maxValue, rating }` objects rather than a free-form Mixed object. This structure supports the threshold validation required by the MEDIUM finding 5. Each element defines an inclusive range: `minValue ≤ value ≤ maxValue → rating`. For Recent Engagement (Criterion 5), the values are days elapsed, and the ranges are sorted ascending; a `maxValue` of `Infinity` (stored as a very large number, e.g. `99999`) covers the open-ended upper end.

There is no singleton enforcement at the schema level. The seeder inserts only when `countDocuments() === 0`. The `PUT /api/ranking/config` route uses `findOneAndUpdate({}, payload, { upsert: true, new: true })` to ensure exactly one document is ever written.

### `PartnerEvaluation.js`

```js
const supportingRecordSchema = new mongoose.Schema({
  recordType:  String,   // 'Event','RenewalHistory','Applicant','ParticipationHistory','ChedActivity'
  recordId:    mongoose.Schema.Types.ObjectId,
  description: String,
}, { _id: false });

const criteriaRatingSchema = new mongoose.Schema({
  criteriaName:           String,
  systemSuggestedRating:  { type: Number, default: null },  // what the engine computed
  rating:                 { type: Number, default: null },  // final stored value (may differ if overridden)
  isNA:                   { type: Boolean, default: false },
  weightUsed:             Number,
  effectiveWeight:        Number,                           // after redistribution
  weightedScore:          { type: Number, default: null },
  supportingRecords:      [supportingRecordSchema],
  manualNote:             String,
}, { _id: false });

const partnerEvaluationSchema = new mongoose.Schema({
  partner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Partner',
    required: true,
    index: true,                    // MEDIUM finding 6: explicit index on partner field
  },
  evaluationPeriod: {
    startDate: Date,
    endDate:   Date,
  },
  criteriaRatings:          [criteriaRatingSchema],
  totalScore:               { type: Number, default: null }, // raw Number; never toFixed'd here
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

`totalScore` is stored as a raw `Number` (never formatted with `toFixed`). Display formatting (`toFixed(2)`) is applied only on the frontend when rendering. This satisfies the NIT finding 8.

The `systemSuggestedRating` field is stored alongside `rating` so the detail panel can always show both values, even after a manual override.

---

## Seeder: `seedRankingConfig.js`

The seeder is **idempotent**: it calls `RankingConfig.countDocuments()` and returns early if any config exists. This satisfies MEDIUM finding 4. `findOneAndUpdate` with `upsert: true` in the route layer also prevents duplicates for concurrent first-writes.

The default thresholds use the structured `{ ratings: [{ minValue, maxValue, rating }], metric }` format matching the schema. For Recent Engagement, the ranges represent days elapsed (more days = lower rating):

```js
// Criterion 5 — Recent Engagement — days elapsed thresholds
// 0–30 days → rating 5, 31–90 → 4, 91–180 → 3, 181–365 → 2, >365 → 1
thresholds: {
  metric: 'days elapsed since last collaboration',
  ratings: [
    { minValue: 0,   maxValue: 30,    rating: 5 },
    { minValue: 31,  maxValue: 90,    rating: 4 },
    { minValue: 91,  maxValue: 180,   rating: 3 },
    { minValue: 181, maxValue: 365,   rating: 2 },
    { minValue: 366, maxValue: 99999, rating: 1 },
  ],
}
```

For count-based criteria (1–4), the ranges represent activity counts (more = higher rating):

```js
// Example — Criterion 1 — Collaboration Activities
thresholds: {
  metric: 'completed activities',
  ratings: [
    { minValue: 1,  maxValue: 1,     rating: 1 },
    { minValue: 2,  maxValue: 3,     rating: 2 },
    { minValue: 4,  maxValue: 6,     rating: 3 },
    { minValue: 7,  maxValue: 9,     rating: 4 },
    { minValue: 10, maxValue: 99999, rating: 5 },
  ],
}
// count === 0 → isNA = true (handled by engine, not by thresholds)
```

The seeder logic:

```js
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
```

`server.js` calls it in the `.then()` block of `mongoose.connect()`, after `await seedAdmin()`:

```js
await seedAdmin();
const seedRankingConfig = require('./seedRankingConfig');
await seedRankingConfig();
```

---

## Calculation Engine: `rankingEngine.js`

This module exports two functions: `gatherCriteriaData(partnerId, periodStart, periodEnd, config)` and `computeScore(criteriaRatings, config)`. Both are async.

### School year derivation (HIGH finding 1 fix)

`RenewalHistory` has no `schoolYear` field. For Criterion 4 (Partnership Continuity), the engine derives the school year from date fields using the Philippine academic year convention (June–May boundary):

```js
function toSchoolYear(date) {
  if (!date) return null;
  const d = new Date(date);
  const yr  = d.getFullYear();
  const mo  = d.getMonth() + 1; // 1-indexed
  // Philippine school year starts in June
  return mo >= 6 ? `${yr}–${yr + 1}` : `${yr - 1}–${yr}`;
}
```

This function is applied to `dateConducted || dateSigned || createdAt` on each `RenewalHistory` document. The derived format (`"2023–2024"` with an en-dash `–`) must match the `schoolYear` string format used in `Applicant`, `ParticipationHistory`, and `ChedActivity`. **Assumption H:** existing `schoolYear` strings in those collections use the same en-dash format; if they use a hyphen (`-`) instead, `toSchoolYear` must be adjusted to match. The engine logs a warning if zero school years are derived from any collection to surface mismatches during development.

### Threshold lookup

**Count-based criteria (1–4):** The engine iterates `thresholds.ratings` looking for the entry where `count >= minValue && count <= maxValue`. If count is 0, the criterion is marked `isNA = true` without consulting the thresholds. If no range matches a non-zero count, the highest available rating is used (defensive fallback).

**Recent Engagement (Criterion 5) — HIGH finding 2 fix:** MORE days since last collaboration = LOWER rating. The engine finds the range entry where `daysSinceLast >= minValue && daysSinceLast <= maxValue`. Because ranges are sorted ascending by `minValue` and are non-overlapping, a linear scan works. If `daysSinceLast` falls above all ranges (defensive edge case), rating 1 is returned. If no collaboration was found in the period, the criterion is marked `isNA = true`. This is the correct direction: 0–30 days → 5 (Excellent), >365 days → 1 (Poor).

```js
function lookupRating(value, ratingsArray) {
  // For days-elapsed: more value = lower rating (ranges are sorted asc by minValue)
  // For counts: more value = higher rating (same lookup algorithm works for both)
  for (const r of ratingsArray) {
    if (value >= r.minValue && value <= r.maxValue) return r.rating;
  }
  // Defensive fallback: return the rating of whichever boundary is closest
  const sorted = [...ratingsArray].sort((a, b) => a.minValue - b.minValue);
  if (value < sorted[0].minValue) return sorted[0].rating;
  return sorted[sorted.length - 1].rating;
}
```

### Data queries per criterion

All queries scope to `periodStart ≤ date ≤ periodEnd`. Date fields checked per model:

**Criterion 1 — Collaboration Activities (weight 0.30):**
- `Event`: `{ 'collaborators.partner': partnerId, status: 'Completed', endDate: { $gte: periodStart, $lte: periodEnd } }` — project `_id`, `eventName`, `endDate`.
- `RenewalHistory`: `{ partner: partnerId, entryType: 'Event/Activity', dateConducted: { $gte: periodStart, $lte: periodEnd } }` — project `_id`, `activityName`, `dateConducted`.

Deduplication: none required (the two collections are distinct).

**Criterion 2 — Student and Faculty Mobility (weight 0.25):**
- `Applicant`: `{ partnerInstitution: partnerId, status: 'Accepted', $or: [{ activityEndDate: { $gte: periodStart, $lte: periodEnd } }, { submittedDate: { $gte: periodStart, $lte: periodEnd } }] }` — project `_id`, `studentName`, `activityEndDate`, `submittedDate`.
- `ParticipationHistory`: `{ partnerInstitution: partnerId, status: 'Accepted', $or: [{ activityEndDate: { $gte: periodStart, $lte: periodEnd } }, { activityStartDate: { $gte: periodStart, $lte: periodEnd } }] }` — project `_id`, `activityName`, `activityEndDate`.

The engine counts both independently and sums them. The limitation (potential overlap between Applicant and ParticipationHistory for the same person) is documented in the `supportingRecords` description field.

**Criterion 3 — Joint Academic and Research Engagement (weight 0.20):**
- `ChedActivity`: `{ 'relatedPartners.partner': partnerId, status: { $in: ['Approved', 'Submitted'] }, $or: [{ dateApproved: { $gte: periodStart, $lte: periodEnd } }, { dateSubmitted: { $gte: periodStart, $lte: periodEnd } }] }` — project `_id`, `activityName`, `dateApproved`, `dateSubmitted`, `status`.
- Events are excluded (the `Event` model has no `activityType` field — Assumption A).

**Criterion 4 — Partnership Continuity (weight 0.15):**

Collect distinct school years from three sources. The school year is derived from date fields; `toSchoolYear()` is applied where the model has no `schoolYear` field:

- `RenewalHistory`: query `{ partner: partnerId, $or: [{ dateConducted: { $gte: periodStart, $lte: periodEnd } }, { dateSigned: { $gte: periodStart, $lte: periodEnd } }, { createdAt: { $gte: periodStart, $lte: periodEnd } }] }` — project `dateConducted`, `dateSigned`, `createdAt`. **Apply `toSchoolYear(doc.dateConducted || doc.dateSigned || doc.createdAt)` since `RenewalHistory` has no `schoolYear` field.**
- `ParticipationHistory`: same date-range query as Criterion 2 — project `schoolYear` directly (field exists on this model).
- `Applicant`: same date-range query as Criterion 2 — project `schoolYear` directly (field exists on this model).

The engine merges all derived/projected school year strings into a `Set`, drops `null`/`undefined`/`""`, and counts the size. The count feeds into the threshold lookup.

**Criterion 5 — Recent Engagement (weight 0.10):**

The engine runs queries against four collections to find the most recent collaboration date, using `.sort({ dateField: -1 }).limit(1).lean()`:
- `Event` (Completed, within period): sort by `endDate`.
- `RenewalHistory` (Event/Activity, within period): sort by `dateConducted`.
- `Applicant` (Accepted, within period): sort by `activityEndDate || submittedDate`.
- `ParticipationHistory` (Accepted, within period): sort by `activityEndDate || activityStartDate`.

The maximum of all candidate dates is `lastCollaborationDate`. `daysSinceLast = Math.floor((Date.now() - lastCollaborationDate) / 86400000)`. If no date is found, the criterion is marked `isNA = true`.

**Direction:** 0–30 days elapsed → rating 5 (Excellent). >365 days elapsed → rating 1 (Poor). More days = lower rating. This is the corrected logic per HIGH finding 2.

### Score computation (`computeScore`)

```
Input:  criteriaRatings[] each with { rating, isNA, weightUsed }
        config (for 50%-NA guard and tier lookup)

1. Separate into rated (isNA=false, rating≠null) and NA groups.
2. If sum(weightUsed for NA) > 0.5 → return { totalScore: null, classification: 'Not Yet Evaluated' }
3. totalNonNAWeight = sum(weightUsed for rated)
4. For each rated criterion:
     effectiveWeight = weightUsed / totalNonNAWeight
     weightedScore   = rating × effectiveWeight
5. rawScore = sum(weightedScore)
6. totalScore = Math.min(5.0, Math.max(1.0, rawScore))   — raw Number, NOT rounded/formatted
7. classification = look up tier where minScore ≤ totalScore ≤ maxScore
                    (if no tier matches, 'Not Yet Evaluated')
```

The engine returns `{ criteriaRatings: updatedArray, totalScore, classification, lastCollaborationDate, completedActivityCount }`.

`totalScore` is stored as-is in MongoDB — a raw `Number`, not a string, never `toFixed`'d. The API response also returns the raw number. The frontend applies `.toFixed(2)` only when rendering it in the UI.

### Edge cases

- **All criteria N/A:** sum of NA weights = 1.0 > 0.5 → `Not Yet Evaluated`.
- **Zero supporting records across all criteria:** engine marks all criteria `isNA = true` → `Not Yet Evaluated`.
- **Floating-point guard:** `Math.min(5.0, Math.max(1.0, rawScore))` applied before storing. In practice a fully-rated partner with valid 1–5 ratings and weights summing to 1.0 cannot exceed 5.0, but the guard prevents surprising output from manual overrides.
- **Config tier gaps/overlaps:** detected during `PUT /api/ranking/config` (see validation section).
- **`toSchoolYear` format mismatch:** if `Applicant.schoolYear` uses `"2023-2024"` (hyphen) while `toSchoolYear` returns `"2023–2024"` (en-dash), the Set will not deduplicate correctly. The engine should log a warning if derived and raw school years are present for the same partner in the same period with no overlap.

---

## API Route: `ranking.js`

The router follows the same structure as `partners.js`: `const router = express.Router()`, each handler is `async (req, res)` with a top-level `try/catch` returning `res.status(500).json({ message: err.message })` on unexpected errors. All handlers import `RankingConfig`, `PartnerEvaluation`, `Partner`, `ActivityLog`, and the middleware directly at the top.

### Route registration order (MEDIUM finding 6 fix)

**Static-path routes must be registered before parameterized routes** to prevent Express from matching `/stats`, `/config`, and `/calculate` as `:partnerId`. The required registration order in `ranking.js`:

1. `GET /config`
2. `PUT /config`
3. `GET /` (the ranked list)
4. `GET /stats`
5. `POST /calculate`
6. `GET /:partnerId`
7. `PUT /:partnerId`
8. `GET /:partnerId/history`

### Weight, tier, and period validation (shared helper) — MEDIUM finding 5 and 7 fix

```js
function validateConfig(body) {
  const errors = [];

  if (body.criteria) {
    const sum = body.criteria.reduce((s, c) => s + (c.weight || 0), 0);
    if (Math.abs(sum - 1.0) > 0.001) {
      errors.push(`Criterion weights sum to ${sum.toFixed(4)}, must equal 1.000`);
    }

    // Validate threshold arrays (MEDIUM finding 5)
    body.criteria.forEach((c, i) => {
      if (!c.thresholds || !Array.isArray(c.thresholds.ratings)) {
        errors.push(`Criterion ${i + 1} ("${c.name}"): thresholds.ratings must be an array`);
        return;
      }
      c.thresholds.ratings.forEach((r, j) => {
        if (typeof r.minValue !== 'number' || typeof r.maxValue !== 'number' || typeof r.rating !== 'number') {
          errors.push(`Criterion ${i + 1} threshold[${j}]: minValue, maxValue, and rating must be numbers`);
        }
        if (r.minValue > r.maxValue) {
          errors.push(`Criterion ${i + 1} threshold[${j}]: minValue (${r.minValue}) exceeds maxValue (${r.maxValue})`);
        }
        if (r.rating < 1 || r.rating > 5) {
          errors.push(`Criterion ${i + 1} threshold[${j}]: rating must be 1–5 (got ${r.rating})`);
        }
      });
    });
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

  // evaluationPeriodYears validation (MEDIUM finding 7)
  if (body.evaluationPeriodYears !== undefined) {
    const y = body.evaluationPeriodYears;
    if (!Number.isInteger(y) || y < 1) {
      errors.push(`evaluationPeriodYears must be a positive integer ≥ 1 (got ${y})`);
    }
  }

  return errors;
}
```

### `GET /api/ranking/config` — `protect`

Calls `RankingConfig.findOne()`. Returns the document or `{}` with HTTP 200 if none exists (edge case before seed runs). No failure modes beyond DB errors.

### `PUT /api/ranking/config` — `protect, adminOnly`

1. Run `validateConfig(req.body)` → if errors, return HTTP 422 `{ message: errors[0], errors }`.
2. `RankingConfig.findOneAndUpdate({}, { ...req.body, updatedBy: req.user._id, updatedAt: new Date() }, { upsert: true, new: true, runValidators: false })`.
3. Create `ActivityLog` entry (with all five fields — see Activity Log section).
4. Return updated document.

Failure: DB write error → HTTP 500 with `message`.

### `GET /api/ranking` — `protect`

1. Fetch all `Partner` documents (lean).
2. Use aggregation to get the latest evaluation per partner in one query:
   `PartnerEvaluation.aggregate([{ $sort: { evaluatedAt: -1 } }, { $group: { _id: '$partner', doc: { $first: '$$ROOT' } } }])`. Build a Map keyed by `partnerId.toString()`.
3. Apply `search`, `classification`, `country` filters in-memory (partner collection is small).
4. Sort evaluated partners by score (desc by default), append Not-Yet-Evaluated at end.
5. Assign dense rank numbers: iterate sorted evaluated list, increment rank only when score changes.
6. Return array of `{ rank, partner: { _id, institutionName, country }, evaluation: { totalScore, classification, lastCollaborationDate, completedActivityCount, evaluationPeriod, evaluatedAt } }`.

Failure: DB error → HTTP 500.

### `GET /api/ranking/stats` — `protect`

Same latest-eval map approach. Count by classification label. Add a `"Not Yet Evaluated"` count for partners with no evaluation document. Return `{ [label]: count, ... }`.

### `POST /api/ranking/calculate` — `protect, staffOrAdmin`

1. Determine target partners: if `req.body.partnerId`, validate it as a valid ObjectId → HTTP 400 if not. Fetch that one Partner; otherwise fetch all Partners via `Partner.find().lean()`.
2. Fetch the current `RankingConfig` via `RankingConfig.findOne()`. If none exists, return HTTP 500 `{ message: 'RankingConfig not found. Run the server once to seed defaults.' }`.
3. Compute `periodEnd = new Date()`, `periodStart` = `periodEnd` minus `config.evaluationPeriodYears` years.
4. For each partner (serial `for...of`):
   a. Call `gatherCriteriaData(partner._id, periodStart, periodEnd, config)`.
   b. Call `computeScore(criteriaData, config)`.
   c. `PartnerEvaluation.create({ partner: partner._id, evaluationPeriod: { startDate: periodStart, endDate: periodEnd }, criteriaRatings: computed, totalScore, classification, lastCollaborationDate, completedActivityCount, evaluatedBy: req.user._id, evaluatedAt: new Date(), rankingConfigSnapshot: config.toObject(), isManualOverride: false })`.
   d. On error for a single partner: push `{ partnerId, error: err.message }` to `errors[]` and continue.
5. Log `ActivityLog` (see Activity Log section).
6. Return `{ calculated: successCount, errors }`.

**No server-side timeout.** The route runs synchronously to completion. The frontend is responsible for using a 120-second axios timeout for this call. This satisfies HIGH finding 3.

Failure modes: single-partner query error is non-fatal (logged in errors array); config-not-found is fatal (HTTP 500); unhandled DB error in create is non-fatal per partner.

### `GET /api/ranking/:partnerId` — `protect`

Validate `req.params.partnerId` as a valid ObjectId → HTTP 400 if not. `PartnerEvaluation.findOne({ partner: req.params.partnerId }).sort({ evaluatedAt: -1 }).lean()`. If none, return `{ partner: req.params.partnerId, classification: 'Not Yet Evaluated', totalScore: null }` with HTTP 200 (not 404 — the partner exists, just has no evaluation).

### `PUT /api/ranking/:partnerId` — `protect, staffOrAdmin`

1. Validate `req.params.partnerId` → HTTP 400 if invalid ObjectId.
2. Validate: `req.body.adjustmentReason` must be a non-empty string → HTTP 422 if missing.
3. Find the latest `PartnerEvaluation` for the partner with `.findOne({ partner }).sort({ evaluatedAt: -1 })`.
4. If none exists, return HTTP 404 `{ message: 'No evaluation found. Run calculate first.' }`.
5. Apply manual overrides: merge `req.body.criteriaRatings` into the stored array by matching on `criteriaName`.
6. Recompute score with `computeScore()` using the stored `rankingConfigSnapshot`.
7. Update: `criteriaRatings`, `totalScore`, `classification`, `adjustmentReason`, `isManualOverride = true`, `evaluatedBy = req.user._id`, `evaluatedAt = new Date()`. Store `totalScore` as raw Number.
8. Save and return.
9. Log `ActivityLog` (see Activity Log section).

Failure: invalid ObjectId → HTTP 400; adjustment reason missing → HTTP 422; no evaluation → HTTP 404; DB error → HTTP 500.

### `GET /api/ranking/:partnerId/history` — `protect`

Validate ObjectId → HTTP 400. `PartnerEvaluation.find({ partner: req.params.partnerId }).sort({ evaluatedAt: -1 }).lean()`. Returns full array or `[]`.

---

## Activity Log Entries (NIT finding 8 fix — applies to all three log actions)

All `ActivityLog.create()` calls include the five fields that existing routes use:

```js
// POST /api/ranking/calculate
await ActivityLog.create({
  action:          'Rankings Calculated',
  description:     `Calculated rankings for ${successCount} partner(s) with ${errors.length} error(s)`,
  performedBy:     req.user._id,
  performedByName: req.user.name,
  relatedTo:       req.body.partnerId ? partner.institutionName : `${successCount} partners`,
  category:        'Other',
});

// PUT /api/ranking/config
await ActivityLog.create({
  action:          'Ranking Config Updated',
  description:     `Updated ranking criteria weights and thresholds`,
  performedBy:     req.user._id,
  performedByName: req.user.name,
  relatedTo:       undefined,  // no specific partner
  category:        'Other',
});

// PUT /api/ranking/:partnerId
await ActivityLog.create({
  action:          'Partner Evaluation Updated',
  description:     `Manually overrode evaluation ratings for ${partner.institutionName}. Reason: ${req.body.adjustmentReason}`,
  performedBy:     req.user._id,
  performedByName: req.user.name,
  relatedTo:       partner.institutionName,
  category:        'Other',
});
```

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
const [rankings, setRankings] = useState([]);
const [loading, setLoading] = useState(true);
const [error, setError] = useState('');
const [search, setSearch] = useState('');
const debouncedSearch = useDebounce(search, 400);
const [filterClass, setFilterClass] = useState('All');
const [filterCountry, setFilterCountry] = useState('All');
const [sort, setSort] = useState('score_desc');
const [calculating, setCalculating] = useState(false);

// Detail panel
const [showDetail, setShowDetail] = useState(false);
const [detailPartnerId, setDetailPartnerId] = useState(null);
const [evaluation, setEvaluation] = useState(null);
const [detailLoading, setDetailLoading] = useState(false);
const [overrides, setOverrides] = useState({});  // { criteriaName: { rating, isNA } }
const [adjReason, setAdjReason] = useState('');
const [saving, setSaving] = useState(false);

// Config panel
const [showConfig, setShowConfig] = useState(false);
const [config, setConfig] = useState(null);
const [configSaving, setConfigSaving] = useState(false);
const [configError, setConfigError] = useState('');
```

### Data fetch

`fetchRankings()` calls `GET /api/ranking` with query params: `search`, `classification` (if not 'All'), `country` (if not 'All'), `sort`. Called in `useEffect` on `[debouncedSearch, filterClass, filterCountry, sort]`.

`fetchConfig()` calls `GET /api/ranking/config` once on mount if `user.role === 'admin'`.

### Empty state (MEDIUM finding 7 fix)

When `rankings.length === 0` and `loading === false` and `error === ''`, the table area renders an empty state block instead of an empty table:

```jsx
{rankings.length === 0 && !loading && !error && (
  <div className="ranking-empty-state">
    <EmojiEventsOutlinedIcon sx={{ fontSize: 48, color: '#d1d5db' }} />
    <h3>No rankings yet</h3>
    <p>Run the first calculation to generate partner engagement scores.</p>
    {canEdit && (
      <button className="btn btn-primary" onClick={handleCalculate} disabled={calculating}>
        {calculating ? 'Calculating…' : 'Run First Calculation'}
      </button>
    )}
  </div>
)}
```

`canEdit` is `user?.role === 'admin' || user?.role === 'staff'`. Viewers see the message but no button.

### Ranking table

Renders inside a `.card` with `.table-wrapper`. Columns: Rank #, Institution Name, Country, Score (toFixed(2) display), Classification badge, Last Collaboration Date, Completed Activities, Evaluation Period.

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

Rank column shows `"—"` for Not-Yet-Evaluated partners (they come after ranked partners in the response). Score displayed with `.toFixed(2)`; `null` score displayed as `"—"`.

### Recalculate button — HIGH finding 3 fix

Visible when `canEdit`. On click, uses a **per-call timeout override of 120 seconds**, not the shared instance default of 10 seconds:

```js
const handleCalculate = async () => {
  setCalculating(true);
  setError('');
  try {
    await api.post('/ranking/calculate', {}, { timeout: 120000 }); // 120 s — overrides shared 10 s default
    await fetchRankings();
  } catch (err) {
    setError(err.response?.data?.message || 'Calculation failed. Please try again.');
  } finally {
    setCalculating(false);
  }
};
```

The button is disabled while `calculating`. The existing `api` instance is reused but `{ timeout: 120000 }` in the config argument overrides the instance default for this specific request only.

### Detail panel modal

Opens as an overlay modal. Uses `.modal-overlay` → `.modal` (not `.modal-box`), following the class names confirmed in `index.css`. The pattern matches `Partners.jsx`:

```jsx
<div className="modal-overlay" onClick={closeDetail}>
  <div className="modal modal-wide" onClick={e => e.stopPropagation()}>
    <div className="modal-header">
      <h3>{partnerName} — Evaluation Detail</h3>
      <button className="modal-close" onClick={closeDetail}><CloseIcon /></button>
    </div>
    {/* criteria breakdown table, save controls */}
  </div>
</div>
```

Fetches `GET /api/ranking/:partnerId` on open. Displays a criteria breakdown table: Criterion Name, Weight, Suggested Rating, Final Rating (editable `<select>` for admin/staff), N/A checkbox, Weighted Score, Supporting Records count.

The `overrides` state tracks only criteria changed by the user. Save button is enabled only when `Object.keys(overrides).length > 0 && adjReason.trim().length > 0`. On save: `api.put('/ranking/${partnerId}', { criteriaRatings: mergedOverrides, adjustmentReason: adjReason })`.

### Config panel

Opens as a modal (`modal-overlay` → `modal modal-wide`) when the `SettingsOutlinedIcon` button is clicked (admin only). Renders editable fields per criterion: name, description, weight (shown as percentage). A live weight-total indicator computes sum × 100; Save is disabled unless total is 100 ± 0.1. On save: `api.put('/ranking/config', { ...config })`, shows `configError` from 422 responses.

---

## `Ranking.css`

The CSS file introduces only ranking-specific classes. It does **not** rely on `Partners.css` being loaded. Classes from `index.css` (`.card`, `.table-wrapper`, `.modal-overlay`, `.modal`, `.modal-header`, `.form-group`, `.btn-primary`, `.btn-outline`, `.btn-sm`) are used freely since they are confirmed globally available.

**Classes redeclared in `Ranking.css`** because they are only in `Partners.css` (MEDIUM finding 5 fix):

```css
/* Re-declared from Partners.css since Ranking.jsx does not import Partners.css */
.filter-row {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}

.filter-row select {
  padding: 7px 10px;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  font-size: 13px;
  color: #374151;
  outline: none;
  background: #fff;
  cursor: pointer;
}

.filter-search {
  flex: 1;
  min-width: 180px;
  padding: 7px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  font-size: 13px;
  outline: none;
}
```

**Ranking-specific classes:**

- `.ranking-page` — same flex layout as `.partners-page`.
- `.ranking-badge` — base badge, overridden via inline `style` for tier color.
- `.criteria-table` — compact table for the detail panel breakdown, using existing `.table-wrapper` scroll behavior.
- `.weight-total-indicator` — green when at 100%, red otherwise.
- `.ranking-empty-state` — centered flex column with icon, heading, text, optional button.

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

No visibility filter is needed (all roles can view the Rankings page). The existing `visibleNavItems` filter passes this entry through for all roles.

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

This matches the pattern of `partners`, `events`, etc. All authenticated roles can access it. No `RoleRoute` wrapper.

---

## Error Handling — Concrete Per Operation

| Operation | Failure condition | Response | Logged? |
|-----------|------------------|----------|---------|
| `GET /api/ranking/config` | MongoDB error | HTTP 500 `{ message }` | console.error |
| `PUT /api/ranking/config` | Weight sum ≠ 1.0 | HTTP 422 `{ message, errors[] }` | No |
| `PUT /api/ranking/config` | Invalid threshold array | HTTP 422 `{ message, errors[] }` | No |
| `PUT /api/ranking/config` | Tier overlap/gap | HTTP 422 `{ message, errors[] }` | No |
| `PUT /api/ranking/config` | evaluationPeriodYears < 1 | HTTP 422 `{ message, errors[] }` | No |
| `PUT /api/ranking/config` | MongoDB write error | HTTP 500 `{ message }` | console.error |
| `GET /api/ranking` | MongoDB error | HTTP 500 `{ message }` | console.error |
| `GET /api/ranking/stats` | MongoDB error | HTTP 500 `{ message }` | console.error |
| `POST /api/ranking/calculate` | Config missing | HTTP 500 `{ message }` | console.error |
| `POST /api/ranking/calculate` | Invalid `partnerId` body param | HTTP 400 `{ message }` | No |
| `POST /api/ranking/calculate` | Single-partner query error | Non-fatal; returned in `errors[]` | console.warn |
| `POST /api/ranking/calculate` | ActivityLog write error | Swallowed (non-fatal) | console.warn |
| `GET /api/ranking/:partnerId` | Invalid ObjectId | HTTP 400 `{ message: 'Invalid partner ID' }` | No |
| `GET /api/ranking/:partnerId` | No evaluation exists | HTTP 200 `{ classification: 'Not Yet Evaluated' }` | No |
| `PUT /api/ranking/:partnerId` | Invalid ObjectId | HTTP 400 `{ message: 'Invalid partner ID' }` | No |
| `PUT /api/ranking/:partnerId` | Missing adjustmentReason | HTTP 422 `{ message: 'adjustmentReason is required' }` | No |
| `PUT /api/ranking/:partnerId` | No evaluation exists | HTTP 404 `{ message: 'No evaluation found...' }` | No |
| `PUT /api/ranking/:partnerId` | MongoDB error | HTTP 500 `{ message }` | console.error |
| Frontend: any API call | Network/timeout error | Inline red error message below page header | No |
| Frontend: calculate button | ECONNABORTED (>120 s) | Error message: "Calculation timed out." | No |

Frontend error handling: every `api.get`/`api.post`/`api.put` call is wrapped in `try/catch`. Errors set the `error` state which renders an inline red message below the page header, consistent with how `Partners.jsx` and `Events.jsx` handle errors.

---

## Input Validation

| Endpoint | Field | Rule | Failure behavior |
|----------|-------|------|-----------------|
| `PUT /api/ranking/config` | `criteria[].weight` | Sum ± 0.001 = 1.0 | HTTP 422 |
| `PUT /api/ranking/config` | `criteria[].thresholds.ratings` | Array of `{ minValue, maxValue, rating }` where all are Numbers, minValue ≤ maxValue, rating ∈ [1,5] | HTTP 422 |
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
| Weights sum to 1.0 | Backend (`PUT /api/ranking/config`) | Frontend validation is advisory only |
| Threshold arrays are well-formed | Backend (`PUT /api/ranking/config`) | Prevents engine from producing undefined results |
| Effective weights sum to 1.0 after NA redistribution | `computeScore()` in `rankingEngine.js` | Pure function, deterministic, easy to unit-test |
| Score ∈ [1.0, 5.0] | `computeScore()` | Capped after floating-point arithmetic |
| Score stored as raw Number | `PartnerEvaluation.create/save` | Never call `toFixed` before persisting |
| Classification matches tier | `computeScore()` | Uses configSnapshot, not live config |
| adjustmentReason required when overriding | Backend (`PUT /api/ranking/:partnerId`) | Cannot be bypassed client-side |
| Config singleton | Seeder + `findOneAndUpdate` upsert | DB-level atomicity |
| Recent Engagement: more days = lower rating | `gatherCriteriaData()` / `lookupRating()` | Threshold ranges encode this directly |

---

## Testability

**Unit-testable in isolation (`rankingEngine.js`):**
- `computeScore()` with all criteria rated → expected totalScore and classification.
- `computeScore()` with one N/A criterion → effective weights sum to 1.0.
- `computeScore()` with >50% weight N/A → `Not Yet Evaluated`.
- `lookupRating()` for count-based criteria: 0 count → N/A, 10 count → 5.
- `lookupRating()` for days-elapsed: 0 days → 5, 30 days → 5, 31 days → 4, 365 days → 2, 366 days → 1 (verify HIGHER days gives LOWER rating).
- `toSchoolYear()`: date in June returns `"YYYY–YYYY+1"`, date in May returns `"YYYY-1–YYYY"`.

**Integration-testable (require DB):**
- `gatherCriteriaData()` with seeded Event/Applicant/etc. documents.
- Full `POST /api/ranking/calculate` → `PartnerEvaluation` documents created.
- `PUT /api/ranking/config` with invalid weights → HTTP 422.
- `PUT /api/ranking/config` with malformed threshold array → HTTP 422.
- `PUT /api/ranking/:partnerId` without adjustmentReason → HTTP 422.
- `GET /api/ranking` with no evaluations → empty array (empty state on frontend).

**Browser-testable:**
- `/ranking` route renders without JS error.
- Classification badges render with correct colors.
- Recalculate button hidden for viewer role.
- Config panel settings icon hidden for non-admin.
- Empty state renders with CTA when no evaluations exist.
- Score displayed as "X.XX" string in the UI (toFixed(2)).

---

## Indexes Summary

`PartnerEvaluation` model defines:
- `{ partner: 1 }` (single-field, for per-partner queries) — satisfies MEDIUM finding 6
- `{ partner: 1, evaluatedAt: -1 }` (compound, for latest-eval-per-partner)

No new indexes are added to existing models.

---

## Assumptions

- **Assumption A:** `Event` has no `activityType` field (confirmed: schema has only `eventName`, `status`, `collaborators`, `endDate`, `startDate`, `notes`). Criterion 3 uses `ChedActivity` only.
- **Assumption B:** Synchronous calculation is acceptable for ≤200 partners. The 120-second frontend timeout supports this comfortably.
- **Assumption C:** Only `RenewalHistory.entryType === 'Event/Activity'` entries count toward Criterion 1.
- **Assumption D:** Both `Applicant` and `ParticipationHistory` are counted for Criterion 2; potential overlap is noted in supporting records.
- **Assumption E (revised):** `RenewalHistory` has no `schoolYear` field. The engine derives school year from `dateConducted || dateSigned || createdAt` using the Philippine June–May boundary. The derived en-dash format (`"2023–2024"`) is assumed to match `Applicant.schoolYear` and `ParticipationHistory.schoolYear`. If those fields use a hyphen instead of en-dash, the `toSchoolYear` helper must be adjusted.
- **Assumption F:** `ActivityLog.category: 'Other'` is used for all ranking log entries (confirmed: enum includes `'Other'`).
- **Assumption G:** `evaluatedBy` is set to the user who triggered the most recent action (calculate run or manual override save).
- **Assumption H:** The `thresholds.ratings` array for Recent Engagement is sorted ascending by `minValue` and has no gaps or overlaps. The seeded data guarantees this; custom configs are validated by `validateConfig`.

---

## Review Responses (findings from `.agents/pipeline/2026-12-12_20-37-04/03-design-review.md`)

### Finding 1 — HIGH: RenewalHistory has no schoolYear field — **ADDRESSED**
The design now includes a `toSchoolYear(date)` helper function in `rankingEngine.js` that derives the school year from `dateConducted || dateSigned || createdAt` using the Philippine June–May convention. Assumption E has been updated to document this derivation and the assumption that the derived en-dash format matches existing data. The Criterion 4 query description now explicitly notes that `toSchoolYear` must be applied to RenewalHistory documents.

### Finding 2 — HIGH: Recent Engagement threshold algorithm is inverted — **ADDRESSED**
The threshold structure has been changed from a free-form object with numeric string keys to a structured `{ ratings: [{ minValue, maxValue, rating }] }` array. The `lookupRating()` function uses inclusive range matching (not boundary-finding), which correctly returns rating 5 for 0–30 days and rating 1 for >365 days. The design explicitly states the direction: "MORE days = LOWER rating." A `toSchoolYear` correctness test for Recent Engagement is included in the testability section.

### Finding 3 — HIGH: Frontend axios timeout is 10 s — **ADDRESSED**
The `handleCalculate` function uses `api.post('/ranking/calculate', {}, { timeout: 120000 })`, overriding the shared 10-second default for this specific call only. The 120-second timeout is documented as the per-call timeout for the calculate endpoint throughout the design.

### Finding 4 — MEDIUM: `.modal-box` is not a real CSS class — **ADDRESSED**
All references to `.modal-box` have been replaced with `.modal`. The detail panel markup pattern is confirmed as `modal-overlay → modal`, matching `index.css` and `Partners.jsx`.

### Finding 5 — MEDIUM: `.filter-row` is not globally available — **ADDRESSED**
`Ranking.css` explicitly redeclares `.filter-row`, `.filter-row select`, and `.filter-search` with the same styles as `Partners.css`. The design explicitly notes why (Vite CSS import isolation).

### Finding 6 — MEDIUM: Route registration order undefined — **ADDRESSED**
The design includes an explicit numbered registration order list in the Route section. Static routes (`/config`, `/`, `/stats`, `/calculate`) are registered before parameterized routes (`/:partnerId`, `/:partnerId/history`).

### Finding 7 — MEDIUM: validateConfig omits evaluationPeriodYears — **ADDRESSED**
`validateConfig` now includes a check: `!Number.isInteger(y) || y < 1 → error`. The Input Validation table is updated accordingly.

### Finding 8 — NIT: ActivityLog entries omit performedBy/performedByName/description — **ADDRESSED**
All three `ActivityLog.create()` calls now include `action`, `description`, `performedBy`, `performedByName`, `relatedTo`, and `category`, matching the pattern used in `partners.js`.
