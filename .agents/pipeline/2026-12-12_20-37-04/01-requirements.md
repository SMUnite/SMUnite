# Requirements: Partner Engagement and Activeness Ranking System

**Project:** SMUnite — revamp branch  
**Date:** 2026-12-12  
**Status:** Draft for design review

---

## Summary

Add a Partner Engagement and Activeness Ranking System to SMUnite that evaluates each partner institution's level of collaboration and engagement using data already stored in the system (Events, Applicants/ParticipationHistory, ChedActivities, and RenewalHistory). The system produces a numerical score (1.00–5.00) and a classification label (Highly Active → Inactive) for each partner, based on a configurable set of weighted criteria. Admin users can review system-suggested ratings, override them with a justified manual rating, and configure the scoring framework. All roles can view the results. No existing models, routes, or pages are modified.

---

## Functional Requirements

### FR-1 · RankingConfig Model

**FR-1.1** Create a new Mongoose model `RankingConfig` that holds exactly one global document in the database.

**FR-1.2** The model must store:
- `criteria`: array of objects, each containing `name` (String), `description` (String), `weight` (Number, 0–1), `ratingDescriptions` (object with keys `"1"` through `"5"`, each a String), and `ratingThresholds` (object defining count-based breakpoints that map a raw data count to a 1–5 rating — e.g., `{ "0": "NA", "1": 1, "2": 2, "4": 3, "7": 4, "10": 5 }`).
- `classificationTiers`: array of objects, each containing `label` (String), `minScore` (Number), `maxScore` (Number).
- `evaluationPeriodYears`: Number (default 3).
- `updatedBy`: ObjectId → User.
- `updatedAt`: Date.

**FR-1.3** On server startup (after MongoDB connects), if no `RankingConfig` document exists, seed one with the following defaults:

Criteria seed:

| # | Name | Weight | Rating Thresholds (count → rating) |
|---|------|--------|-------------------------------------|
| 1 | Collaboration Activities | 0.30 | 0=N/A, 1=1, 2–3=2, 4–6=3, 7–9=4, 10+=5 |
| 2 | Student and Faculty Mobility | 0.25 | 0=N/A, 1=1, 2–3=2, 4–6=3, 7–9=4, 10+=5 |
| 3 | Joint Academic and Research Engagement | 0.20 | 0=N/A, 1=1, 2–3=2, 4–6=3, 7–9=4, 10+=5 |
| 4 | Partnership Continuity | 0.15 | 0=N/A, 1=1, 2=2, 3=3, 4=4, 5+=5 |
| 5 | Recent Engagement | 0.10 | (days since last activity: 0–90=5, 91–180=4, 181–365=3, 366–730=2, 731+=1, no activity=N/A) |

Classification tiers seed:

| Label | Min Score | Max Score |
|-------|-----------|-----------|
| Highly Active | 4.50 | 5.00 |
| Active | 3.50 | 4.49 |
| Moderately Active | 2.50 | 3.49 |
| Low Activity | 1.50 | 2.49 |
| Inactive | 1.00 | 1.49 |

If a `RankingConfig` document already exists in the database, skip seeding without modifying the existing document.

---

### FR-2 · PartnerEvaluation Model

**FR-2.1** Create a new Mongoose model `PartnerEvaluation` that records one evaluation result per partner per evaluation run.

**FR-2.2** The model must store:
- `partner`: ObjectId → Partner (required, indexed).
- `evaluationPeriod`: sub-document with `startDate` (Date) and `endDate` (Date).
- `criteriaRatings`: array of objects, each containing:
  - `criteriaName`: String
  - `rating`: Number (1–5) or null
  - `isNA`: Boolean
  - `weightUsed`: Number
  - `weightedScore`: Number or null
  - `supportingRecords`: array of `{ recordType: String, recordId: ObjectId, description: String }`
  - `manualNote`: String (optional, the override justification text at criterion level)
- `totalScore`: Number (rounded to 2 decimal places) or null
- `classification`: String
- `lastCollaborationDate`: Date or null
- `completedActivityCount`: Number
- `evaluatedBy`: ObjectId → User
- `evaluatedAt`: Date
- `adjustmentReason`: String (required when any `criteriaRatings[n].manualNote` is present, i.e., when any rating was manually overridden)
- `rankingConfigSnapshot`: Mixed (a copy of the `RankingConfig` document at the time of evaluation, stored as plain object)
- `isManualOverride`: Boolean (true if any criterion rating differs from the system-suggested value)

