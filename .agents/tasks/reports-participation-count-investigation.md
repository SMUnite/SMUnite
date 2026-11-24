# Investigation: Do Reports/Statistics count ParticipationHistory records?

## Summary answer

**Yes, the reports are partially broken.** Every participant-related statistic in the Reports module is computed from the **Applicant** model only; none of the report routes query **ParticipationHistory**. Two consequences:

1. **New participants (new profile)** are still counted, because `POST /api/applicants` still saves `mobilityType`, `programType`, `schoolYear`, `globalMobilityAwardQualifier` on the Applicant document and merely mirrors a ParticipationHistory record alongside it.
2. **Participations added via "Record under existing profile"** (`POST /api/applicants/:id/participations`) create *only* a ParticipationHistory record. The Applicant document is never updated, so those participations are **completely invisible** to all report counts, the enrollment trend, the mobility/program breakdowns, the award-qualifier count, and the applicants CSV export. The frontend (Applicants.jsx line ~434, `dupChoice === 'existing'` branch) posts the full form payload to `/applicants/:id/participations`, confirming nothing touches the Applicant.

Additionally, even for new profiles the semantics drifted: an Applicant row now represents *one person* (potentially many participations), so "outbound/inbound counts" silently became "unique persons whose *first/current* record is outbound/inbound" rather than participation counts.

## Evidence

### 1. Report routes query Applicant only

`backend/routes/reports.js`:
- Requires `Applicant` (line 4) but **never imports `ParticipationHistory`** (imports at lines 3-11: Partner, Applicant, Document, Event, Membership, ChedActivity, ActivityLog, ApplicationForm).
- `GET /api/reports/summary`:
  - `applicantsByProgram`: `Applicant.aggregate([$group: {_id:'$programType'}])`
  - `applicantsByMobility`: `Applicant.aggregate([$group: {_id:'$mobilityType'}])`
  - `outbound` / `inbound` / `faculty` / `foreignVisitors`: `Applicant.countDocuments({ mobilityType: ... })`
  - `awardQualifiers`: `Applicant.countDocuments({ globalMobilityAwardQualifier: true })`
- `GET /api/reports/enrollment-trend`: aggregates `Applicant` grouped by `schoolYear` + `mobilityType`.
- `GET /api/reports/dashboard`: `totalApplicants = Applicant.countDocuments()`.
- `GET /api/reports/export/applicants`: one CSV row per `Applicant.find().lean()` using Applicant's legacy fields (`mobilityType`, `programType`, `activityStatus`, `schoolYear`, checklist booleans...). Extra ParticipationHistory records never appear.
- `GET /api/reports/export/documents` populates `d.applicant?.studentName` from Applicant — fine.

`backend/routes/applicants.js` `GET /api/applicants/stats` (used by the Participants page): `total`, `inbound`, `outbound`, `accepted`, `pending`, `awardQualifiers` all from `Applicant.countDocuments(...)`.

Frontend consumers: `Reports.jsx` reads `/reports/summary` (line 233) and `/reports/enrollment-trend` (line 237); `Applicants.jsx` reads `/applicants/stats` (line 223); `Dashboard.jsx` reads `/reports/dashboard` (line 64).

### 2. The write paths

- `POST /api/applicants` (applicants.js ~line 141): creates the Applicant with the full body (so Applicant keeps `mobilityType`, `programType`, `schoolYear`, etc.), then mirrors an initial ParticipationHistory. **Counted by reports.**
- `POST /api/applicants/:id/participations` (applicants.js ~line 275): `ParticipationHistory.create({ ...req.body, applicant: req.params.id, ... })` — no update to the Applicant document. **Not counted by any report.**
- `PUT /api/applicants/:id/participations/:histId` and the DELETE sibling: also ParticipationHistory-only.
- `backend/scripts/migrateParticipationHistory.js` backfilled one ParticipationHistory per existing Applicant — so pre-refactor data is present in ParticipationHistory too, which means the data needed to fix the reports already exists for old records.

