# Participant Profile and Participation History

The change separates participant data into two layers: a stable `Applicant` profile record and a new `ParticipationHistory` collection that holds per-participation details linked to it by foreign key. This mirrors the existing Partners → RenewalHistory pattern. The 409 hard-block on duplicate names is replaced by a frontend duplicate-check dialog that lets staff decide whether to add a new participation record to an existing profile or create a genuinely new one. A migration script backfills existing applicants with their initial history records.

**Watch for:** The duplicate check matches on student name alone — a confirmed limitation, but it means anyone with a common name triggers the dialog on every new entry. The `"Add to Existing"` path opens the detail modal and immediately calls `handleOpenParticipationForm()` with no `await` guard: if `openDetails` hasn't finished loading before the form opens, the form is linked to `detailApplicant` from the previous render (possible race). The migration script has no dry-run mode and no transaction boundary; a mid-run failure leaves the collection partially populated with no rollback path.

**Verdict**: NEEDS_CHANGES

---

## High-level view

The `check-duplicate` route is registered before `/:id`, avoiding route shadowing. It matches by `studentName` only (the agreed scope), but fires a separate `ParticipationHistory.find` for each matching applicant inside `Promise.all` — an N+1 query that scales poorly with common names. Name-only matching also means high false-positive rates for common names; anyone named "Maria Santos" triggers the dialog on every new entry.

The duplicate dialog's "Add to Existing" handler has a sequencing gap. It calls `openDetails` and then `handleOpenParticipationForm()` immediately after. `openDetails` resets `participations` to `[]` at the top before its async fetches complete, so the form opens with an empty timeline; if the user submits quickly, they won't see the existing records as context.

The migration script uses a per-applicant idempotency check and per-record error handling. A partial run is recoverable on re-run. The gap is that there's no dry-run mode, so operators can't preview the output before writing to production.

The change to `partners.js` — adding `staffOrAdmin` to POST and DELETE renewals — is a behavior change to an existing endpoint that isn't mentioned in the PR. Any viewer-role workflow or test fixture that currently writes renewals will now 403.

---

<details>
<summary>Issues (5)</summary>

1. **"Add to Existing" race condition** — `handleOpenParticipationForm()` is called immediately after `openDetails(match, 'history')` without awaiting the data-load Promise. If `openDetails` hasn't finished setting `detailApplicant` and `participations` by the time the form opens, the form renders against stale state. Chain the call: `await openDetails(match, 'history'); handleOpenParticipationForm();` inside an `async` handler, or gate `handleOpenParticipationForm` on a loaded flag.

2. **Migration has no dry-run and no transaction** — Running the script against a production database with no preview mode is risky. Add a `--dry-run` flag that logs what would be created without writing, and document the expectation that the script is idempotent but not atomic. A partial run leaves some applicants with history records and others without, which the migration check handles on re-run, but operators have no way to validate before committing.

3. **Duplicate check is name-only** — The `check-duplicate` route matches strictly on `studentName` with a case-insensitive exact regex. Any two participants who share a name (confirmed or coincidental) will trigger the dialog. This is the agreed spec, but it means high-false-positive rates for common names. Consider adding at least one secondary field (email or institution) to the query to reduce noise, or document this limitation explicitly for operators.

4. **N+1 query in `check-duplicate`** — The route fetches all name-matched applicants and then issues a separate `ParticipationHistory.find` for each inside `Promise.all`. For typical use this is fine, but a name like "Maria Santos" could match dozens of records and fan out into dozens of DB queries per check. A `$in` aggregation join would eliminate the fan-out.

5. **`partnersjs` renewal write guard is a scope expansion** — The diff silently adds `staffOrAdmin` to `POST /api/partners/:id/renewals` and `DELETE /api/partners/:id/renewals/:renewalId`. This is a security improvement, not a feature addition, and it could break any viewer-role workflow that currently writes renewals. It should be called out explicitly in the PR description and tested against each role before merging.

</details>

<details>
<summary>Details</summary>

### "Add to Existing" sequencing gap

The duplicate dialog's "Yes, add participation to this profile" button runs:

```jsx
onClick={async () => {
  setShowDupDialog(false);
  setShowModal(false);
  await openDetails(match, 'history');
  handleOpenParticipationForm();
}}
```