---

### FR-3 · Data Queries for System-Suggested Ratings

The system must derive a suggested rating for each criterion by querying existing collections as follows. All queries are scoped to the evaluation period window (rolling N years from the calculation date, where N comes from `RankingConfig.evaluationPeriodYears`).

**FR-3.1 Collaboration Activities (weight 0.30)**  
Count `Event` documents where:
- `collaborators[].partner` equals the partner's `_id`, AND
- `status` is `"Completed"`, AND
- `endDate` falls within the evaluation period.

Also count `RenewalHistory` documents where:
- `partner` equals the partner's `_id`, AND
- `entryType` is `"Event/Activity"`, AND
- `dateConducted` falls within the evaluation period.

Sum both counts. Apply the configured `ratingThresholds` for this criterion to derive the suggested 1–5 rating.

**FR-3.2 Student and Faculty Mobility (weight 0.25)**  
Count `Applicant` documents where:
- `partnerInstitution` equals the partner's `_id`, AND
- `status` is `"Accepted"`, AND
- `activityEndDate` (or `submittedDate` as fallback if `activityEndDate` is null) falls within the evaluation period.

Also count `ParticipationHistory` documents where:
- `partnerInstitution` equals the partner's `_id`, AND
- `status` is `"Accepted"`, AND
- `activityEndDate` (or `activityStartDate` as fallback) falls within the evaluation period.

Sum both counts. Apply configured thresholds.

**FR-3.3 Joint Academic and Research Engagement (weight 0.20)**  
Count `ChedActivity` documents where:
- `relatedPartners[].partner` equals the partner's `_id`, AND
- `status` is `"Approved"` or `"Submitted"`, AND
- `dateApproved` or `dateSubmitted` (whichever is present) falls within the evaluation period.

