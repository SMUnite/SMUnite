# Follow-up pass: prior findings fixed in participation report counts

This pass reviews the follow-up commit that addressed the previous review of the Reports/ParticipationHistory merge. All four blocking findings from that review were fixed: accepted/pending in `/api/applicants/stats` now read the Applicant profile status instead of "any history record ever", award qualifiers are deduplicated per unique person, applicant deletion cascades to ParticipationHistory (with orphaned history records also filtered in the merge helper), and school-year strings are normalized to an ASCII hyphen so trend buckets no longer split on the en dash. Response shapes of `/api/applicants/stats`, `/summary`, `/enrollment-trend`, and the applicants CSV export are unchanged. What remains is one minor asymmetry in the merge helper that does not block shipping.

**Watch for:** synthetic participations for Applicants that have no history records get no date-derived school-year fallback, so such a participant counts in totals and mobility figures but silently drops out of the enrollment trend. Confirmed as a code asymmetry; whether it bites depends on whether history-less Applicants with `activityStartDate` but no `schoolYear` exist, which the auto-create and migration paths make unlikely.

**Verdict**: APPROVED

## High-level view

The accepted/pending fix takes the right one of the two options the prior review offered: profile status alone. The profile is what status updates write to, the initial auto-created history record always says `New`, and counting "any record ever" is the wrong predicate for a state that evolves, so counting from the profile restores the original semantics of those two figures while `total`, `inbound`, `outbound`, and `awardQualifiers` continue to come from the merged participation set.

The deletion gap is closed from both sides: the delete route now cascades, and `getMergedParticipations()` additionally filters history records whose parent profile is gone, so the already-orphaned records created before the cascade existed also stop counting. School years are normalized to an ASCII hyphen at the merge boundary, which is the single point both the trend and the export read from, so the en-dash/hyphen split is gone everywhere those stats flow.

Award qualifiers are back to a per-person count, with a person qualifying via either the profile flag or any flagged participation. The remaining asymmetry: history records with an empty `schoolYear` fall back to a date-derived year from `activityStartDate`/`activityEndDate`, but synthetic entries for history-less Applicants only read `a.schoolYear`, with no fallback, even though the Applicant model carries the same activity date fields.

<details>
<summary>Issues (1)</summary>

1. **No school-year fallback on synthetic participations** (confirmed asymmetry, likely no live impact) — in `getMergedParticipations()`, history records get `getSchoolYear(h.activityStartDate || h.activityEndDate)` when `schoolYear` is empty, but the synthetic entry for a history-less Applicant only uses `normalizeSchoolYear(a.schoolYear)`, so an empty value yields no year and the participant is excluded from the enrollment trend while still counting in totals and mobility. Add the same date fallback (`a.activityStartDate || a.activityEndDate`) to the synthetic push, or confirm no such Applicants exist given the auto-create and migration backfill.

</details>

<details>
<summary>Details</summary>

### Accepted/pending restored to profile semantics

`/api/applicants/stats` now counts `accepted` and `pending` with two `countDocuments` queries on the Applicant profile status, dropping the `ParticipationHistory.distinct` OR that the initial history record (`status: 'New'` on every profile) was inflating. This matches what those figures meant before the merge work, and the participation-derived figures (`inbound`, `outbound`, `awardQualifiers`) still come from the merged set, so the task's requirement that participations count is preserved where it applies. One behavioral note: a participation record created via "Record under existing profile" with its own `status` of `Accepted` no longer influences the person-level `accepted` figure — that status now only surfaces in the CSV export's "App. Status" column. That is consistent with the prior review's recommendation and with profile status being the single source for person-level state.

### Deletion cascade plus orphan filter

The delete route removes the profile then `deleteMany`s its history, and the merge helper filters history records whose `applicant` is not in the loaded Applicant set. The belt-and-suspenders pairing matters: the cascade only prevents future orphans, while the filter removes the ones already created before this commit. Both are in place, so deleted applicants no longer contribute to any statistic or export row. `withHistory` is still computed from the unfiltered history list, but orphaned records' parents are gone by definition, so no Applicant is wrongly suppressed from the synthetic path.

### School-year normalization

`normalizeSchoolYear` maps en/em dashes to ASCII hyphens and trims, and it is applied to both the stored history value and the synthetic Applicant value at the merge boundary. `getSchoolYear` now derives hyphenated years, and since the trend and export read only the normalized `p.schoolYear`, the split-bucket problem is fixed at the source. The separate `getSchoolYear` in `reports.js` used by `events-by-year` still emits en-dashed years, but that endpoint and its school-year list are untouched by this change and were not part of the task. The only asymmetry is the one flagged above: histories get a date fallback when `schoolYear` is empty, synthetic entries do not, despite the Applicant model carrying `activityStartDate`/`activityEndDate`. In practice the synthetic path is a safety net (the create route and the migration script both seed an initial history record), so a history-less Applicant with activity dates but no school year should not occur; the fix is a one-liner if you want the symmetry anyway.

### Award qualifiers per person

Both `/summary` and `/api/applicants/stats` build a `Set` of applicant IDs, adding the ID when any participation is flagged and again from the profile flag, then report the set size. The `Map.forEach` argument order is used correctly (value, then key), so the IDs are the stringified `_id` values the set was seeded with. A person flagged on both the profile and a participation record now counts once, restoring the original person-count semantics.

### Verification and shape compatibility

Per the commit message, `node --check` passed on all three backend files, all three modules load under node, the frontend build completed with 0 errors, and the rebuilt dist is committed — matching the coder's recorded results, which I did not re-run. Shape compatibility holds: `/api/applicants/stats` still returns exactly `total, inbound, outbound, accepted, pending, awardQualifiers`; `/summary` keeps its key set; the trend rows keep `schoolYear, Outbound, Inbound, Faculty, Visitors, total, pctChange`; the CSV headers are unchanged. Still not tested: no automated coverage for any of these endpoints; a small seeded-dataset assertion on `/stats` (one accepted profile, one new) and one trend row after a cascade delete would lock in the semantics this pass established.

</details>

<details>
<summary>Files changed</summary>

- `backend/routes/applicants.js` — `/stats` accepted/pending from profile status, award qualifiers deduplicated per person, delete route cascades to ParticipationHistory.
- `backend/routes/reports.js` — `/summary` award qualifiers deduplicated per person via the merged set and profile map.
- `backend/utils/participations.js` — school-year normalization to ASCII hyphen, orphaned history records filtered, `normalizeSchoolYear` exported.
- `frontend/dist/*` — rebuilt bundle (hash-named chunks and index.html).

Full diff of this pass: `git show c7189e18 -- backend`. The original feature landed across the commits up to `8b7c9f72`; see the prior review for that scope.

</details>
