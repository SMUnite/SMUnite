# Design Review: Partner Engagement and Activeness Ranking System

**Design file:** `02-design.md`  
**Requirements file:** `01-requirements.md`  
**Reviewer:** Design Review Agent (fresh read)  
**Date:** 2026-12-12  

---

## Findings

### Finding 1 — HIGH: Seeded Recent Engagement thresholds contradict AC-11

**Where:** `seedRankingConfig.js` section — Criterion 5 seeded ranges, and testability section.

**Problem:** The design seeds:

```
0–30 days  → rating 5
31–90 days → rating 4
91–180 days → rating 3
181–365 days → rating 2
366–99999 days → rating 1
```

The requirements (FR-1.4, FR-3.5) specify:

```
0–90 days  → rating 5
91–180 days → rating 4
181–365 days → rating 3
366–730 days → rating 2
731+ days  → rating 1
```

AC-11 states: *"A partner whose last collaboration was 60 days ago receives a Recent Engagement rating of 5."* With the design's seeded ranges, 60 days falls in the `31–90 → rating 4` bucket, so AC-11 fails at seeded defaults. The design's testability section (bottom) also lists `31 days → 4`, which is inconsistent with the requirements' boundary of 91 days.

**Fix:** Replace the seeded Criterion 5 ranges with the values from FR-3.5:

```js
thresholds: {
  metric: 'days elapsed since last collaboration',
  ratings: [
    { minValue: 0,   maxValue: 90,    rating: 5 },
    { minValue: 91,  maxValue: 180,   rating: 4 },
    { minValue: 181, maxValue: 365,   rating: 3 },
    { minValue: 366, maxValue: 730,   rating: 2 },
    { minValue: 731, maxValue: 99999, rating: 1 },
  ],
}
```

Also update the testability section: `0–90 days → 5`, `91 days → 4`, `800 days → 1`.

---

### Finding 2 — HIGH: `RankingConfig` schema uses `thresholds` but requirements and validation use `ratingThresholds`

**Where:** `RankingConfig.js` schema definition; `validateConfig()` function; FR-1.2; AC-6; FR-5.2.

**Problem:** The schema field for per-criterion threshold data is named `thresholds` in the design. The requirements (FR-1.2) name it `ratingThresholds` and AC-6 says: *"a malformed `ratingThresholds` value returns HTTP 422."* `validateConfig` accesses `c.thresholds` — if the field stored in the DB is named `ratingThresholds`, the validation check `!c.thresholds` will always be falsy for a properly named document, silently skipping threshold validation on update.

This is not purely a naming preference: AC-6 explicitly names `ratingThresholds` as the field under test, so a coder following the requirements will write tests against `ratingThresholds` while the implementation stores and validates `thresholds`.

**Fix:** Pick one name and use it everywhere. The simplest path is to use `thresholds` everywhere and update FR-1.2 and AC-6 to match — or rename to `ratingThresholds` throughout the schema, seeder, engine, and `validateConfig`. Whichever name is chosen, it must be consistent across the schema definition, all seeder objects, `validateConfig`, the engine (`c.thresholds.ratings`), and the requirements text.

---

### Finding 3 — HIGH: Criterion 4 seed thresholds do not match requirements

**Where:** Seeder section ("For count-based criteria (1–4)…") and the implied DEFAULT_CONFIG for Criterion 4.

**Problem:** The design states "For count-based criteria (1–4), the ranges represent activity counts" and provides one example block with the ranges `{1→1, 2–3→2, 4–6→3, 7–9→4, 10+→5}`, implying all four criteria share these ranges. However, Criterion 4 (Partnership Continuity) measures **distinct school years**, not an activity count. The requirements (FR-1.4) specify a one-to-one year mapping:

```
years = 0 → N/A
years = 1 → rating 1
years = 2 → rating 2
years = 3 → rating 3
years = 4 → rating 4
years = 5 → rating 5
```

