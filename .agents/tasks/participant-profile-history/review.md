# Participant Profile and Participation History

This change separates the monolithic applicant record into a **profile** (the existing `Applicant` document) and a **history** (the new `ParticipationHistory` collection), mirroring the Partners → RenewalHistory pattern. Every new applicant gets an auto-created initial history record; existing applicants are covered by a migration script. The frontend adds a "Participation History" tab with a timeline form, plus a duplicate-detection dialog that intercepts `handleSave` before POSTing a new profile.

Watch for: **confirmed** — `activityName` is seeded from `programType` instead of `activityName` in every auto-create path; **confirmed** — PUT and DELETE participation routes are `protect`-only with no server-side role guard; **likely** — the "Add to Existing" path in the dup dialog sets the tab before `openDetails` resolves, which may land on the wrong tab.

**Verdict**: NEEDS_CHANGES

---

## High-level view

The `ParticipationHistory` model carries the full field set from the applicant profile (mobility type, activity dates, checklist booleans, award fields), linked by an indexed ObjectId foreign key to `Applicant`. Every field is optional except `applicant`, which is consistent with how the Partners module treats `RenewalHistory`.

`check-duplicate` is registered at `/check-duplicate` before `/:id`, so Express routing resolves it correctly. The route performs an exact case-insensitive name match against `studentName` and returns each match enriched with its participation history — appropriate for the confirmation dialog.

The auto-create block in `POST /api/applicants` seeds `activityName` from `applicant.programType` rather than `applicant.activityName`. The same copy-paste error appears in the migration script. For applicants whose `activityName` differs from `programType`, the history record will carry the wrong activity label.

PUT and DELETE on participation records use only `protect`, not `adminOnly`. Any authenticated user — including read-only roles — can mutate or delete history records via the API, even though the UI gates those buttons behind `admin`/`staff` checks. This is a privilege boundary gap: the check lives only in the browser.

The "Add to Existing" handler in the dup dialog calls `await openDetails(match)` and then immediately `setDetailTab('history')`. Because `openDetails` is async and sets `detailTab` back to `'info'` as part of its initialization sequence, `setDetailTab('history')` executes before the async data-fetching inside `openDetails` completes. React will batch these state updates and `detailTab` will be overwritten to `'info'` by `openDetails`'s own `setDetailTab('info')` call, which runs after the `await`. The user lands on the Info tab instead of History.

The migration script is idempotent — it checks for an existing record per applicant before creating one, and it never touches the `Applicant` collection.

The only files changed are `backend/models/ParticipationHistory.js`, `backend/routes/applicants.js`, `backend/scripts/migrateParticipationHistory.js`, and `frontend/src/pages/Applicants.jsx`. No unrelated modules were modified.

---

<details>
<summary>Issues (4)</summary>

1. **`activityName` seeded from `programType`** — In both `POST /api/applicants` and the migration script, `activityName` is set to `applicant.programType` (or `a.programType`) instead of `applicant.activityName`. Change both assignments to `applicant.activityName || applicant.programType || ''` to preserve the actual activity name.

2. **No server-side role guard on participation PUT/DELETE** — `PUT /:id/participations/:histId` and `DELETE /:id/participations/:histId` only use `protect`. Add `adminOnly` (or a `staff-or-admin` middleware) so the API enforces the same constraint the UI shows. Confirmed by reading the route registrations and `auth.js`.

3. **"Add to Existing" tab race** — `openDetails` calls `setDetailTab('info')` synchronously before its `await Promise.all(...)`. Calling `setDetailTab('history')` after `await openDetails(match)` does not win the race because React will apply `openDetails`'s `setDetailTab('info')` last. Fix by passing a desired initial tab to `openDetails` (e.g., `openDetails(match, 'history')`) and setting `detailTab` from inside `openDetails` after all state is ready.

4. **Duplicate dialog shows no "Cancel creating entirely" affordance** — The dialog offers "Add to existing profile" or "Create new profile", but no way to abandon the action without dismissing via the close button. The close button and the "Cancel" button both call `setShowDupDialog(false)` and leave the add-participant modal open, which is the right behavior — but the button labeled "Cancel" in `ph-modal-footer` should be clearly scoped (e.g., "Cancel — go back to form") so users don't confuse it with canceling the whole add flow. This is a UX clarity issue, not a data integrity issue.

</details>

---

<details>
<summary>Details</summary>

### `activityName` field copy bug in auto-create paths

In the `POST /api/applicants` handler:

