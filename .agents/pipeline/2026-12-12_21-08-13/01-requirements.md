# Requirements: Partner Engagement and Activeness Ranking System

**Project:** SMUnite — revamp branch  
**Date:** 2026-12-12  
**Status:** Revised after design review (all HIGH and MEDIUM findings addressed)  
**Supersedes:** `.agents/pipeline/2026-12-12_20-37-04/01-requirements.md`

---

## Summary

Add a Partner Engagement and Activeness Ranking System to SMUnite that evaluates each partner institution's level of collaboration and engagement using data already stored in the system (Events, Applicants/ParticipationHistory, ChedActivities, and RenewalHistory). The system produces a numerical score (1.00–5.00) and a classification label (Highly Active → Inactive) for each partner, based on a configurable set of weighted criteria. Admin users can review system-suggested ratings, override them with a justified manual rating, and configure the scoring framework. All roles can view the results. No existing models, routes, or pages are modified.

---

## Functional Requirements

### FR-1 · RankingConfig Model

**FR-1.1** Create a new Mongoose model `RankingConfig` that holds exactly one global document in the database.

**FR-1.2** The model must store:
- `criteria`: array of objects, each containing `name` (String), `description` (String), `weight` (Number, 0–1), `ratingDescriptions` (object with keys `"1"` through `"5"`, each a String), and `ratingThresholds` (Mixed — the threshold format differs per criterion type; count-based criteria use numeric breakpoints, days-based criteria use day-boundary keys).
- `classificationTiers`: array of objects, each containing `label` (String), `minScore` (Number), `maxScore` (Number).
- `evaluationPeriodYears`: Number (default 3; must be a positive integer ≥ 1).
- `updatedBy`: ObjectId → User.
- `updatedAt`: Date.

**FR-1.3** On server startup (after MongoDB connects), the seeder must check whether any `RankingConfig` document exists before writing. If a document already exists, the seeder must skip without modifying it. This check-before-insert must be idempotent: running the server multiple times must never produce duplicate config documents or overwrite admin-configured settings.

**FR-1.4** If no `RankingConfig` document exists, seed one with the following defaults:

Criteria seed:

| # | Name | Weight | Rating Thresholds |
|---|------|--------|-------------------|
| 1 | Collaboration Activities | 0.30 | count=0 → N/A, 1 → 1, 2 → 2, 4 → 3, 7 → 4, 10 → 5 |
| 2 | Student and Faculty Mobility | 0.25 | count=0 → N/A, 1 → 1, 2 → 2, 4 → 3, 7 → 4, 10 → 5 |
| 3 | Joint Academic and Research Engagement | 0.20 | count=0 → N/A, 1 → 1, 2 → 2, 4 → 3, 7 → 4, 10 → 5 |
| 4 | Partnership Continuity | 0.15 | years=0 → N/A, 1 → 1, 2 → 2, 3 → 3, 4 → 4, 5 → 5 |
| 5 | Recent Engagement | 0.10 | 0 days → 5, 91 days → 4, 181 days → 3, 366 days → 2, 731 days → 1, no activity → N/A |

For count-based criteria (1–4): the threshold key is the **minimum** count that earns that rating. The engine assigns the rating of the **largest key whose value is ≤ the actual count**. The special key `"0"` with value `"NA"` means zero records → N/A.

For days-based criteria (5): the threshold key is the **minimum** elapsed-day value that earns that rating. The engine assigns the rating of the **largest key whose value is ≤ `daysSinceLast`**. For example, with keys `[0, 91, 181, 366, 731]` and `daysSinceLast = 100`: the largest key ≤ 100 is 91, so the rating is 4. MORE days since last activity = LOWER rating. The `"noActivity"` key signals N/A when no collaboration record exists.

Classification tiers seed:

| Label | Min Score | Max Score |
|-------|-----------|-----------|
| Highly Active | 4.50 | 5.00 |
| Active | 3.50 | 4.49 |
| Moderately Active | 2.50 | 3.49 |
| Low Activity | 1.50 | 2.49 |
| Inactive | 1.00 | 1.49 |