Using the activity-count ranges for Criterion 4 means a partner with 1 distinct school year (which is a valid engagement) would score rating 1, but a partner with 10 school years (impossible in a 3-year window) would score rating 5. The ranges `{4–6→3, 7–9→4, 10+→5}` cannot be reached by school-year counting within the default 3-year evaluation window, making ratings 3–5 unreachable for Criterion 4 under normal conditions.

**Fix:** Add a dedicated Criterion 4 threshold block to the seeder's `DEFAULT_CONFIG`:

```js
// Criterion 4 — Partnership Continuity — distinct school years in period
thresholds: {
  metric: 'distinct school years with collaboration',
  ratings: [
    { minValue: 1, maxValue: 1, rating: 1 },
    { minValue: 2, maxValue: 2, rating: 2 },
    { minValue: 3, maxValue: 3, rating: 3 },
    { minValue: 4, maxValue: 4, rating: 4 },
    { minValue: 5, maxValue: 99999, rating: 5 },
  ],
}
// count === 0 → isNA = true (handled by engine)
```

---

### Finding 4 — MEDIUM: ActivityLog description values diverge from requirements

**Where:** Activity Log Entries section — `PUT /api/ranking/config` and `PUT /api/ranking/:partnerId` snippets; FR-9.2, FR-9.3.

**Problem:**

| Endpoint | Design `description` value | Requirements (FR-9.x) value |
|----------|---------------------------|------------------------------|
| `PUT /api/ranking/config` | `"Updated ranking criteria weights and thresholds"` | `"Ranking configuration updated"` |
| `PUT /api/ranking/:partnerId` | `"Manually overrode evaluation ratings for X. Reason: Y"` | `"Manual override applied for [institutionName]"` |

The description field is surfaced in the Activity Logs page. AC-4 tests that the log entry is created; if the page parses or filters on specific description text, the mismatch will produce unexpected display output.

**Fix:** Align both description values exactly with FR-9.2 and FR-9.3:

```js
// PUT /api/ranking/config
description: 'Ranking configuration updated',

// PUT /api/ranking/:partnerId
description: `Manual override applied for ${partner.institutionName}`,
```

---

### Finding 5 — MEDIUM: `PUT /api/ranking/:partnerId` does not validate that `criteriaRatings` is present

**Where:** `PUT /api/ranking/:partnerId` route description; Input Validation table; FR-5.7.

**Problem:** FR-5.7 states: *"Required: `criteriaRatings` array."* The design's Input Validation table lists only `adjustmentReason` as a required body field for this endpoint. If a caller sends `{ adjustmentReason: "valid reason" }` with no `criteriaRatings`, step 5 of the handler ("merge `req.body.criteriaRatings` into the stored array by matching on `criteriaName`") will silently iterate an empty or undefined array and save an unchanged document with `isManualOverride = true`. No rating actually changes but the flag is set, which corrupts the evaluation record.

**Fix:** Add to the Input Validation table:

| `PUT /api/ranking/:partnerId` | `criteriaRatings` | Non-empty array | HTTP 422 |

Add this check to the route handler before step 5:

```js
if (!Array.isArray(req.body.criteriaRatings) || req.body.criteriaRatings.length === 0) {
  return res.status(422).json({ message: 'criteriaRatings must be a non-empty array' });
}
```

---

### Finding 6 — MEDIUM: `validateConfig` does not detect overlapping ranges within a single criterion's threshold array

**Where:** `validateConfig()` function; Input Validation table; FR-5.2 ("no overlapping ranges"); NFR-3.

**Problem:** `validateConfig` checks that each individual range entry has `minValue ≤ maxValue` and `rating ∈ [1,5]`, but it does not check that ranges within the same criterion's `ratings` array are non-overlapping and gap-free. For example, a client could send:

```json
{ "minValue": 1, "maxValue": 10, "rating": 2 },
{ "minValue": 5, "maxValue": 15, "rating": 3 }
```

`lookupRating` would match the first entry for values 5–10 (since it iterates in order and returns on first hit), silently making ratings 3 unreachable. This is the same class of bug that `classificationTiers` validation guards against, but `validateConfig` does not apply the same guard to threshold arrays. The engine would then produce inconsistent results depending on seed order.

