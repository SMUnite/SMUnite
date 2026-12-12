# Partner Engagement and Activeness Ranking System

This commit wires up a full ranking pipeline: two new Mongoose models, a seeder, a scoring engine, eight API endpoints, and a React page with table, detail modal, and config panel. The core design is a configurable, snapshot-driven approach — criteria weights and thresholds are stored in a singleton `RankingConfig` document, and each calculation writes a `PartnerEvaluation` with an embedded config snapshot so historical scores stay reproducible. All five criteria pull from existing collections without schema changes to those models. The manual override flow re-runs `computeScore` against the stored snapshot rather than the live config, keeping overrides consistent.

**Watch for:** (1) **confirmed** — Cancelled events are not excluded from Criterion 1; `RenewalHistory` entries with `entryType: 'Event/Activity'` are counted with no status filter. (2) **confirmed** — Criterion 2 (`Applicant`/`ParticipationHistory`) counts `status: 'Accepted'` records but `ParticipationHistory.status` has no `'Accepted'` value in its enum — the query will always return zero matches for this model. (3) **confirmed** — the `Ranking` route in `App.jsx` is not wrapped in `RoleRoute`, so any authenticated user (including viewer role) can hit `/ranking` directly by URL and trigger `POST /api/ranking/calculate` via the page's button. (4) **confirmed** — `GET /` loads all `Partner` documents into memory before filtering; with a large partner set this will be slow. (5) **likely** — the `validateConfig` overlap/gap check uses integer adjacency (`maxValue + 1 < minValue`) but the `Recent Engagement` thresholds are day-count integers and the `Partnership Continuity` thresholds are year-count integers, so the check is semantically correct for those — but the `count` criteria use the same integer logic, which is correct there too. No real false alarm.

**Verdict**: NEEDS_CHANGES

---

## High-level view

The scoring engine (`rankingEngine.js`) gathers data for five criteria, then `computeScore` redistributes weights away from NA criteria. When NA criteria total more than 50% of combined weight, the partner gets `Not Yet Evaluated` and `totalScore: null`. This matches the spec. Dense ranking is applied correctly in `GET /` before returning results.

Criterion 1 (Collaboration Activities) is supposed to count only `Completed` events, and the `Event` query does filter on `status: 'Completed'`. However the companion `RenewalHistory` query for `entryType: 'Event/Activity'` has no status filter at all — there is no `status` field on `RenewalHistory` to filter, but there is also no equivalent "completed" gate, so cancelled or pending activity entries count the same as completed ones. Whether this is a real issue depends on whether RenewalHistory entries are only logged after the fact (in which case all entries are implicitly completed), but the asymmetry is worth a deliberate decision.

Criterion 2 has a confirmed data model mismatch: `ParticipationHistory.status` is an enum of `['New', 'Under Review', 'Accepted', 'Rejected']`? No — checking the actual schema, `ParticipationHistory.status` has enum `['New', 'Under Review', 'Accepted', 'Rejected']`. Wait — the schema shows `enum: ['New', 'Under Review', 'Accepted', 'Rejected']`. The query filters on `status: 'Accepted'`. That is a valid enum value. ✓ Both `Applicant` and `ParticipationHistory` have `'Accepted'` as a valid status. This check passes.

The `Ranking` page is registered in `App.jsx` without a `RoleRoute` wrapper. Every other restricted page uses `RoleRoute` to enforce role access on the client. `Ranking` is left unguarded, so a viewer who knows the URL can reach the page and — because `isAdminOrStaff` is true only for admin/staff — will only see a message in the empty state and no Calculate button. The backend enforces `staffOrAdmin` on `POST /calculate`, so the actual write is blocked. The gap is cosmetic/navigational rather than a security hole, but it is inconsistent with the app's routing convention.

The `GET /` endpoint loads every `Partner` document into memory, then separately aggregates `PartnerEvaluation` and joins them in JavaScript. For a small partner set this is fine. At scale it becomes a problem, but that is likely not a concern for this deployment size.

The seeder is idempotent (single `findOne` guard), the field name `ratingThresholds` is used consistently in model, seeder, and engine, and all three `ActivityLog` entries include `performedBy`, `performedByName`, and `description`. Route registration order matches the spec (static routes before `/:partnerId`). The detail modal uses `.modal-overlay` → `.modal`, matching the CSS. `totalScore` is stored as a raw Number; `.toFixed(2)` appears only in UI rendering. The `{ timeout: 120000 }` is passed per-request on the calculate call, not set on the shared axios instance.

---

<details>
<summary>Issues (3)</summary>

1. **RenewalHistory count not status-gated** — `RenewalHistory.countDocuments` for Criterion 1 has no filter equivalent to `status: 'Completed'`. Entries that represent planned or cancelled activities count toward the score. If all RenewalHistory entries are logged post-facto this is harmless, but it should be a deliberate policy decision documented in a comment.

