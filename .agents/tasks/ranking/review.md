# Partner Engagement and Activeness Ranking System

The change introduces a full ranking module to the MERN stack app — backend models, a seeder, a scoring engine, an eight-endpoint API, and a React page with filter/sort, detail modal, manual override, evaluation history, and admin config panel. The approach builds a reusable `RankingConfig` singleton that drives five weighted criteria, computes per-partner scores on demand, and stores snapshots in `PartnerEvaluation` so historical runs are preserved. All seventeen task-spec correctness checks pass. The additive-only constraint on existing files is respected.

**Watch for:** Country dropdown options are sourced from an already-filtered response, so active classification or search filters silently collapse the country list (confirmed). `GET /:partnerId/history` is registered after the two `/:partnerId` handlers — routing works now due to Express segment matching, but the grouping invites future mistakes (confirmed). The config panel UI cannot surface or correct threshold validation errors, so a future admin-entered config that fails `validateConfig`'s gap/overlap check produces a 422 with no UI path to resolution (confirmed).

**Verdict**: NEEDS_CHANGES

---

## High-level view

Five weighted criteria each produce a 1–5 rating; NA criteria are excluded and their weight redistributed proportionally across the remaining criteria before scoring. The scoring logic lives entirely in `rankingEngine.js` and runs on demand via `POST /calculate`, which writes a new `PartnerEvaluation` document per partner rather than updating in place, giving a full audit trail.

The route file registers all static paths before `/:partnerId`, so `/config`, `/stats`, and `/calculate` are never shadowed. `GET /:partnerId/history` is placed last in the file, after the two `/:partnerId` handlers. Express correctly routes it because `/abc123/history` does not match `/:partnerId`, but the three partner-scoped routes are split rather than grouped, which makes the file layout a maintenance hazard.

The country filter dropdown is populated from the same response returned by `GET /`. Once a classification or search filter is active, countries belonging to other classifications disappear from the dropdown. A user filtered to "Active" cannot tell from the country list whether Thailand has no Active partners or simply no partners at all.

The config panel lets admins adjust criterion weights but exposes no controls for `ratingThresholds`. Saving sends the full config object with unchanged thresholds, so weight-only edits are safe. However, if thresholds ever become invalid (gap or overlap), `validateConfig` returns a 422 and there is no UI path to view or correct the threshold data.

<details>
<summary>Issues (3)</summary>

1. **Country dropdown collapses under active filters** — Country options are derived from the current filtered response (`data.map(r => r.partner.country)`). Once a classification or search filter is active, countries associated with other classifications disappear. Populate the country list from an unfiltered call or a dedicated endpoint so the dropdown always shows all known countries.

2. **History route grouping** — `GET /:partnerId/history` is registered at the bottom of the file, after `PUT /:partnerId`, instead of immediately following it. No live routing bug exists now, but any middleware change that alters path-matching order could break it. Move it adjacent to the other `/:partnerId` handlers.

3. **Config panel cannot resolve threshold validation errors** — `validateConfig` checks for gaps and overlaps in `ratingThresholds.ratings` arrays but the config UI only exposes weights. If a threshold condition is ever violated (via direct DB edit or future API call), the panel will return a 422 with no way for the admin to identify or fix the bad thresholds. Add read-only threshold display to the panel, or at minimum surface the full error message rather than a generic save failure.

</details>

<details>
<summary>Details</summary>

### Manual override and snapshot recompute

`PUT /:partnerId` merges incoming `criteriaRatings` by `criteriaName` into the existing evaluation, then passes the merged array to `computeScore` using `evaluation.rankingConfigSnapshot` — the config frozen at calculation time — not the live `RankingConfig` document. When an admin adjusts weights between a calculation run and a manual override, the override score remains consistent with the original run's weight distribution. The snapshot is stored as a plain object via `config.toObject()`, decoupled from the live config document.

### Country dropdown and filter interaction

```
fetchRankings() -> GET /api/ranking?classification=Active
setRankings(data)                           // filtered list
setCountries([...new Set(data.map(r => r.partner.country))])  // derived from same list
```

The country set is rebuilt on every `fetchRankings` call, so any active filter that reduces the partner list also reduces the country options. A user filtering by classification first loses the ability to further filter by countries excluded by that classification. This should use a stable country list fetched independently of the current filters.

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
