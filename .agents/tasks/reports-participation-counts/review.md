# Participation history merged into all Reports statistics

The Reports module previously counted only Applicant documents, so participations added via "Record under existing profile" were invisible to every statistic. This change introduces a shared helper, `getMergedParticipations()` in `backend/utils/participations.js`, that produces one entry per ParticipationHistory record plus one synthetic entry for each Applicant that has no history records, and rewires `/api/reports/summary`, `/api/reports/enrollment-trend`, `/api/reports/export/applicants`, and `/api/applicants/stats` to count from that merged set. Total participants stays a unique-Applicant count, response shapes are unchanged, and the frontend dist was rebuilt. The merge design is sound and the fallback for history-less Applicants is a correct safety net, but the accepted/pending logic has a real counting bug and two smaller gaps remain.

**Watch for:** the `pending` count in `/api/applicants/stats` is inflated to roughly the whole participant base, because every Applicant gets an initial history record with status `New` and the new query counts any person with any `New`/`Under Review` history record. Also: deleting an Applicant leaves orphaned history records that now count forever, and derived school years use an en dash while user-entered ones use a hyphen, splitting trend buckets.

**Verdict**: NEEDS_CHANGES

## High-level view

The merge strategy makes ParticipationHistory the source of truth: every history record is a participation, and Applicants without any history get one synthetic participation each so nothing that pre-dates the history feature is dropped. Because the backend auto-creates an initial history record on every new Applicant and a migration script backfills older ones, the synthetic path is a safety net rather than the main path, which keeps double-counting out. All four touched endpoints funnel through the same helper, so the counting rules live in one place.

The mobility, program, and trend statistics correctly count participations instead of profiles, with legacy `Outbound`/`Inbound` enum values still folded into the modern buckets. The export now emits one CSV row per participation with identity fields joined from the parent Applicant, keeping the same columns. `total` remains a unique-profile count, matching the task requirement.

The weak spot is the accepted/pending logic in `/api/applicants/stats`: it counts a person as pending if they have *any* history record in `New`/`Under Review`, and since the auto-created initial record is always `New`, essentially every participant is pending. Two cleanup gaps also become visible now that history records drive the counts: applicant deletion orphans history records (which now count), and derived school years use a different dash character than user-entered ones, which splits trend buckets for the same year.

<details>
<summary>Issues (4)</summary>

1. **Pending count inflated by initial history records** — every Applicant auto-creates a ParticipationHistory with status `New` at creation, so `phPending` contains almost every person and `pending` approximates the total participant count. Base the count on the profile status only, or on the person's latest participation status, instead of "any record".
2. **Orphaned participation records counted after profile deletion** — `DELETE /api/applicants/:id` leaves ParticipationHistory documents behind, and the merged stats now count deleted applicants' participations and emit CSV rows with blank identity. Delete the history on applicant removal, or skip history records with no parent in `getMergedParticipations()`.
3. **School-year dash mismatch splits trend buckets** — `getSchoolYear()` derives `2024–2025` with an en dash, while user-entered school years use an ASCII hyphen (`e.g. 2024-2025` placeholder), so the same year can appear as two buckets and sort inconsistently. Normalize both derived and stored values to one format (ASCII hyphen is the safer choice given existing data).
4. **Award qualifiers counted per participation, not per person** — `awardQualifiers` in both `/api/reports/summary` and `/api/applicants/stats` increments once per flagged participation, whereas it used to count flagged profiles. A person flagged on the profile and again on added records counts twice. Deduplicate on `applicantId`, or confirm per-participation counting is intended.

</details>

<details>
<summary>Details</summary>

### Merge design: ParticipationHistory as source of truth

`getMergedParticipations()` loads all history records and all Applicant profiles in parallel, tags each history entry with `applicantId`, fills in a missing `schoolYear` by deriving it from the activity dates (Philippine June–May convention), and appends a synthetic participation for every Applicant with no history records. The design leans on two invariants that both hold in this codebase: `POST /api/applicants` auto-creates an initial history record mirroring the new profile, and `backend/scripts/migrateParticipationHistory.js` backfills the same record for pre-existing Applicants. So the synthetic path is exercised only for profiles whose history records were all deleted, and an Applicant's original participation is never counted twice — once via history, never additionally as a synthetic entry. All four endpoints funnel through this single helper, which keeps the counting rules in one place; the mobility matching correctly folds the legacy `Outbound`/`Inbound` enum values into the modern buckets, preserving the previous `outbound + legacyOutbound` behavior in the summary counts.

### Enrollment trend and program/mobility breakdowns

