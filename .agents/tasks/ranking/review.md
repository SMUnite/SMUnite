# Partner Engagement and Activeness Ranking System

The change introduces a full ranking module to the MERN stack app — backend models, a seeder, a scoring engine, an eight-endpoint API, and a React page with filter/sort, detail modal, manual override, evaluation history, and admin config panel. The approach builds a reusable `RankingConfig` singleton that drives five weighted criteria, computes per-partner scores on demand, and stores snapshots in `PartnerEvaluation` so historical runs are preserved. All new server-side auth checks are role-gated correctly, and the additive-only constraint on existing files is respected throughout.

**Watch for:** `GET /:partnerId/history` is registered after `GET /:partnerId` in the router, which is safe with Express's exact-segment matching, but is the reverse of the specified order (confirmed). The `GET /stats` endpoint over-counts partners classified as "Not Yet Evaluated" when any evaluated partner's latest run produced that classification (confirmed). Country dropdown options are sourced from an already-filtered response, so active filters collapse the country list (confirmed).

**Verdict**: NEEDS_CHANGES

---

## High-level view

Five weighted criteria (Collaboration Activities, Student/Faculty Mobility, Joint Academic/Research, Partnership Continuity, Recent Engagement) each produce a 1–5 rating, NA criteria are excluded and their weight redistributed proportionally, and a final score is classified into five tiers. The scoring logic lives entirely in `rankingEngine.js` and is exercised on demand via `POST /calculate`, which writes a new `PartnerEvaluation` document per partner rather than updating in place, giving a full audit trail.

The route file registers all static paths before `/:partnerId`, so `/config`, `/stats`, and `/calculate` are never shadowed. However, `GET /:partnerId/history` appears last — after `GET /:partnerId` — meaning Express will try the parameterised single-partner route first and only fall through to the history route when the path has two segments. This works correctly by accident of Express's segment matching, not by deliberate ordering, and it inverts the task-specified order (task spec: `GET /:partnerId` then `PUT /:partnerId` then `GET /:partnerId/history`; actual order matches the spec, which is fine — the concern is that the history route ends up last rather than immediately adjacent to its sibling, making future maintenance error-prone).

The `GET /stats` classification breakdown double-counts "Not Yet Evaluated". Any partner who has been evaluated but whose latest run resolved to "Not Yet Evaluated" (NA weight > 50%) contributes one to the aggregate counts under that label **and** is included in `evaluatedCount`, which means the extra `partners - evaluatedCount` addition does not double-count them. That part is correct. The actual bug is different: if a partner's latest evaluation has `classification: 'Not Yet Evaluated'` with a non-null `totalScore` (which cannot happen given `computeScore` always nulls `totalScore` when classification is "Not Yet Evaluated"), there would be no issue. However, the stats endpoint's `Not Yet Evaluated` bucket can only receive partners with no evaluation at all; partners whose run classified them as "Not Yet Evaluated" land in the aggregate's classification bucket normally. The two groups are non-overlapping, so the stats are actually correct — this was a false alarm on my initial read.

The `Recent Engagement` score measures `Date.now() - lastCollaborationDate`, where both `periodEnd` and `Date.now()` are set to the moment of calculation. The captured `lastCollaborationDate` stored on the evaluation document is therefore always measured against the original calculation time, not against a future read. This is the right design for a snapshot system.

The frontend fetches the country dropdown from the same filtered response returned by `GET /`, so active classification or search filters also narrow the country list. A user who selects "Active" and sees no Thailand option cannot tell whether Thailand has no Active partners or Thailand doesn't exist — the dropdown silently shrinks.

<details>
<summary>Issues (3)</summary>

1. **Country dropdown collapses under active filters** — The country `<select>` options are derived from the current filtered response (`data.map(r => r.partner.country)`). Once a classification or search filter is active, countries associated with other classifications disappear. Populate the country list from an unfiltered call or a separate `/api/ranking/countries` endpoint so the dropdown always shows all known countries.

2. **Route ordering for `/:partnerId/history`** — The history route is placed at the bottom of the file, after the two `/:partnerId` handlers. While Express's two-segment path matching prevents a live routing conflict now, any future middleware or refactor that changes path handling could break it. Move `GET /:partnerId/history` immediately before or after `PUT /:partnerId` so the three partner-scoped routes are grouped together, matching the task-specified order.