### 3. Question 4 — are "record under existing" participations missing?

Yes. Concretely: if a user records a second, third, … participation for an existing person with a new school year / program / mobility type, then:
- `applicantsByProgram`, `applicantsByMobility` ignore it,
- `outbound/inbound/faculty/foreignVisitors` counts ignore it,
- the enrollment trend for that school year ignores it,
- `awardQualifiers` ignores a `globalMobilityAwardQualifier: true` on the participation record,
- the applicants CSV export has no row for it.

Only `totalApplicants`/`totalPartners`-style "unique persons" numbers are arguably still correct (they should count persons, not participations).

### 4. Fields available on ParticipationHistory for reports

`backend/models/ParticipationHistory.js` has everything the reports need, mirroring the Applicant legacy fields:
- `applicant` (ref), `schoolYear`, `programType`, `activityName`
- `mobilityType` (same 4-value enum: Outbound Filipino Students, Inbound Foreign Students, IZN Involvement of Faculty, Foreign Visitors)
- `activityType` / `activityTypeOther`, `activityStatus` (Planned/Ongoing/Completed), `activityStartDate` / `activityEndDate` / `dateOfActivity`
- `platform`, `natureOfInvolvement`, `partnerInstitution` / `partnerInstitutionName`, `sendingInstitution`
- checklist booleans: `narrativeReport`, `evaluation`, `socialMediaChecklist`, `chedIASRegistration`, `chedR02Submission`, `chedEndorsement`
- `globalMobilityAwardQualifier`, `awardReceived`, `iznAwardReceived`
- `status` (New/Under Review/Accepted/Rejected), `recordedBy/Name`, timestamps.

Note: Applicant's legacy `mobilityType` had a **default** `'Outbound Filipino Students'`; ParticipationHistory's `mobilityType` has no default — treat missing as unknown rather than outbound when migrating queries.

## Conclusions

- Reports are **not** re-factored to the new model; they still count Applicant documents.
- Broken counts for any participation that exists only as a ParticipationHistory record (the "Record under existing" path, and any future edit of a person's later participations).
- The correct source of truth for participation-based statistics is ParticipationHistory; Applicant should remain the source for unique-person counts and person-level attributes (name, course, school).

## Recommended fix

1. **`GET /reports/summary`** (backend/routes/reports.js): switch `applicantsByProgram`, `applicantsByMobility`, `outbound/inbound/faculty/foreignVisitors`, and `awardQualifiers` to ParticipationHistory aggregations (`ParticipationHistory.aggregate([...])` / `countDocuments`), counting one per participation record. Add a new `uniqueParticipants` (Applicant.countDocuments) if the UI wants the person-level number, and keep `totalApplicants` in `/reports/dashboard` as the unique-person count.
2. **`GET /reports/enrollment-trend`**: aggregate ParticipationHistory by `schoolYear` + `mobilityType` instead of Applicant. Keep the legacy-value mapping ('Outbound'/'Inbound') only if old Applicant rows are still expected to contribute; since the migration backfilled ParticipationHistory, dropping the legacy mapping is fine, but keep it for safety.
3. **`GET /reports/export/applicants`**: export one row per ParticipationHistory (joining `applicant` for name/course/school), or add a separate `export/participations` endpoint; keep a person-level export if needed.
4. **`GET /api/applicants/stats`** (applicants.js): decide semantics — `total` should stay unique persons (Applicant), but `inbound`/`outbound`/`awardQualifiers` should count ParticipationHistory records.
5. **Dashboard** (`/reports/dashboard` `totalApplicants`): no change needed — it counts unique participants, which is correct as a person count; optionally add `totalParticipations` from ParticipationHistory.
6. Include the migration guarantee: run `backend/scripts/migrateParticipationHistory.js` before switching the queries so pre-refactor data exists in ParticipationHistory (it already exists as a script).

Nothing was implemented; this is investigation only.