---

### FR-2 · PartnerEvaluation Model

**FR-2.1** Create a new Mongoose model `PartnerEvaluation` that records one evaluation result per partner per evaluation run.

**FR-2.2** The model must store:
- `partner`: ObjectId → Partner (required; must have a single-field index on this field for per-partner lookup performance; a compound index `{ partner: 1, evaluatedAt: -1 }` must also be defined for latest-evaluation queries).
- `evaluationPeriod`: sub-document with `startDate` (Date) and `endDate` (Date).
- `criteriaRatings`: array of objects, each containing:
  - `criteriaName`: String
  - `systemSuggestedRating`: Number (1–5) or null — what the engine computed before any manual override
  - `rating`: Number (1–5) or null — the final stored value (may differ from `systemSuggestedRating` after a manual override)
  - `isNA`: Boolean
  - `weightUsed`: Number (the configured weight for this criterion)
  - `effectiveWeight`: Number (the redistributed weight after N/A exclusions)
  - `weightedScore`: Number or null
  - `supportingRecords`: array of `{ recordType: String, recordId: ObjectId, description: String }`
  - `manualNote`: String (optional, per-criterion override justification text)
- `totalScore`: Number (raw, full-precision floating-point; not pre-rounded) or null
- `classification`: String
- `lastCollaborationDate`: Date or null
- `completedActivityCount`: Number
- `evaluatedBy`: ObjectId → User
- `evaluatedAt`: Date
- `adjustmentReason`: String (required when `isManualOverride = true`)
- `rankingConfigSnapshot`: Mixed (copy of `RankingConfig` at time of evaluation)
- `isManualOverride`: Boolean (true if any criterion's `rating` differs from `systemSuggestedRating`)

**FR-2.3** `totalScore` must be stored as a raw Number in MongoDB — not pre-formatted with `toFixed(2)`. Display rounding to 2 decimal places is applied only in the frontend. This preserves sort accuracy and comparison precision.

---

### FR-3 · Data Queries for System-Suggested Ratings

The system must derive a suggested rating for each criterion by querying existing collections. All queries scope to the evaluation period window (rolling N years from the calculation date, where N = `RankingConfig.evaluationPeriodYears`).

**FR-3.1 Collaboration Activities (weight 0.30)**  
Count `Event` documents where `collaborators[].partner` equals the partner's `_id`, `status` is `"Completed"`, and `endDate` falls within the evaluation period. Also count `RenewalHistory` documents where `partner` equals the partner's `_id`, `entryType` is `"Event/Activity"`, and `dateConducted` falls within the evaluation period. Sum both counts. Apply configured thresholds.

**FR-3.2 Student and Faculty Mobility (weight 0.25)**  
Count `Applicant` documents where `partnerInstitution` equals the partner's `_id`, `status` is `"Accepted"`, and `activityEndDate` (or `submittedDate` as fallback if `activityEndDate` is null) falls within the evaluation period. Also count `ParticipationHistory` documents where `partnerInstitution` equals the partner's `_id`, `status` is `"Accepted"`, and `activityEndDate` (or `activityStartDate` as fallback) falls within the evaluation period. Sum both counts. Apply configured thresholds.

**FR-3.3 Joint Academic and Research Engagement (weight 0.20)**  
Count `ChedActivity` documents where `relatedPartners[].partner` equals the partner's `_id`, `status` is `"Approved"` or `"Submitted"`, and `dateApproved` or `dateSubmitted` (whichever is present) falls within the evaluation period. Apply configured thresholds.

> **Assumption A (confirmed):** The `Event` model has no `activityType` field. Criterion 3 uses ChedActivity records only.

**FR-3.4 Partnership Continuity (weight 0.15)**  
Count distinct school year values derived from records linked to this partner within the evaluation period. The school year is derived from each record's date using the Philippine academic year convention (June–May boundary): a date in June or later belongs to the school year starting in that calendar year (e.g., August 2023 → `"2023–2024"`); a date in January through May belongs to the school year starting the prior calendar year (e.g., March 2024 → `"2023–2024"`). Apply this derivation consistently across all three source collections:

- `RenewalHistory` where `partner` equals the partner's `_id` and `dateConducted` or `dateSigned` (or `createdAt` as final fallback) falls within the evaluation period: derive the school year from `dateConducted` (preferred), then `dateSigned`, then `createdAt`. **`RenewalHistory` has no `schoolYear` field; the school year must always be derived from date fields using the formula above.**
- `ParticipationHistory` where `partnerInstitution` equals the partner's `_id` and `activityEndDate` or `activityStartDate` falls within the evaluation period: use the `schoolYear` field if present; otherwise derive from date.
- `Applicant` where `partnerInstitution` equals the partner's `_id`, `status` is `"Accepted"`, and the relevant date falls within the evaluation period: use the `schoolYear` field if present; otherwise derive from date.

Merge all resulting school year strings into a deduplicated set, discard nulls/empty strings, and count the set size. Apply configured thresholds.

**FR-3.5 Recent Engagement (weight 0.10)**  
Find the most recent date across all completed/accepted records linked to this partner within the evaluation period (Events, RenewalHistory, Applicants, ParticipationHistory). Compute days elapsed from that date to today using integer division (floor). Apply configured thresholds using the **largest key ≤ daysSinceLast** algorithm: MORE days elapsed = LOWER rating. If no records exist within the period, the suggested rating is N/A.

The correct threshold mapping is:
- 0–90 days → rating 5 (Excellent)
- 91–180 days → rating 4 (Very Good)
- 181–365 days → rating 3 (Good)
- 366–730 days → rating 2 (Fair)
- 731+ days → rating 1 (Poor)
- No activity → N/A

---

### FR-4 · Score Calculation Rules

**FR-4.1** The final score is computed as:
```
Partner Score = Σ (criterionRating[i] × effectiveWeight[i])  for all i where isNA = false
```

**FR-4.2** When one or more criteria are marked N/A, redistribute the NA criteria weights proportionally among the rated criteria so that the sum of `effectiveWeight` values across all non-NA criteria equals exactly 1.0.

**FR-4.3** If the total weight of N/A criteria exceeds 50% of total configured weight, mark the partner as `"Not Yet Evaluated"` with `totalScore = null`.

**FR-4.4** Partners with zero supporting records across all criteria receive `classification = "Not Yet Evaluated"` and `totalScore = null`.

**FR-4.5** Cancelled events (`status = "Cancelled"`) are excluded from all criterion queries. Planned and ongoing events (`status = "Upcoming"` or `"Ongoing"`) are also excluded. Only `status = "Completed"` events are counted.

**FR-4.6** `totalScore` is stored as a raw Number. The frontend displays it rounded to 2 decimal places using `toFixed(2)`.

**FR-4.7** Partners with the same `totalScore` are assigned equal rank positions. Ranking is dense (no skipped positions for ties).

**FR-4.8** The score is capped at 5.00 and floored at 1.00 by the calculation engine as a floating-point guard.

---

### FR-5 · API Endpoints

All endpoints use the prefix `/api/ranking`. All require a valid JWT (`protect` middleware). A new route file `backend/routes/ranking.js` is created and registered in `server.js`. No existing route files are modified.

**Route registration order inside `ranking.js`** must place all static-path routes before parameterized routes to prevent Express from matching `"stats"` or `"config"` as `:partnerId`:
1. `GET /config`
2. `PUT /config`
3. `GET /`
4. `GET /stats`
5. `POST /calculate`
6. `GET /:partnerId`
7. `PUT /:partnerId`
8. `GET /:partnerId/history`

**FR-5.1 `GET /api/ranking/config`** (all authenticated roles)  
Returns the current `RankingConfig` document.

**FR-5.2 `PUT /api/ranking/config`** (admin only)  
Validates that:
- The sum of all `criteria[].weight` values equals 1.0 (tolerance ±0.001). Rejects with HTTP 422 if not.
- `classificationTiers` have no overlapping ranges and no gaps between adjacent tiers. Rejects with HTTP 422 describing the specific overlap or gap.
- Each `criteria[].ratingThresholds` value is a well-formed object (non-null, at minimum one numeric key). Rejects with HTTP 422 if malformed.
- `evaluationPeriodYears` is a positive integer ≥ 1 if provided. Rejects with HTTP 422 if not.

Saves using `findOneAndUpdate({}, payload, { upsert: true, new: true })` to preserve the singleton. Returns the updated config. Logs an `ActivityLog` entry (`action = "Ranking Config Updated"`, including `performedBy`, `performedByName`, `description`, and `category = "Other"`).

**FR-5.3 `GET /api/ranking`** (all authenticated roles)  
Returns all partners with their latest `PartnerEvaluation` or `classification = "Not Yet Evaluated"` if none exists. Supports query parameters: `search` (partial match on `institutionName`, case-insensitive), `classification` (exact match), `country` (exact match), `sort` (`"score_desc"` default, `"score_asc"`, `"name_asc"`, `"name_desc"`). Evaluated partners sort first; Not-Yet-Evaluated partners append at the end regardless of sort order.

**FR-5.4 `GET /api/ranking/stats`** (all authenticated roles)  
Returns counts of partners grouped by classification label, including `"Not Yet Evaluated"`. All counts must sum to the total partner count.

**FR-5.5 `POST /api/ranking/calculate`** (admin or staff)  
Calculates/recalculates rankings. Accepts an optional body `{ partnerId }` for single-partner calculation; omitting it calculates for all partners. For each partner: runs FR-3 queries, derives suggested ratings, computes score per FR-4, creates a new `PartnerEvaluation` document. Returns `{ calculated: N, errors: [] }`. Single-partner errors are non-fatal and collected in `errors[]`. Logs one `ActivityLog` entry with `action = "Rankings Calculated"`, `description = "Calculated rankings for N partner(s)"`, `performedBy`, `performedByName`, and `category = "Other"`. The endpoint runs synchronously; the frontend must call it with a 120-second timeout (not the shared 10-second default).

**FR-5.6 `GET /api/ranking/:partnerId`** (all authenticated roles)  
Returns the most recent `PartnerEvaluation` for the given partner with full criterion breakdown. If none exists, returns HTTP 200 with `{ classification: "Not Yet Evaluated", totalScore: null }`. Invalid ObjectId returns HTTP 400.

**FR-5.7 `PUT /api/ranking/:partnerId`** (admin or staff)  
Accepts manual criterion overrides. Required: `criteriaRatings` array and a non-empty `adjustmentReason` string. If `adjustmentReason` is missing or empty, returns HTTP 422. If no evaluation exists, returns HTTP 404. Applies overrides to the latest evaluation, recomputes score, sets `isManualOverride = true`, saves. Logs `ActivityLog` with `action = "Partner Evaluation Updated"`, `relatedTo = institutionName`, `performedBy`, `performedByName`, and `category = "Other"`.

**FR-5.8 `GET /api/ranking/:partnerId/history`** (all authenticated roles)  
Returns all `PartnerEvaluation` documents for the partner, sorted by `evaluatedAt` descending. Returns `[]` if none exist.

---

### FR-6 · Frontend — Ranking Page

**FR-6.1** Create `frontend/src/pages/Ranking.jsx` and `frontend/src/pages/Ranking.css`. `Ranking.css` must define all classes the page needs that exist only in `Partners.css` (not `index.css`) — specifically `.filter-row`, `.filter-row select`, and `.filter-search`. Classes already in `index.css` (`.card`, `.table-wrapper`, `.modal-overlay`, `.modal`, `.form-group`, `.btn-primary`, `.btn-outline`, etc.) need not be redeclared.

**FR-6.2** Register the route `/ranking` in `App.jsx` as a child of the Layout route (all authenticated roles access it; no `RoleRoute` wrapper needed).

**FR-6.3** Add a sidebar entry labeled `"Rankings"` using `LeaderboardOutlinedIcon`, positioned after the `Partners` entry in `Sidebar.jsx`. Visible to all authenticated roles.

**FR-6.4** The page displays a ranking list with columns: rank number, institution name, country, score (displayed `toFixed(2)` or `"—"` for Not Yet Evaluated), classification badge (color-coded per tier), last collaboration date, completed activity count, evaluation period.

**FR-6.5** Above the table: search input (institution name), classification filter dropdown, country filter dropdown, sort control, and a `"Recalculate Rankings"` button (admin and staff only) that calls `POST /api/ranking/calculate` **with a 120-second axios timeout** (`{ timeout: 120000 }`) overriding the shared instance default of 10 seconds.

**FR-6.6** A settings icon (admin only) opens the **Ranking Config Panel** (FR-7) as a modal.

**FR-6.7** Clicking a row opens the **Partner Evaluation Detail Panel** (FR-8).

**FR-6.8** Not-Yet-Evaluated partners appear below all evaluated partners regardless of sort order.

**FR-6.9** The page handles loading, error, and empty states explicitly:
- Loading state: spinner or skeleton while fetching.
- Error state: inline error message below the page header.
- **Empty state (no evaluations exist yet):** display a clear message (e.g., "No rankings calculated yet") and a prominent `"Run First Calculation"` call-to-action button (visible to admin and staff, calls the same calculate endpoint). Viewer-role users in the empty state see a message indicating rankings have not been run yet.

**FR-6.10** The detail modal must use the CSS class `.modal` (not `.modal-box`, which does not exist in `index.css`). The correct pattern is `.modal-overlay` → `.modal`, matching `Partners.jsx`.

---

### FR-7 · Ranking Config Panel (admin only)

**FR-7.1** Accessible via a `SettingsOutlinedIcon` on the Ranking page. Renders as a modal.

**FR-7.2** Displays all criteria with editable name, description, weight (%), rating descriptions, and rating thresholds. Live weight-sum indicator shows the current total. The save button is disabled unless the total equals exactly 100% (±0.1 tolerance for display purposes).

**FR-7.3** Displays editable classification tiers (label, min score, max score).

**FR-7.4** Displays editable evaluation period years (number input).

**FR-7.5** On save, calls `PUT /api/ranking/config`. Displays inline errors on 422. On success, closes the panel and refreshes config in state.

---

### FR-8 · Partner Evaluation Detail Panel

**FR-8.1** Opens as a modal overlay when a ranking row is clicked.

**FR-8.2** Displays partner institution name, country, evaluation period, last evaluated by/at, final score, and classification badge.

**FR-8.3** A per-criterion breakdown table: criterion name, weight, system-suggested rating, final rating (the stored rating), weighted score, N/A toggle, and supporting records list.

**FR-8.4** For admin and staff: each criterion row's rating is editable. An overall adjustment reason field appears and is required when any rating has changed from the system-suggested value.

**FR-8.5** A `"Save Overrides"` button (admin and staff only) is enabled only when at least one rating has been changed and the adjustment reason is non-empty. Calls `PUT /api/ranking/:partnerId`.

**FR-8.6** A section or link shows evaluation history from `GET /api/ranking/:partnerId/history`.

---

### FR-9 · Activity Log Integration

All three `ActivityLog` entries must include `performedBy` (user `_id`), `performedByName` (user name), and `description` fields — consistent with how existing routes (`partners.js`, `events.js`) create log entries. Omitting these fields produces log entries with no attribution, visible as blank rows in the Activity Logs page.

**FR-9.1** `POST /api/ranking/calculate` logs:
- `action`: `"Rankings Calculated"`
- `description`: `"Calculated rankings for N partner(s)"`
- `performedBy`: `req.user._id`
- `performedByName`: `req.user.name`
- `category`: `"Other"`

**FR-9.2** `PUT /api/ranking/config` logs:
- `action`: `"Ranking Config Updated"`
- `description`: `"Ranking configuration updated"`
- `performedBy`: `req.user._id`
- `performedByName`: `req.user.name`
- `category`: `"Other"`

**FR-9.3** `PUT /api/ranking/:partnerId` logs:
- `action`: `"Partner Evaluation Updated"`
- `description`: `"Manual override applied for [institutionName]"`
- `performedBy`: `req.user._id`
- `performedByName`: `req.user.name`
- `relatedTo`: the partner's `institutionName`
- `category`: `"Other"`

---

### FR-10 · Safeguards and Non-Modification Constraints

**FR-10.1** These files must not be modified: all existing Mongoose model files (`Partner.js`, `Applicant.js`, `Event.js`, `ChedActivity.js`, `RenewalHistory.js`, `ParticipationHistory.js`, `ActivityLog.js`, `ApplicationForm.js`, `Document.js`, `Membership.js`, `User.js`).

**FR-10.2** These route files must not be modified: all existing route files under `backend/routes/`.

**FR-10.3** All existing frontend page files under `frontend/src/pages/` must not be modified.

**FR-10.4** `Sidebar.jsx` and `App.jsx` are modified only by addition (new entry and new route). No existing entries or routes are removed or reordered.

**FR-10.5** `server.js` is modified only to mount the new `/api/ranking` route and call `seedRankingConfig()`. No existing lines are changed.

---

## Non-Functional Requirements

**NFR-1 · Performance:** `POST /api/ranking/calculate` must complete within 30 seconds for up to 200 partner records when run on the server. The frontend must call this endpoint with a 120-second axios timeout to avoid client-side abort before the server responds. The `PartnerEvaluation` model must define indexes on `partner` and `{ partner, evaluatedAt }`.

**NFR-2 · Correctness:** Score redistribution when N/A criteria are present is deterministic. The same input always produces the same output. Floating-point arithmetic must not cause the score to exceed 5.00 or fall below 1.00 for a fully rated partner.

**NFR-3 · Consistency:** The classification assigned must always match the tier from the config snapshot stored in that evaluation. Tier range gaps or overlaps are detected on `PUT /api/ranking/config` and rejected with HTTP 422.

**NFR-4 · Security:** `PUT /api/ranking/config` is restricted to `adminOnly`. `POST /api/ranking/calculate` and `PUT /api/ranking/:partnerId` use `staffOrAdmin`. All GET endpoints use `protect`.

**NFR-5 · Data integrity:** Recalculating creates new `PartnerEvaluation` documents and does not overwrite prior evaluations. History is preserved and queryable.

**NFR-6 · UI consistency:** The Ranking page, config panel, and detail panel use the same card, badge, table, modal, and button patterns as `Partners.jsx` and `Reports.jsx`. Classification badge colors:

| Classification | Text color | Background |
|---|---|---|
| Highly Active | `#16a34a` | `#dcfce7` |
| Active | `#2563eb` | `#dbeafe` |
| Moderately Active | `#d97706` | `#fef3c7` |
| Low Activity | `#ea580c` | `#ffedd5` |
| Inactive | `#dc2626` | `#fee2e2` |
| Not Yet Evaluated | `#6b7280` | `#f3f4f6` |

---

## Acceptance Criteria

**AC-1:** `GET /api/ranking/config` returns HTTP 200 with a JSON body containing `criteria` (5 items), `classificationTiers` (5 items), and `evaluationPeriodYears = 3` after a fresh database seed.

**AC-2:** Starting the server twice against the same database does not create a second `RankingConfig` document. `db.rankingconfigs.countDocuments()` returns 1 after any number of restarts.

**AC-3:** `PUT /api/ranking/config` with `criteria[].weight` summing to 0.95 returns HTTP 422 and does not modify the stored config.

**AC-4:** `PUT /api/ranking/config` with `criteria[].weight` summing to 1.00 (±0.001) returns HTTP 200, updates the config, and creates an `ActivityLog` entry that includes non-null `performedBy` and `performedByName`.

**AC-5:** `PUT /api/ranking/config` with `evaluationPeriodYears = 0` returns HTTP 422.

**AC-6:** `PUT /api/ranking/config` with a malformed `ratingThresholds` value (null or non-object) on any criterion returns HTTP 422.

**AC-7:** `POST /api/ranking/calculate` returns HTTP 200 with `{ calculated: N }` and creates one `PartnerEvaluation` document per partner. Partners with no linked records receive `classification = "Not Yet Evaluated"` and `totalScore = null`.

**AC-8:** A `PartnerEvaluation` where all criteria are rated has `totalScore` between 1.00 and 5.00 (inclusive), stored as a raw Number (not a string), and a `classification` matching the correct tier.

**AC-9:** A `PartnerEvaluation` where one criterion is N/A has the remaining criteria's `effectiveWeight` values summing to exactly 1.0, and `totalScore` is computed without the N/A criterion.

**AC-10:** A `PartnerEvaluation` where criteria representing more than 50% of total weight are N/A has `totalScore = null` and `classification = "Not Yet Evaluated"`.

**AC-11:** A partner whose last collaboration was 60 days ago receives a Recent Engagement rating of 5. A partner whose last collaboration was 200 days ago receives a rating of 3. A partner whose last collaboration was 800 days ago receives a rating of 1. (Verifies the correct threshold direction: more days = lower rating.)

**AC-12:** `GET /api/ranking` with `?classification=Active` returns only partners whose latest evaluation has `classification = "Active"`. Not-Yet-Evaluated partners appear after all evaluated partners in every sort order.

**AC-13:** `GET /api/ranking/stats` returns one key per classification label (including `"Not Yet Evaluated"`), and all counts sum to the total number of partners.

**AC-14:** `PUT /api/ranking/:partnerId` with a changed rating but no `adjustmentReason` returns HTTP 422.

**AC-15:** `PUT /api/ranking/:partnerId` with a valid override saves the updated `PartnerEvaluation`, sets `isManualOverride = true`, and creates an `ActivityLog` entry with non-null `performedBy` and `performedByName` and `relatedTo` equal to the partner's `institutionName`.

**AC-16:** `GET /api/ranking/:partnerId/history` returns multiple documents after the partner has been through two separate calculation runs.

**AC-17:** Cancelled events (`status = "Cancelled"`) are not included in any criterion count. A test partner with only cancelled events receives `classification = "Not Yet Evaluated"`.

**AC-18:** The `/ranking` route renders in the browser without a JavaScript error. The ranking table is visible. The sidebar entry labeled "Rankings" is present.

**AC-19:** When no evaluations have been run yet, the `/ranking` page shows a visible empty-state message and a "Run First Calculation" button (for admin/staff). A viewer in the same state sees a message that rankings have not been run, with no button.

**AC-20:** A viewer-role user can access `/ranking` and view the list, but sees no "Recalculate Rankings" button and cannot save rating overrides.

**AC-21:** An admin-role user can open the config panel, edit a weight, see the total-weight indicator update in real time, and save the config successfully.

**AC-22:** The "Recalculate Rankings" button does not show a client-side timeout error for a calculation that takes up to 30 seconds on the server.

**AC-23:** All existing routes (`/api/partners`, `/api/applicants`, `/api/events`, etc.) return HTTP 200 for valid requests after the ranking feature is added.

**AC-24:** All existing frontend pages render without errors after the sidebar and router changes.

**AC-25:** Two partners with the same `totalScore` receive the same rank number (dense ranking).

**AC-26:** `GET /api/ranking/stats` and `GET /api/ranking/config` return expected results, confirming they are not shadowed by the `/:partnerId` handler.

---

## Out of Scope

- Real-time automatic recalculation when partner records change.
- Background job queuing or webhook-triggered recalculation.
- Exporting the ranking list to CSV or PDF.
- Public or unauthenticated access to ranking data.
- Adding `activityType` tags to Events (Criterion 3 uses ChedActivity only).
- Per-partner evaluation period overrides.
- Email or in-app notifications triggered by classification changes.
- Pagination on `GET /api/ranking`.
- Extending the `ActivityLog.category` enum (all ranking log entries use the existing `"Other"` value).

---

## Assumptions

**A (confirmed by review):** The `Event` model has no `activityType` field. Criterion 3 (Joint Academic and Research Engagement) uses `ChedActivity` records only.

**B:** Synchronous bulk calculation is acceptable for the expected partner volume (tens to low hundreds). The backend calculation runs serially in a `for...of` loop to avoid overwhelming MongoDB connection pooling.

**C:** Only `RenewalHistory` entries with `entryType = "Event/Activity"` contribute to Criterion 1. Renewal-type entries (`entryType = "Renewal"`) are excluded.

**D:** `ParticipationHistory` and `Applicant` records are counted independently for Criterion 2. Potential double-counting of the same person across both collections is a known data model limitation; the system counts both but notes it in the supporting-records list.

**E (corrected by review Finding 1):** `RenewalHistory` has no `schoolYear` field. The school year for Criterion 4 is **always derived** from date fields (`dateConducted`, `dateSigned`, or `createdAt`) using the Philippine academic year boundary (June–May). The derived format is `"YYYY–YYYY"` (e.g., `"2023–2024"`), matching the format stored in `Applicant.schoolYear` and `ParticipationHistory.schoolYear`. If the stored format in those collections differs, the distinct count may undercount years; this is a data quality issue outside this feature's scope.

**F:** The `ActivityLog` model's `category` enum is not modified. All ranking log entries use `category = "Other"`. All entries must include `performedBy`, `performedByName`, and `description` to avoid blank rows in the Activity Logs page.

**G:** `PartnerEvaluation.evaluatedBy` is set to the user who triggered the most recent action (the user who ran calculate, or the user who submitted a manual override).

---

## Design Review Findings — Resolution Log

This revision addresses all findings from the design review dated 2026-12-12.

| Finding | Severity | Resolution |
|---------|----------|------------|
| 1 — RenewalHistory has no `schoolYear` field | HIGH | FR-3.4 now explicitly states that `RenewalHistory` has no `schoolYear` field and requires school year derivation from date fields using the June–May boundary. The derivation formula and fallback chain (`dateConducted` → `dateSigned` → `createdAt`) are specified. Assumption E updated accordingly. |
| 2 — Recent Engagement threshold algorithm has inverted logic | HIGH | FR-1.4 and FR-3.5 now specify the correct algorithm: **largest key ≤ daysSinceLast**, with the explicit statement that MORE days = LOWER rating. AC-11 tests three specific day values to verify the direction. |
| 3 — Frontend axios instance 10-second timeout will abort the calculate call | HIGH | FR-5.5 and FR-6.5 now require the calculate endpoint call to use a 120-second axios timeout (`{ timeout: 120000 }`). AC-22 verifies no client-side timeout for a 30-second calculation. |
| 4 — RankingConfig seed must be idempotent | MEDIUM | FR-1.3 now explicitly requires a check-before-insert: if any document exists, skip seeding. AC-2 verifies idempotency. |
| 5 — Per-criterion ratingThresholds must be validated on PUT /config | MEDIUM | FR-5.2 now requires threshold array well-formedness validation and returns HTTP 422 on malformed thresholds. AC-6 verifies this. |
| 6 — PartnerEvaluation needs index on `partner` field | MEDIUM | FR-2.2 now explicitly requires a single-field index on `partner` and a compound index on `{ partner, evaluatedAt }`. |
| 7 — Frontend must handle empty state gracefully | MEDIUM | FR-6.9 now specifies the empty state behavior: a message plus a "Run First Calculation" CTA button for admin/staff; a read-only message for viewers. AC-19 verifies this. |
| 8 — ActivityLog entries omit `performedBy`, `performedByName`, `description` | NIT | FR-9 now explicitly requires all three fields on every log entry, with the specific field values listed for each of the three endpoints. AC-4 and AC-15 verify non-null attribution. |