**Fix:** After validating individual entries, add an overlap/gap check per criterion's threshold array — analogous to the tier check already in `validateConfig`:

```js
const sortedRatings = [...c.thresholds.ratings].sort((a, b) => a.minValue - b.minValue);
for (let j = 1; j < sortedRatings.length; j++) {
  if (sortedRatings[j].minValue <= sortedRatings[j-1].maxValue) {
    errors.push(`Criterion ${i+1} threshold ranges [${j-1}] and [${j}] overlap`);
  }
  if (sortedRatings[j].minValue > sortedRatings[j-1].maxValue + 1) {
    errors.push(`Criterion ${i+1} threshold ranges have a gap between [${j-1}] and [${j}]`);
  }
}
```

---

### Finding 7 — NIT: `POST /calculate` ActivityLog description includes error count, deviating from FR-9.1

**Where:** Activity Log Entries section — `POST /api/ranking/calculate` snippet; FR-9.1.

**Problem:** The design writes:

```js
description: `Calculated rankings for ${successCount} partner(s) with ${errors.length} error(s)`,
```

FR-9.1 specifies the exact description: `"Calculated rankings for N partner(s)"`. The appended `" with 0 error(s)"` appears in the Activity Logs page on every successful run, which is noise. If an exact match is used in any test for AC-7, it will fail.

**Fix:** Match FR-9.1 exactly:

```js
description: `Calculated rankings for ${successCount} partner(s)`,
```

If the error count is considered useful, log it only when `errors.length > 0`:

```js
description: errors.length > 0
  ? `Calculated rankings for ${successCount} partner(s) (${errors.length} failed)`
  : `Calculated rankings for ${successCount} partner(s)`,
```

Either is acceptable, but the design must choose one and document it.

---

## Verified Assumptions

The following design claims were checked against the actual source files:

| Claim | File checked | Result |
|-------|-------------|--------|
| `RenewalHistory` has no `schoolYear` field | `backend/models/RenewalHistory.js` | **Correct.** No `schoolYear` field present. `dateConducted`, `dateSigned`, and `createdAt` (via timestamps) are the available date fields. |
| `Event` has no `activityType` field (Assumption A) | `backend/models/Event.js` | **Correct.** The Event schema contains `eventName`, `status`, `collaborators`, `startDate`, `endDate`, `participants`, `notes`, `createdBy`. No `activityType`. |
| `Applicant` has `partnerInstitution`, `schoolYear`, `activityEndDate`, `activityStartDate`, `submittedDate`, `status` fields | `backend/models/Applicant.js` | **Correct.** All fields present with the correct types. |
| `ParticipationHistory` has `partnerInstitution`, `schoolYear`, `activityEndDate`, `activityStartDate`, `status` fields | `backend/models/ParticipationHistory.js` | **Correct.** All fields present. |
| `ChedActivity` has `relatedPartners[].partner`, `status` (`"Approved"` / `"Submitted"`), `dateApproved`, `dateSubmitted` | `backend/models/ChedActivity.js` | **Correct.** All fields match. Status enum includes `'Submitted'` and `'Approved'`. |
| `ActivityLog` schema has `action`, `description`, `performedBy`, `performedByName`, `relatedTo`, `category` fields; `category` enum includes `'Other'` | `backend/models/ActivityLog.js` | **Correct.** All fields present. `'Other'` is in the enum. |
| `protect`, `adminOnly`, `staffOrAdmin` middleware exists | `backend/middleware/auth.js` | **Correct.** All three are exported from `auth.js`. |
| Shared `api` axios instance has `timeout: 10000` | `frontend/src/api/axios.js` | **Correct.** `axios.create({ baseURL, timeout: 10000 })`. Per-call override with `{ timeout: 120000 }` is the correct pattern to use for the calculate call. |
| `useDebounce` hook exists | `frontend/src/hooks/useDebounce.js` | **Correct.** Present and used in multiple existing pages. |
| `LeaderboardOutlinedIcon`, `EmojiEventsOutlinedIcon`, `SettingsOutlinedIcon` are available in the installed MUI icons version | `frontend/node_modules/@mui/icons-material/` | **Correct.** All three `.js` files are present in the installed `@mui/icons-material@5.15.11` package. |
| `.modal-overlay` and `.modal` are globally defined in `index.css` | `frontend/src/index.css` | **Correct.** Both classes are defined in `index.css` and are globally available. `.modal-box` does not exist (it was removed in the previous revision). |
| `.filter-row`, `.filter-row select`, `.filter-search` are only in `Partners.css`, not `index.css` | `frontend/src/index.css`, `frontend/src/pages/Partners.css` | **Correct.** These classes exist only in `Partners.css`. The design correctly redeclares them in `Ranking.css`. |
| `RenewalHistory.entryType` enum contains `'Event/Activity'` and `'Renewal'` | `backend/models/RenewalHistory.js` | **Correct.** Enum is `['Renewal', 'Event/Activity']`. |
| `server.js` currently ends with `await seedAdmin()` before the `listen()` call | `backend/server.js` | **Correct.** The `.then()` block calls `await seedAdmin()`. The design's addition of `seedRankingConfig` after it is a valid placement. |
| `Sidebar.jsx` uses a `navItems` array with a `visibleNavItems` filter | `frontend/src/components/Sidebar.jsx` | **Correct.** The array and filter are present. Adding a Rankings entry with no path-specific visibility filter will make it visible to all roles, as intended. |
| `App.jsx` uses a `<Route path="partnerhistory" ...>` as the last partner-related route inside the Layout | `frontend/src/App.jsx` | **Correct.** The proposed insertion point after `partnerhistory` is valid. |

