# Partner Engagement and Activeness Ranking System

This commit wires up a full ranking pipeline: two new Mongoose models, a seeder, a scoring engine, eight API endpoints, and a React page with table, detail modal, and config panel. The core design is a configurable, snapshot-driven approach — criteria weights and thresholds are stored in a singleton `RankingConfig` document, and each calculation writes a `PartnerEvaluation` with an embedded config snapshot so historical scores stay reproducible. All five criteria pull from existing collections without schema changes to those models. The manual override flow re-runs `computeScore` against the stored snapshot rather than the live config, keeping overrides consistent.

**Watch for:** (1) **confirmed** — `RenewalHistory` entries with `entryType: 'Event/Activity'` are counted for Criterion 1 with no status gate; there is no `status` field on that model to filter against, so all logged activity entries count even if they represent planned or cancelled work. (2) **confirmed** — the `Ranking` route in `App.jsx` is not wrapped in `RoleRoute`, inconsistent with every other protected page; a viewer can reach the page by URL. (3) **confirmed** — `GET /` loads all `Partner` documents into memory before filtering; at scale this is a bottleneck.

**Verdict**: NEEDS_CHANGES

---

## High-level view

The scoring engine gathers data for five criteria, then `computeScore` redistributes weights away from NA criteria. When NA criteria total more than 50% of combined weight, the partner gets `Not Yet Evaluated` with `totalScore: null`. Dense ranking is applied in `GET /` before returning results.

Criterion 1 (Collaboration Activities) gates the `Event` query on `status: 'Completed'`, but the companion `RenewalHistory` query for `entryType: 'Event/Activity'` has no equivalent gate — the schema has no lifecycle status field for activity entries. Every logged activity entry counts regardless of whether the activity occurred. If operational convention is to log entries only after the fact, the count is accurate in practice, but the asymmetry with the Event query is undocumented and fragile.

The `Ranking` route is registered in `App.jsx` without a `RoleRoute` wrapper. Every other non-public page uses `RoleRoute`. A viewer can navigate to `/ranking` directly. The page hides the Calculate button and config gear from viewers, and the backend guards `POST /calculate` with `staffOrAdmin`, so no unauthorized writes occur. Whether viewers should see partner scores at all is a policy question that the missing guard leaves unanswered.

`GET /` fetches every `Partner` document with no projection or limit, then joins against the `PartnerEvaluation` aggregate in JavaScript. For the current deployment size this is acceptable, but a MongoDB `$lookup` or at least a field projection would bound memory use as the partner count grows.

The seeder is idempotent, `ratingThresholds` is used consistently across model/seeder/engine, all three `ActivityLog` entries include `performedBy`/`performedByName`/`description`, route registration order is correct (static routes before `/:partnerId`), the detail modal uses `.modal-overlay` → `.modal` matching the CSS, `totalScore` is stored as a raw Number and `.toFixed(2)` appears only in UI rendering, and the calculate call passes `{ timeout: 120000 }` per-request without touching the shared axios instance.

---

<details>
<summary>Issues (3)</summary>

1. **RenewalHistory activity count not status-gated** — Criterion 1 adds `RenewalHistory.countDocuments({ entryType: 'Event/Activity' })` with no "completed" filter. The `RenewalHistory` schema has no status field for activities, so there is nothing to filter on. If users pre-log planned activities, those inflate the score. Add a comment asserting the operational assumption (entries are only logged post-facto), or add a `dateConducted: { $lte: new Date() }` guard as a proxy.

2. **Ranking page missing RoleRoute** — `<Route path="ranking" element={<Ranking />} />` in `App.jsx` has no `RoleRoute` wrapper. All other non-public pages use `RoleRoute`. Decide whether viewers should see rankings and wrap accordingly. If viewers are allowed, `<RoleRoute allowedRoles={['admin', 'staff', 'viewer']}>` makes the intent explicit.

3. **In-memory partner join in GET /** — `Partner.find()` with no projection or limit, followed by an application-level join, holds the full partner collection in memory per request. Add `.select('_id institutionName country')` at minimum.

</details>

<details>
<summary>Details</summary>

### RenewalHistory activity entries not status-gated

The `Event` query in Criterion 1 filters on `status: 'Completed'`, excluding Cancelled events. The parallel `RenewalHistory` query (`entryType: 'Event/Activity'`) cannot do the same because `RenewalHistory` has no status field for activity entries — only Renewal-type entries carry `mouStatus`. Every activity entry logged against the partner within the evaluation period counts, planned or not. The count feeds directly into the lookup table that maps activity volume to a 1–5 rating, so pre-logged planned events would over-score a partner on this criterion. A `dateConducted: { $lte: new Date() }` condition would exclude future-dated entries as a reasonable proxy.

### Routing access control gap

```jsx
<Route path="ranking" element={<Ranking />} />
```

This is the only non-public page without a `RoleRoute` wrapper. The spec says admin/staff get the Calculate button and viewers get a message-only empty state, implying viewers are allowed to view rankings. If that is the intent, an explicit `RoleRoute` with all three roles makes it unambiguous. Without it, the route behaves as if viewers are allowed, but it was likely an oversight given the pattern everywhere else in `App.jsx`.

### In-memory partner join in GET /

```js
const partners = await Partner.find().lean();
const latestEvals = await PartnerEvaluation.aggregate([...]);
// joined in JS with evalMap
```

The aggregate is efficient (sort + group to get latest per partner), but pulling the full partner list into Node memory per request means every ranking page load scales with the partner count. `.select('_id institutionName country')` on the `Partner.find()` call would reduce document size without changing the join logic.

### Recent Engagement uses wall-clock reference

`computeScore` for Criterion 5 computes `daysSinceLast = Math.floor((Date.now() - lastCollaborationDate) / 86400000)`. This is wall-clock time at calculation time, not the evaluation period end date. Two calculations run a month apart on the same underlying data will yield different `c5` ratings. This is the intended behavior (recency is relative to now), but it means the stored `criteriaRatings[4].rating` in an old `PartnerEvaluation` snapshot will differ from what the same thresholds would produce today. The config snapshot preserves the thresholds but not the reference date, so old evaluations cannot be reproduced exactly. This is a minor fidelity gap, not a bug.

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