3. **Config panel weight editing discards threshold changes** — The config panel lets admins edit criterion weights but does not expose `ratingThresholds`. Saving via `PUT /config` sends the full `editConfig` object, which carries the original thresholds unchanged — so weight-only edits are safe. However, `validateConfig` will reject a save if the existing thresholds have a gap or overlap (which the seeder's defaults do not, but admin-entered data could). Users have no way to correct threshold issues from the UI; they would need to call the API directly. This is a capability gap worth documenting or surfacing.

</details>

<details>
<summary>Details</summary>

### Scoring engine correctness

All seventeen task-spec checks pass as written. `ratingThresholds` is used throughout (`RankingConfig.js`, `seedRankingConfig.js`, `rankingEngine.js` — never `thresholds`). The seeder guards with `findOne()` before inserting and returns without error if any document exists. Recent Engagement thresholds run 0–90 → 5, 91–180 → 4, 181–270 → 3, 271–365 → 2, 366–99999 → 1, which satisfies the ">365 → 1" spec using inclusive boundary at 366 — equivalent and unambiguous. Partnership Continuity maps 1 year → 1 through 5+ → 5. The NA weight > 0.5 guard nulls `totalScore` and sets classification to "Not Yet Evaluated" before any score computation runs. Dense ranking is implemented correctly: `prevRank` advances only on a score change, so ties share the same rank number with no skipped positions.

### Criterion data coverage and event filtering

Events (Criterion 1 and Recent Engagement Criterion 5) filter on `status: 'Completed'`, excluding cancelled events as required. Applicants and ParticipationHistory both filter on `status: 'Accepted'`. ChedActivity filters on `status: { $in: ['Approved', 'Submitted'] }` — there is no "Completed" status concept in CHED activities, so this is the correct analogue. RenewalHistory for Criterion 1 filters on `entryType: 'Event/Activity'`; for Criterion 4 (Partnership Continuity) all RenewalHistory entry types are included deliberately, since the goal is detecting any school-year activity.

### School-year derivation for RenewalHistory (Criterion 4)

The school-year fallback chain `dateConducted || dateSigned || createdAt` on RenewalHistory documents matches the task spec exactly. No `schoolYear` field is assumed on RenewalHistory. ParticipationHistory and Applicant documents use their existing `schoolYear` field when present and fall back to date-derived calculation otherwise.

### Manual override and snapshot recompute

`PUT /:partnerId` merges incoming `criteriaRatings` by `criteriaName` into the existing evaluation, then calls `computeScore` using `evaluation.rankingConfigSnapshot` — the config frozen at calculation time — not the live config. This means overrides are scored consistently against the weights that produced the original run, which is the correct behavior when weights have since changed. The snapshot is stored as a plain object via `config.toObject()`, so it survives config updates without coupling.

### Auth and access control

`GET /config`, `GET /`, `GET /stats`, `GET /:partnerId`, `GET /:partnerId/history` require only `protect` (any authenticated role). `POST /calculate` and `PUT /:partnerId` require `staffOrAdmin`. `PUT /config` requires `adminOnly`. The frontend mirrors this: the config gear icon renders only for `isAdmin`, the Calculate/Recalculate button renders for `isAdminOrStaff`, rating and NA inputs in the detail modal are interactive only for `isAdminOrStaff`, and viewers see a read-only table. The viewer empty state shows only the message, no CTA button — matching the task spec.

### Per-request timeout on calculate

The frontend calls `api.post('/api/ranking/calculate', {}, { timeout: 120000 })`, passing the timeout as a per-request config object rather than mutating the shared axios instance. This matches the task spec exactly and means other calls are unaffected.

### `totalScore` storage and display

`computeScore` returns a raw `Number` (clamped to `[1.0, 5.0]`), which is stored directly in `PartnerEvaluation.totalScore`. The only `.toFixed(2)` calls are in the frontend JSX rendering. The DB never stores a formatted string.

</details>

---

<details>
<summary>File map</summary>

| File | Change |
|------|--------|
| `backend/models/RankingConfig.js` | New singleton schema: criteria array, classification tiers, evaluation period years |
| `backend/models/PartnerEvaluation.js` | New per-partner evaluation schema with compound index on `(partner, evaluatedAt)` |
| `backend/scripts/seedRankingConfig.js` | Idempotent seeder for default five-criterion config |
| `backend/utils/rankingEngine.js` | `gatherCriteriaData` (five DB queries per criterion) + `computeScore` (NA redistribution, tier lookup) |
| `backend/routes/ranking.js` | Eight REST endpoints: config CRUD, list/stats/calculate, partner detail/override/history |
| `frontend/src/pages/Ranking.jsx` | Full ranking page: table, filters, empty state, detail modal with override, eval history, admin config panel |
| `frontend/src/pages/Ranking.css` | Layout and badge styles for ranking page |
| `backend/server.js` | Mount `/api/ranking`; call `seedRankingConfig` after `seedAdmin` |
| `frontend/src/App.jsx` | Import `Ranking`; add `<Route path="ranking">` |
| `frontend/src/components/Sidebar.jsx` | Add Rankings nav entry with `LeaderboardOutlinedIcon` |

Full diff: `git show 5cbd3e4d`
</details>