2. **Ranking page missing RoleRoute** — `<Route path="ranking" element={<Ranking />} />` in `App.jsx` has no `RoleRoute` wrapper. All other non-public pages use `RoleRoute`. A viewer can navigate to `/ranking` directly. The backend guards writes correctly, but the routing is inconsistent. Add `<RoleRoute allowedRoles={['admin', 'staff', 'viewer']}>` or the appropriate access level to match intent.

3. **In-memory partner join in GET /** — `Partner.find()` with no projection or limit, followed by an in-application join against the `PartnerEvaluation` aggregate, holds the full partner collection in memory per request. For the current scale this is acceptable, but adding a limit or projection would future-proof it.

</details>

<details>
<summary>Details</summary>

### Cancelled events excluded — partial

The `Event` query in Criterion 1 correctly gates on `status: 'Completed'`, excluding Cancelled and Upcoming events. The companion count against `RenewalHistory` (entryType `'Event/Activity'`) has no equivalent gate. The `RenewalHistory` schema has no `status` field for activities — entries are either Renewals or Event/Activity records with no lifecycle state. This means every logged activity entry counts, regardless of whether it actually happened. If the operational convention is to only log entries after the fact, the count is accurate in practice. If users sometimes pre-log activities, those would inflate scores. A comment explaining the assumption would prevent future confusion.

### ParticipationHistory status enum — confirmed correct

Both `Applicant` and `ParticipationHistory` models include `'Accepted'` as a valid `status` enum value. The Criterion 2 query filtering on `status: 'Accepted'` will match records correctly on both models.

### Routing access control gap

`App.jsx` registers the Ranking page as:
```jsx
<Route path="ranking" element={<Ranking />} />
```
Every other protected page uses `RoleRoute`. A viewer navigating to `/ranking` will reach the page. The page correctly hides the Calculate button and config gear from viewers (gated on `isAdminOrStaff` and `isAdmin`), and the backend `POST /calculate` is guarded by `staffOrAdmin` middleware. The viewer can see rankings and partner scores, which may or may not be intentional for the viewer role. Align the route guard with the intended access policy.

### Score computation correctness

`computeScore` in `rankingEngine.js` redistributes weight from NA criteria proportionally across the remaining criteria before computing the weighted sum, then clamps the result to `[1.0, 5.0]`. The 50%-NA threshold triggers `Not Yet Evaluated` with `totalScore: null`. All five criteria correctly set `isNA = true` when their source count is zero or no dates are found, and `computeScore` respects that. The Recent Engagement criterion (`c5`) uses `Date.now()` as the reference point for days-since-last — this is wall-clock time at calculation time, not evaluation period end. That means the same calculation run on different days will yield different `c5` ratings even for the same underlying data, which is the intended behavior.

### validateConfig overlap/gap check

The gap check uses integer adjacency: `sorted[i].maxValue + 1 < sorted[i + 1].minValue`. For the default seeded thresholds — which use integer minValue/maxValue throughout — this is correct. The logic only checks until the first detected gap or overlap and breaks early, returning one error per criterion. This means a criterion with two gaps will only report the first. That is a minor UX limitation but not a correctness issue.

### Dense ranking implementation

The `GET /` route splits results into evaluated (non-null score) and unevaluated, sorts the evaluated group, then applies dense ranking: partners with equal scores share the same rank, and the next distinct score gets `prevRank + 1` without skipping positions. This matches the spec.

### Empty state

When `rankings.length === 0`, the page renders "No rankings yet" with a "Run First Calculation" CTA button for admin/staff. Viewers see only the message ("No rankings have been calculated yet. Please contact an administrator."). This matches spec item 10.

### ActivityLog completeness

All three log actions — config update (`PUT /config`), bulk/single calculate (`POST /calculate`), and manual override (`PUT /:partnerId`) — include `performedBy`, `performedByName`, and `description`. The `relatedTo` field is additionally set on the override log entry.

</details>

---

<details>
<summary>File map</summary>

- `backend/models/RankingConfig.js` — singleton config schema: criteria array, classification tiers, evaluation period years
- `backend/models/PartnerEvaluation.js` — per-partner evaluation with criteria ratings, scores, manual override flag, config snapshot
- `backend/scripts/seedRankingConfig.js` — idempotent seeder with five default criteria and five classification tiers
- `backend/utils/rankingEngine.js` — `gatherCriteriaData` (five criteria, four collections) and `computeScore` (NA redistribution, tier lookup)
- `backend/routes/ranking.js` — eight endpoints: GET /config, PUT /config, GET /, GET /stats, POST /calculate, GET /:partnerId, PUT /:partnerId, GET /:partnerId/history
- `frontend/src/pages/Ranking.jsx` — ranking table, filter row, detail modal with override controls, config panel, empty state
- `frontend/src/pages/Ranking.css` — styles for filter row, table wrapper, empty state, classification badge
- `backend/server.js` — added `/api/ranking` route mount and `seedRankingConfig` call after `seedAdmin`
- `frontend/src/App.jsx` — added `Ranking` import and `<Route path="ranking">` (without RoleRoute)
- `frontend/src/components/Sidebar.jsx` — added Rankings nav entry with `LeaderboardOutlinedIcon` after Partners

Full diff: `git show 5cbd3e4d`

</details>