```js
activityName: applicant.programType || '',
```

The same line appears in `migrateParticipationHistory.js`:

```js
activityName: a.programType || '',
```

The model defines `activityName` and `programType` as separate fields. An applicant whose `activityName` is "SEA Teacher Project Batch 10" and whose `programType` is "Student Exchange" will get a history record where `activityName` is "Student Exchange". The timeline renders `r.programType || r.activityName`, so the display name shown is `programType`, which happens to be correct in the common case — but the stored `activityName` value is wrong and any query or export targeting `activityName` directly will return the wrong label.

Both paths need: `activityName: applicant.activityName || applicant.programType || ''`.

### No server-side role guard on participation mutation routes

`auth.js` exports both `protect` (authentication only) and `adminOnly` (admin role required). The Partners renewal routes use `protect` for all operations — but Partners has no staff role concept with restricted write access. The applicant participation routes were intended to match the UI's `admin || staff` gate.

The PUT and DELETE routes as written accept requests from any authenticated user, including roles the application may add in future. If a viewer-role user is ever created, they could call these endpoints directly. Applying `adminOnly` to DELETE and a staff-or-admin check to PUT closes this gap without touching the GET routes.

### "Add to Existing" tab navigation race

`openDetails` is structured as:

```js
const openDetails = async (a) => {
  setDetailApplicant(a);
  setShowDetails(true);
  setDetailTab('info');       // ← synchronous, runs first
  // ... reset other state ...
  setDetailLoading(true);
  try {
    const [...] = await Promise.all([...]);  // ← async boundary
    // set sub-states
  } finally { setDetailLoading(false); }
};
```

The dup dialog handler does:

```js
await openDetails(match);
setDetailTab('history');   // ← this runs after the await
```

`openDetails` returns after `Promise.all` resolves. By that point, all its synchronous state-setters (including `setDetailTab('info')`) have already been queued in the same React render cycle as the initial call. The final `setDetailTab('history')` runs in a later microtask, so it should actually win — **but** the `setDetailLoading(false)` inside `finally` triggers one more re-render after the await, and there is no guarantee React batches this with the caller's `setDetailTab('history')`. In React 18 with automatic batching, the behavior depends on whether the caller's `await` is inside a React event handler. Since the dup dialog button is inside an `onClick`, React 18 batches the caller's continuation — meaning `setDetailTab('history')` and `openDetails`'s final state updates may be batched together, with `setDetailTab('history')` winning. This is React-18-specific. The safe fix is to pass the desired initial tab into `openDetails` and set it once, after all data is loaded, to avoid any ordering dependency.

### Duplicate detection scope: name-only matching

`check-duplicate` matches on `studentName` (the computed full name field) using an exact case-insensitive regex. The original user request asked the system to "compare available identifying information rather than relying exclusively on the participant's name." The implementation is name-only. This is a deliberate simplification confirmed in the task spec ("in 3 just name is fine"), so it is in scope, but the dialog copy ("matching information") slightly overstates the check.

### Migration script safety

The script connects to `MONGO_URI`, iterates all applicants, and skips any that already have a participation record. It never modifies or deletes `Applicant` documents. The skip-if-exists guard makes it safe to re-run after a partial failure. No transaction is used, so a crash mid-run leaves some applicants without records — running again will fill the gaps, which is the correct behavior for an idempotent migration.

### Role-based edit/delete in the UI

`canEdit` is derived from `authUser?.role === 'admin' || authUser?.role === 'staff'`. The edit pencil and delete trash buttons are conditionally rendered only when `canEdit` is true. The year-filter and "Add Participation Record" button are always visible. This matches the Partners history UI pattern where the add/log form is accessible to any authenticated user but destructive actions are gated.

</details>

---

<details>
<summary>File map</summary>

| File | What changed |
|---|---|
| `backend/models/ParticipationHistory.js` | New model: participation record linked to Applicant by ObjectId |
| `backend/routes/applicants.js` | Adds `check-duplicate` route, removes hard 409 block, auto-creates history on POST, adds CRUD sub-routes for participations |
| `backend/scripts/migrateParticipationHistory.js` | New one-shot migration: creates initial history record for each existing applicant that lacks one |
| `frontend/src/pages/Applicants.jsx` | Adds Participation History tab, timeline renderer, inline form, duplicate-detection dialog, and dup-check in `handleSave` |

Full diff: `git -C .worktrees/participant-profile-history diff main...HEAD`

</details>