---

## Unverified / Wrong Assumptions

| Claim | Issue |
|-------|-------|
| Criterion 5 seeded boundaries (0–30→5, 31–90→4, …) | **Wrong.** See Finding 1. The seeded boundaries contradict the requirements and fail AC-11. |
| "count-based criteria (1–4)" all use the same `{1→1, 2–3→2, 4–6→3, 7–9→4, 10+→5}` ranges | **Wrong for Criterion 4.** See Finding 3. Criterion 4 counts distinct school years, which map one-to-one with ratings. The activity-count ranges make ratings 3–5 unreachable within the default 3-year window. |
| `RankingConfig` schema field is `thresholds`; requirements field is `ratingThresholds` | **Conflict.** See Finding 2. The schema definition and the requirements name this field differently, creating an inconsistency that will produce incorrect validation behavior and confuse AC-6. |
| `Assumption A`: the `Event` model has no `activityType` field | **Confirmed correct** (as above), but note that `RenewalHistory` *does* have an `activityType` field (a separate enum for the type of activity logged). The design's Criterion 1 query filters `RenewalHistory` by `entryType: 'Event/Activity'`, not `activityType`, which is correct. |
| `Applicant` Criterion 2 query uses `$or: [{ activityEndDate: ... }, { submittedDate: ... }]` as a fallback | **Partially unverified / ambiguous.** The requirements say "use `submittedDate` as fallback if `activityEndDate` is null." The design's `$or` will include a document if *either* date is in-period, which counts a document even if `activityEndDate` is in-period but `submittedDate` is out-of-period. This over-counts relative to the requirements' intent of using `submittedDate` only when `activityEndDate` is absent. This is not a blocking issue given the stated assumption D (double-counting is a known and accepted limitation), but the query semantics differ from the written requirement. |

---

## Verdict

| Severity | Count |
|----------|-------|
| HIGH     | 3     |
| MEDIUM   | 3     |
| NIT      | 1     |

**CHANGES_REQUESTED.** There are 3 HIGH and 3 MEDIUM findings. All three HIGH findings directly break acceptance criteria (AC-11 fails with the seeded thresholds; AC-6 and schema-engine consistency fail with the field name mismatch; Criterion 4 ratings 3–5 are unreachable with the wrong seed). These must be resolved before implementation begins.