Also count `Event` documents where:
- `collaborators[].partner` equals the partner's `_id`, AND
- `status` is `"Completed"`, AND
- `endDate` falls within the evaluation period (counted separately from FR-3.1 only if the event's activityType/notes indicate an academic/research context — if no reliable type tag exists, exclude from this criterion and document the limitation in the API response).

Apply configured thresholds.

> **Assumption A:** Events do not have an `activityType` field on the `Event` model. The Joint Academic and Research Engagement criterion will therefore rely solely on `ChedActivity` records until a type tag is added to events. The API response will note this limitation in the supporting-records summary.

**FR-3.4 Partnership Continuity (weight 0.15)**  
Collect the distinct `schoolYear` values from:
- `RenewalHistory` where `partner` equals the partner's `_id` and `dateConducted` or `dateSigned` falls within the evaluation period.
- `ParticipationHistory` where `partnerInstitution` equals the partner's `_id` and `activityEndDate` or `activityStartDate` falls within the evaluation period.
- `Applicant` where `partnerInstitution` equals the partner's `_id`, `status` is `"Accepted"`, and the relevant date falls within the evaluation period.

Count the number of distinct school years found. Apply configured thresholds.

**FR-3.5 Recent Engagement (weight 0.10)**  
Find the most recent date across all completed/accepted records linked to this partner within the evaluation period (Events, RenewalHistory, Applicants, ParticipationHistory). Compute days elapsed from that date to today. Apply configured thresholds. If no records exist within the period, the suggested rating is N/A.

---

### FR-4 · Score Calculation Rules

**FR-4.1** The final score is computed as:

```
Partner Score = Σ (criterionRating[i] × effectiveWeight[i])  for all i where isNA = false
```

**FR-4.2** When one or more criteria are marked N/A, redistribute the NA criteria weights proportionally among the rated criteria so that the sum of `effectiveWeight` values across all non-NA criteria equals exactly 1.0.

**FR-4.3** If the total weight of N/A criteria exceeds 50% of the total configured weight (i.e., more than half the weight cannot be evaluated), mark the partner as `"Not Yet Evaluated"` with `totalScore = null` instead of computing a partial score.

**FR-4.4** Partners with zero supporting records across all criteria receive `classification = "Not Yet Evaluated"` and `totalScore = null`.

**FR-4.5** Cancelled events (`status = "Cancelled"`) are excluded from all criterion queries. Planned and ongoing activities (`activityStatus = "Planned"` or `"Ongoing"` on Applicant/ParticipationHistory; `status = "Upcoming"` or `"Ongoing"` on Event) are excluded.

**FR-4.6** The score is stored and displayed to 2 decimal places. Internally, it is computed with full floating-point precision then rounded at storage time.

**FR-4.7** Partners with the same final score are assigned equal rank positions. The sort does not skip rank numbers for ties (dense ranking).

---

### FR-5 · API Endpoints

All endpoints use the prefix `/api/ranking`. All endpoints require a valid JWT (`protect` middleware). No existing route files are modified; a new route file `backend/routes/ranking.js` is created and mounted in `server.js`.

**FR-5.1 `GET /api/ranking/config`** (all authenticated roles)  
Returns the current `RankingConfig` document.

**FR-5.2 `PUT /api/ranking/config`** (admin only)  
Accepts a full or partial `RankingConfig` body. Validates that the sum of all `criteria[].weight` values equals 1.0 (tolerance ±0.001). Rejects with HTTP 422 if validation fails. Saves and returns the updated config. Logs an `ActivityLog` entry with `action = "Ranking Config Updated"`.

**FR-5.3 `GET /api/ranking`** (all authenticated roles)  
Returns all partners with their latest `PartnerEvaluation` (or `classification = "Not Yet Evaluated"` if none exists). Supports query parameters:
- `search`: partial match on `institutionName` (case-insensitive).
- `classification`: exact match on classification label.
- `country`: exact match on country.
- `sort`: `"score_desc"` (default), `"score_asc"`, `"name_asc"`, `"name_desc"`.

Evaluated partners are sorted first (by score), then `"Not Yet Evaluated"` partners appended at the end.

**FR-5.4 `GET /api/ranking/stats`** (all authenticated roles)  
Returns counts of partners grouped by classification label, including a `"Not Yet Evaluated"` count.

**FR-5.5 `POST /api/ranking/calculate`** (admin or staff)  
Triggers a calculation run. Accepts an optional body `{ partnerId }` to calculate for a single partner; if omitted, calculates for all partners. For each partner:
1. Runs the FR-3 data queries.
2. Derives system-suggested ratings from thresholds.
3. Computes score per FR-4.
4. Creates a new `PartnerEvaluation` document (does not overwrite prior evaluations — each calculation run produces a new document; the latest by `evaluatedAt` is considered current).
5. Returns `{ calculated: N, errors: [] }`.

Logs an `ActivityLog` entry with `action = "Rankings Calculated"`. Long-running bulk calculations complete synchronously within the HTTP response (no background jobs); if the partner count is large this may take several seconds.

> **Assumption B:** Synchronous calculation is acceptable for the expected partner volume (tens to low hundreds). If partner count exceeds ~500, a background job mechanism would be needed; that is out of scope here.

**FR-5.6 `GET /api/ranking/:partnerId`** (all authenticated roles)  
Returns the most recent `PartnerEvaluation` for the given partner, with full criterion breakdown and supporting record details.

**FR-5.7 `PUT /api/ranking/:partnerId`** (admin or staff)  
Accepts manual criterion overrides. Required fields: `criteriaRatings` (array with updated `rating`/`isNA`/`manualNote` values) and `adjustmentReason` (non-empty String). Finds the latest `PartnerEvaluation` for the partner (from the most recent calculate run), applies the manual overrides, recomputes the score, sets `isManualOverride = true`, and saves. Returns the updated evaluation. Logs an `ActivityLog` entry with `action = "Partner Evaluation Updated"`.

**FR-5.8 `GET /api/ranking/:partnerId/history`** (all authenticated roles)  
Returns all `PartnerEvaluation` documents for the partner, sorted by `evaluatedAt` descending. Each entry includes score, classification, evaluatedAt, and evaluatedBy.

---

### FR-6 · Frontend — Ranking Page

**FR-6.1** Create `frontend/src/pages/Ranking.jsx` and `frontend/src/pages/Ranking.css`.

**FR-6.2** Register the route `/ranking` in `App.jsx` as a `PrivateRoute` (all authenticated roles can access it).

**FR-6.3** Add a sidebar entry labeled `"Rankings"` using `LeaderboardOutlinedIcon` (or `EmojiEventsOutlinedIcon` if the former is unavailable) positioned after the `Partners` entry in the `navItems` array in `Sidebar.jsx`. Visible to all authenticated roles.

**FR-6.4** The page displays a ranking list with the following columns:
- Rank number (sequential, dense for ties)
- Institution name
- Country
- Score (2 decimal places, or `"—"` for Not Yet Evaluated)
- Classification badge (color-coded per tier)
- Last collaboration date (formatted, or `"—"`)
- Completed activity count
- Evaluation period (e.g., `"Jan 2022 – Jan 2025"`)

**FR-6.5** Above the table, provide:
- A text search input that filters by institution name.
- A dropdown filter for classification.
- A dropdown filter for country.
- A sort control (score descending by default).
- A `"Recalculate Rankings"` button, visible to admin and staff only, that calls `POST /api/ranking/calculate` and refreshes the list.

**FR-6.6** A settings icon (admin only) opens the **Ranking Config Panel** (described in FR-7) as a modal or side panel.

**FR-6.7** Clicking a row opens the **Partner Evaluation Detail Panel** (FR-8).

**FR-6.8** `"Not Yet Evaluated"` partners are shown below evaluated partners regardless of sort order.

**FR-6.9** The page handles loading, empty, and error states on all data fetches.

---

### FR-7 · Ranking Config Panel (admin only)

**FR-7.1** Accessible from the Ranking page via a settings icon. Renders as a modal or slide-out panel.

**FR-7.2** Displays all criteria in an editable form:
- Criterion name, description, weight (%), rating descriptions for each rating level (1–5), and rating thresholds.
- A live weight-sum indicator that shows the current total (e.g., `"Total: 100%"`). The save button is disabled unless the total equals exactly 100%.

**FR-7.3** Displays the classification tiers (label, min score, max score) in an editable table.

**FR-7.4** Displays the evaluation period (years) as an editable number input.

**FR-7.5** On save, calls `PUT /api/ranking/config`. Displays an inline error if the backend rejects the payload. On success, closes the panel and refreshes the config in state.

---

### FR-8 · Partner Evaluation Detail Panel

**FR-8.1** Opens as a modal or slide-out panel when a ranking row is clicked.

**FR-8.2** Displays:
- Partner institution name, country, and MOU status.
- Evaluation period (start and end dates).
- Last evaluated by and evaluated at.
- Final score and classification badge.

**FR-8.3** A per-criterion breakdown table with columns: criterion name, weight, system-suggested rating, final rating (the stored rating), weighted score, N/A toggle, and an expandable supporting records list.

**FR-8.4** For admin and staff: each criterion row's rating is editable (1–5 or N/A toggle). An overall adjustment reason field is required when any rating has been changed from the system-suggested value.

**FR-8.5** A `"Save Overrides"` button (admin and staff only) calls `PUT /api/ranking/:partnerId`. The button is disabled if no ratings have been changed or if the adjustment reason field is empty.

**FR-8.6** A `"View History"` link or section shows previous evaluations from `GET /api/ranking/:partnerId/history`.

---

### FR-9 · Activity Log Integration

**FR-9.1** `POST /api/ranking/calculate` logs one `ActivityLog` entry per execution (not per partner):
- `action`: `"Rankings Calculated"`
- `description`: `"Calculated rankings for N partner(s)"`
- `category`: `"Other"`

**FR-9.2** `PUT /api/ranking/config` logs:
- `action`: `"Ranking Config Updated"`
- `category`: `"Other"`

**FR-9.3** `PUT /api/ranking/:partnerId` logs:
- `action`: `"Partner Evaluation Updated"`
- `relatedTo`: the partner's `institutionName`
- `category`: `"Other"`

---

### FR-10 · Safeguards and Non-Modification Constraints

**FR-10.1** The following files must not be modified: `Partner.js`, `Applicant.js`, `Event.js`, `ChedActivity.js`, `RenewalHistory.js`, `ParticipationHistory.js`, `ActivityLog.js`, `ApplicationForm.js`, `Document.js`, `Membership.js`, `User.js` (all existing Mongoose models).

**FR-10.2** The following route files must not be modified: `partners.js`, `applicants.js`, `auth.js`, `events.js`, `chedactivities.js`, `activitylogs.js`, `reports.js`, `memberships.js`, `documents.js`, `applicationforms.js`.

**FR-10.3** The following frontend pages must not be modified: all existing `.jsx` files under `frontend/src/pages/`.

**FR-10.4** `Sidebar.jsx` and `App.jsx` will be modified only to add the new ranking sidebar entry and route. No existing entries or routes are removed or reordered.

**FR-10.5** `server.js` will be modified only to mount the new `/api/ranking` route. No existing route registrations are changed.

**FR-10.6** The seeding in `seed.js` is not modified; ranking config seeding is performed in a separate function called from the same `seedAdmin()` startup hook or from a new `seedRankingConfig()` function called immediately after `seedAdmin()` in `server.js`.

---

## Non-Functional Requirements

**NFR-1 · Performance:** The bulk `POST /api/ranking/calculate` endpoint must complete within 30 seconds for up to 200 partner records. Queries must use MongoDB indexes on `partner`, `collaborators.partner`, `relatedPartners.partner`, `partnerInstitution`, and `status`/`activityStatus` fields. The ranking and evaluation models must define appropriate indexes.

**NFR-2 · Correctness:** Score redistribution when N/A criteria are present must be deterministic: the same input always produces the same output. Floating-point arithmetic must not cause the score to exceed 5.00 or fall below 1.00 for a fully rated partner.

**NFR-3 · Consistency:** The classification assigned to a partner must always match the tier whose `minScore` ≤ `totalScore` ≤ `maxScore` per the config snapshot stored in the evaluation. If tier ranges in the config have gaps or overlaps, the backend must detect this during `PUT /api/ranking/config` and return a 422 with a description of the overlap or gap.

**NFR-4 · Security:** `PUT /api/ranking/config` is restricted to `adminOnly`. `POST /api/ranking/calculate` and `PUT /api/ranking/:partnerId` use `staffOrAdmin`. All GET endpoints use `protect`. Route-level middleware mirrors the pattern already in `partners.js` and other existing routes.

**NFR-5 · Data integrity:** Recalculating rankings creates new `PartnerEvaluation` documents rather than mutating existing ones. This preserves historical evaluation records. Prior evaluations remain queryable via `GET /api/ranking/:partnerId/history`.

**NFR-6 · UI consistency:** The Ranking page, config panel, and evaluation detail panel use the same card, badge, table, modal, and button patterns already used in `Partners.jsx` and `Reports.jsx`. Classification badge colors follow the tier-to-color mapping below.

| Classification | Badge color |
|---|---|
| Highly Active | green (`#16a34a` / `#dcfce7`) |
| Active | blue (`#2563eb` / `#dbeafe`) |
| Moderately Active | amber (`#d97706` / `#fef3c7`) |
| Low Activity | orange (`#ea580c` / `#ffedd5`) |
| Inactive | red (`#dc2626` / `#fee2e2`) |
| Not Yet Evaluated | gray (`#6b7280` / `#f3f4f6`) |

---

## Acceptance Criteria

**AC-1:** `GET /api/ranking/config` returns HTTP 200 with a JSON body containing `criteria` (5 items), `classificationTiers` (5 items), and `evaluationPeriodYears = 3` after a fresh database seed.

**AC-2:** `PUT /api/ranking/config` with a payload where `criteria[].weight` sums to 0.95 returns HTTP 422 and does not modify the stored config.

**AC-3:** `PUT /api/ranking/config` with a payload where `criteria[].weight` sums to 1.00 (±0.001) returns HTTP 200, updates the config, and creates an `ActivityLog` entry with `action = "Ranking Config Updated"`.

**AC-4:** `POST /api/ranking/calculate` returns HTTP 200 with `{ calculated: N }` and creates one `PartnerEvaluation` document per partner that has at least one linked record. Partners with no linked records receive `classification = "Not Yet Evaluated"` and `totalScore = null`.

**AC-5:** A `PartnerEvaluation` document where all criteria are rated (none N/A) has `totalScore` between 1.00 and 5.00 (inclusive) and a `classification` that matches the correct tier from the config snapshot.

**AC-6:** A `PartnerEvaluation` document where one criterion is N/A has the remaining criteria's `effectiveWeight` values sum to exactly 1.0, and `totalScore` is computed without that criterion.

**AC-7:** A `PartnerEvaluation` document where criteria representing more than 50% of total weight are N/A has `totalScore = null` and `classification = "Not Yet Evaluated"`.

**AC-8:** `GET /api/ranking` with query `?classification=Active` returns only partners whose latest evaluation has `classification = "Active"`. Not-Yet-Evaluated partners appear after all evaluated partners in every sort order.

**AC-9:** `GET /api/ranking/stats` returns an object with one key per classification label (including `"Not Yet Evaluated"`) and their respective partner counts, summing to the total number of partners.

**AC-10:** `PUT /api/ranking/:partnerId` with a changed rating but no `adjustmentReason` field returns HTTP 422.

**AC-11:** `PUT /api/ranking/:partnerId` with a valid override saves the updated `PartnerEvaluation`, sets `isManualOverride = true`, and creates an `ActivityLog` entry with `action = "Partner Evaluation Updated"`.

**AC-12:** `GET /api/ranking/:partnerId/history` returns multiple documents after the partner has been through two separate calculation runs.

**AC-13:** Cancelled events (`status = "Cancelled"`) and planned activities (`activityStatus = "Planned"`) are not included in any criterion count. A test partner with only cancelled/planned records receives `classification = "Not Yet Evaluated"`.

**AC-14:** The `/ranking` route renders in the browser without a JavaScript error. The ranking table is visible. The page title or sidebar link reads `"Rankings"`.

**AC-15:** A viewer-role user can access `/ranking`, see the list, and open the detail panel, but sees no `"Recalculate Rankings"` button and cannot save rating overrides.

**AC-16:** An admin-role user can open the config panel via the settings icon, edit a weight, see the total-weight indicator update in real time, and save the config successfully.

**AC-17:** All existing routes (`/api/partners`, `/api/applicants`, `/api/events`, etc.) continue to return HTTP 200 for valid requests after the ranking feature is added.

**AC-18:** All existing frontend pages (Partners, Applicants, Events, etc.) continue to render without errors after the sidebar and router changes.

**AC-19:** The `RankingConfig` seed does not run if a `RankingConfig` document already exists in the database; a second server startup does not create a duplicate config or overwrite admin changes.

**AC-20:** Two partners with the same `totalScore` receive the same rank number in the ranked list (dense ranking, no skipped positions).

---

## Out of Scope

- Real-time automatic recalculation when partner records change. Rankings are recalculated only on demand via `POST /api/ranking/calculate`.
- Background job queuing or webhook-triggered recalculation.
- Exporting the ranking list to CSV or PDF. (The existing `downloadCSV` utility can be wired up in a later iteration.)
- Public or unauthenticated access to ranking data.
- Modifying the ISO/IEC 25010 weighted-mean calculation or any other existing scoring logic.
- Adding `activityType` tags to Events (this would expand the Joint Academic and Research Engagement criterion; deferred to a future change).
- Per-partner evaluation period overrides (the evaluation period is a single global setting).
- Email or in-app notifications triggered by classification changes.
- Pagination on `GET /api/ranking` (all partners are returned; acceptable for expected data volume).

---

## Assumptions

**A (documented above):** The `Event` model has no `activityType` or category field. Joint Academic and Research Engagement (Criterion 3) will be computed from `ChedActivity` records only. Event-level academic/research detection is deferred. The API response will note which record sources were checked.

**B (documented above):** Synchronous bulk calculation is acceptable. The expected partner count is in the tens to low hundreds.

**C:** `RenewalHistory` entries of `entryType = "Renewal"` (agreement renewals) are not counted as collaboration activities for ranking purposes. Only `entryType = "Event/Activity"` entries contribute to Criterion 1.

**D:** `ParticipationHistory` records linked to a partner (via `partnerInstitution`) with `status = "Accepted"` count toward Criterion 2 independently from `Applicant` records. Duplicate-counting between these two collections is a known data model issue; the system counts both but notes the limitation in the supporting-records list.

**E:** School year strings in `RenewalHistory.schoolYear`, `ParticipationHistory.schoolYear`, and `Applicant.schoolYear` are stored in a consistent format (e.g., `"2023–2024"`). Distinct school year counting for Criterion 4 compares these strings directly. If formats differ, counts may undercount distinct years; this is a data quality issue outside the scope of this feature.

**F:** The `ActivityLog` model's `category` enum does not include ranking-specific values. All new ranking log entries use `category = "Other"`. The enum should be extended in a future maintenance task; changing the model now would violate the no-modification constraint (FR-10.1). *(Note: This requires acknowledging the category will show as "Other" in the Activity Logs page.)*

**G:** The `PartnerEvaluation.evaluatedBy` field is populated with the user who triggered the most recent action — the user who ran `POST /api/ranking/calculate`, or the user who submitted `PUT /api/ranking/:partnerId` if a manual override was applied after calculation.