`/enrollment-trend` pivots the merged participations by school year and mobility type, replacing the Applicant-only aggregation, and `/summary`'s `applicantsByProgram` and `applicantsByMobility` are now counts over participations. The participation form requires a program/activity name and always sets a mobility type, so added records land in real buckets rather than an empty-string group. One formatting gap: the derived school year uses an en dash (`2024–2025`) while the form's placeholder and existing stored values use an ASCII hyphen (`2024-2025`). Since `schoolYear` is a free-text field, the same academic year ends up as two distinct keys in `yearMap`, producing two chart bars for one year and an inconsistent sort. Normalizing every school-year string (derived and stored) to a canonical hyphen form inside `getMergedParticipations()` fixes both the split and the sorting.

### Accepted/pending person counting bug in /api/applicants/stats

The intent is right — count a person as accepted/pending when either the profile or a participation record says so. The implementation collects `ParticipationHistory.distinct('applicant', { status: ... })` and ORs it with the profile status query. The problem is that the initial history record is created with `status: applicant.status || 'New'`, and applicants are created with status `New` by default and typically move to `Accepted` later via a profile update that never touches the history record. So nearly every participant, including fully accepted ones, has a `New` history record, lands in `phPending`, and the `pending` figure inflates toward the total participant count. The same OR structure can also mark a `Rejected` profile as accepted if an old history record ever held `Accepted`. Counting off the person's latest participation status (or the profile status alone, if that's the intended semantics) removes both effects; "any record ever" is the wrong predicate for a state that evolves over time.

### Applicant deletion orphans history records

`DELETE /api/applicants/:id` removes the profile but no route or script anywhere deletes the associated ParticipationHistory documents (there is no `deleteMany` on that model in the backend). Before this change the orphaned records were invisible because reports read Applicant only. Now every statistic and the CSV export walk the full history collection, so a deleted applicant's participations keep counting in `inbound`/`outbound`, the trend, and `awardQualifiers`, and the export emits rows whose identity columns are empty because the parent lookup misses. Either cascade the delete to history records, or filter history entries whose `applicant` is not in `applicantsById` inside the merge helper.

### Applicants CSV export

`/export/applicants` now writes one row per participation, joining identity fields (name, course, school) from the parent Applicant and taking participation-specific fields (school year, mobility, activity, dates, status) from the record itself, with sensible fallbacks to the participation's own values when there's no parent. The header row is byte-identical to the old one, so downstream consumers of the CSV are unaffected. Rows for orphaned records (see above) come out with blank names, which is how the deletion gap surfaces in the export.

### Award qualifier counting granularity

`awardQualifiers` used to count profiles with `globalMobilityAwardQualifier: true`; it now increments per flagged participation. The initial history record copies the profile flag, so a flagged person counts once through history, but each additional participation record that also carries the flag counts again — the participation form doesn't expose the field, so this needs the flag to be set via the API or the edit form to trigger, which makes it unlikely in normal use but still a semantic change from a person count to a participation count. Deduplicating on `applicantId` restores the original meaning.

### Performance of the merged loads

`getMergedParticipations()` loads every history record and every Applicant into memory on each call to the three report endpoints and the stats endpoint, where the old code ran small aggregations. At this application's scale (single institution, hundreds to low thousands of records) that's acceptable, but the summary endpoint now holds both full collections while it also awaits six more queries. If participation volume grows, projecting only the fields the counters read would keep the endpoint lean without changing any output.

### Verification and response-shape compatibility

Per the commit message, the coder ran `node --check` and module loads on all three backend files and a clean frontend build, with the dist rebuilt and pushed. Response shapes were preserved where the task required it: `/api/applicants/stats` returns the same six keys, `/summary` keeps `outbound`/`inbound`/`faculty`/`foreignVisitors`/`awardQualifiers` (now participation counts that subsume the legacy values previously added separately), and the CSV headers are unchanged. Not tested: no automated coverage exists for any of these endpoints, so the pending-inflation bug in particular had no test to catch it — the stats endpoint is the one place where a small assertion on a seeded dataset (one accepted person, one new person) would have failed immediately.

</details>

<details>
<summary>Files changed</summary>

- `backend/utils/participations.js` (new) — `getMergedParticipations()` merge helper and `getSchoolYear()` derivation.
- `backend/routes/reports.js` — `/summary`, `/enrollment-trend`, `/export/applicants` re-counted from merged participations.
- `backend/routes/applicants.js` — `/stats` reworked: participation-based inbound/outbound/awardQualifiers, person-based accepted/pending, `total` unchanged.

Full diff: `git diff 82965a44 HEAD -- backend` (the fix landed across the `auto: save changes` checkpoints preceding the final annotated commit).