`openDetails` is `async` and awaited correctly. The gap is that `openDetails` sets `detailApplicant` and then issues four parallel API calls, all inside a `try/finally` that sets `detailLoading = false`. React state updates from `setDetailApplicant` are batched — `detailApplicant` will reflect `match` by the time the `await` resolves, so that part is safe. The actual risk is that `setParticipations([])` is called at the top of `openDetails` before the fetch, and `handleOpenParticipationForm` runs immediately after the `await`, while `participations` could still be an empty array if the `partRes` fetch hasn't resolved yet. Because `showParticipationForm` is set to `true` synchronously and the participation list is loaded asynchronously, the user sees an empty timeline behind the form until the fetch resolves. This is a cosmetic issue in most cases, but if the form is submitted before the load finishes, the timeline won't reflect the existing records as context. The fix is to call `handleOpenParticipationForm()` only after `setParticipations(partRes.data)` has been called — either inside `openDetails` via a callback, or by moving the form-open call to a `useEffect` that fires when `detailLoading` becomes false and `detailTab === 'history'`.

### Migration safety

The script checks for an existing `ParticipationHistory` record per applicant before creating one, so re-running is safe. Per-record errors are caught and logged without aborting the loop. No applicant documents are modified or deleted.

The gap is operational: there's no way to preview what will be created before running. On a 500-record database this matters less, but adding `if (process.argv.includes('--dry-run')) { console.log(...); continue; }` before each `create` call takes five minutes and removes the need to restore from backup if something looks wrong.

### Duplicate check query fan-out

```js
const results = await Promise.all(
  applicants.map(async (a) => {
    const participations = await ParticipationHistory.find({ applicant: a._id })
      .sort({ createdAt: -1 });
    return { ...a.toJSON(), participations };
  })
);
```

Each applicant in the name-match result gets its own round-trip. For a single-match result this is two queries total; for a name with ten matches it's eleven. The equivalent using aggregation:

```js
const results = await Applicant.aggregate([
  { $match: { studentName: regex } },
  { $lookup: { from: 'participationhistories', localField: '_id', foreignField: 'applicant', as: 'participations' } },
]);
```

This is one query regardless of match count, and returns the same shape.

### Partners.js renewal write guard

Pre-existing, any authenticated user (including viewer role) could POST or DELETE renewal records. The diff adds `staffOrAdmin` to both handlers. This is the right security posture — it matches the new participation routes — but it's a behavior change to an existing endpoint that isn't mentioned in the PR description. If any active viewer-role integration or test fixture writes renewals, it will now 403. Worth a deliberate note in the PR.

### CSS class usage

The timeline renders with `.ph-tl-item`, `.ph-tl-dot`, `.ph-tl-card`, `.ph-tl-card-top`, `.ph-tl-title`, `.ph-tl-meta`, `.ph-tl-tags`, `.ph-tl-tag`, `.ph-tl-notes`, `.ph-tl-footer`, `.ph-tl-delete`, `.ph-timeline`, `.ph-timeline-header`, `.ph-timeline-label`, `.ph-timeline-empty`, `.ph-year-filter`, `.ph-log-form`, `.ph-log-form-title`, `.ph-log-grid`, `.ph-log-group`, `.ph-log-full`, `.ph-log-actions` — all present in `PartnerHistory.css`. The dot variant classes `event` and `pending` are reused with slightly different semantic meaning (Ongoing → `event` purple, neither-Completed-nor-Ongoing → `pending` amber), but visually appropriate. The `ph-modal-overlay` and `ph-modal` classes are reused for the duplicate dialog, which keeps the visual language consistent.

</details>

---

<details>
<summary>File map</summary>

| File | What changed |
|---|---|
| `backend/middleware/auth.js` | Added `staffOrAdmin` middleware exported alongside `protect` and `adminOnly` |
| `backend/models/ParticipationHistory.js` | New model: per-participation records linked to Applicant by ObjectId FK |
| `backend/routes/applicants.js` | Added `check-duplicate` GET, participation CRUD routes; removed 409 duplicate block; auto-creates history on POST |
| `backend/routes/partners.js` | Added `staffOrAdmin` guard to POST and DELETE renewal routes |
| `backend/scripts/migrateParticipationHistory.js` | New migration: backfills one ParticipationHistory record per existing Applicant |
| `frontend/src/pages/Applicants.jsx` | Added Participation History tab with timeline UI, inline form, duplicate-check dialog |

Full diff: `git -C .worktrees/participant-profile-history diff main...HEAD`

</details>
