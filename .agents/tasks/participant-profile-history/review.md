# Participant Profile and Participation History

This feature separates the existing flat Applicant document into a profile-plus-history structure, following the Partners → RenewalHistory pattern. A new `ParticipationHistory` Mongoose model stores per-participation records linked to an `Applicant` via a foreign key. Routes and UI for CRUD on those records are added, the old hard-409 duplicate block is removed and replaced by a frontend duplicate-detection dialog, and a migration script backfills existing applicants. The design closely mirrors the Partners module in model shape, route layout, and timeline UI.

**Watch for:** The duplicate-detection flow silently swallows network errors and falls through to `_doSave` (confirmed, line 399); the "Add to Existing" button in the dup dialog calls `handleOpenParticipationForm()` immediately after `await openDetails()`, but `setDetailTab` is set inside the async try block so a timing gap exists where the form opens before the tab is visible (likely); POST `/:id/participations` has no `staffOrAdmin` guard while PUT and DELETE do, leaving unauthenticated-role users able to add records (confirmed); the migration script has no dry-run mode and no transaction, so a mid-run failure leaves the database partially migrated without clear recovery path (confirmed).

**Verdict**: NEEDS_CHANGES

---

## High-level view

The `ParticipationHistory` model is a faithful, field-for-field mirror of the applicant's existing data shape, with the same enums and an `applicant` ObjectId foreign key matching the `partner` key in `RenewalHistory`. All required fields are present with correct types.

The `/check-duplicate` route is registered at line 107, before the `/:id` wildcard at line 128, so there is no route-shadowing risk. The duplicate-check query matches against `studentName` using a full-string anchored regex, consistent with how the applicant form constructs `studentName` via `buildFullName`.

The POST `/api/applicants` auto-create block mirrors the RenewalHistory pattern exactly: the applicant is created first, then the history record is created synchronously. A failure in the history create does not roll back the applicant create; this is the same behavior as the Partners module and is an accepted pattern here.

The migration script iterates all Applicant documents, skips any that already have at least one ParticipationHistory record, and creates one from the applicant's own fields. It is additive-only — no applicant data is deleted or modified. The skip-if-exists guard makes it safe to re-run, but partial failures mid-run will leave some applicants with no history record and no log of which ones.

The frontend Participation History tab renders the timeline using `.ph-tl-item`, `.ph-tl-dot`, `.ph-tl-card`, `.ph-tl-title`, `.ph-tl-meta`, `.ph-tl-tags`, `.ph-tl-notes`, `.ph-tl-footer`, and `.ph-tl-delete` CSS classes from the imported `PartnerHistory.css`. The year-filter and empty-state rendering match the Partners history panel pattern.

The duplicate-detection dialog renders matching profiles with their participation history and offers two paths: add a participation to the matched profile, or create a new one. The `staffOrAdmin` middleware added to `auth.js` correctly gates PUT and DELETE on participation records. POST is unguarded beyond `protect`, which is inconsistent with the mutation semantics.

---

<details>
<summary>Issues (5)</summary>

1. **Duplicate-check error silently bypassed** — The `catch` block at line 399 discards the error and calls `_doSave()`, meaning a 500 from the duplicate-check endpoint (e.g. DB timeout) silently creates a new applicant instead of showing an error. Log the error and surface a toast or inline message; don't bypass to save.

2. **POST `/:id/participations` missing `staffOrAdmin` guard** — PUT and DELETE on participation records require `staffOrAdmin`, but POST does not (confirmed, line 273 vs lines 298 and 313). A viewer-role user can add participation records. Add `staffOrAdmin` to the POST route.

3. **Race condition: form opens before tab is active** — In the dup dialog "Add to existing" handler, `handleOpenParticipationForm()` is called synchronously after `await openDetails()`. `openDetails` sets `setDetailTab(initialTab)` inside the try block, but React state batching means the tab state and `showParticipationForm` state may render out of step, potentially showing the form in the wrong tab context. Verify by testing the flow; if the form renders on the Info tab, move `setDetailTab` before the async data fetch.

4. **Migration has no transaction and no progress log on partial failure** — If `ParticipationHistory.create` throws for a specific applicant midway through the loop, the script logs only the final counts for completed applicants and exits with an error. Any applicants processed after the failure point are skipped silently. Add a per-document try/catch that logs the failed `_id` and continues rather than halting the entire run.

5. **`staffOrAdmin` not applied to renewal/partner mutations for parity** — The existing partners routes use only `protect` for POST/PUT/DELETE on renewals (confirmed in partners.js). The new participation routes introduced `staffOrAdmin` on mutations, which is a stricter posture than the Partners module. This isn't a defect but a deliberate inconsistency — confirm it is intentional, or apply the same guard to partner renewal mutations for consistency.

</details>

---

<details>
<summary>Details</summary>

### Duplicate-detection: check bypassed on error

The `handleSave` function calls `GET /applicants/check-duplicate` and, if the response has results, shows the dialog and returns early. The `catch` block catches any error from that request and silently falls through to `_doSave()`:

```js
} catch (_) {
  // If the check fails, proceed normally so it doesn't block saves
}
setDupCheckLoading(false);
```

The intent is to avoid blocking a save if the check endpoint is temporarily unavailable. The problem is that any server-side error — including an error that itself returned a partial match list — bypasses the duplicate check entirely and creates the applicant. At minimum the error should be logged and the user shown a warning that the duplicate check couldn't be completed so they can decide whether to proceed.

### POST participation route missing role guard

The four participation routes are:

```
GET    /:id/participations          → protect
POST   /:id/participations          → protect          ← only viewer-accessible write
PUT    /:id/participations/:histId  → protect + staffOrAdmin
DELETE /:id/participations/:histId  → protect + staffOrAdmin
```

A user with the `viewer` role can add a participation record but not edit or delete it. The UI's `canEdit` check prevents the form from rendering for viewers, but that's a UI guard only. Any HTTP client can POST directly to the endpoint. Add `staffOrAdmin` to the POST route to match the mutation guards on PUT and DELETE.

### "Add to existing" timing gap

The dup dialog's "Yes, add participation to this profile" handler is:

```js
onClick={async () => {
  setShowDupDialog(false);
  setShowModal(false);
  await openDetails(match, 'history');
  handleOpenParticipationForm();
}}
```

`openDetails` awaits four parallel API calls, then sets `setDetailTab(initialTab)` inside the try block before resolving. `handleOpenParticipationForm()` is called synchronously after the await, which sets `showParticipationForm = true`. Because React batches state updates across re-renders, there is a window where `detailTab` may still be `'info'` when the form state is applied, leaving the form invisible until a re-render cycles the tab. Manual testing of this flow is needed; the fix is to call `setDetailTab('history')` early in `openDetails` (before the async data fetch) or to call it explicitly in the click handler.

### Migration partial-failure behavior

The migration iterates over all applicants in a single unbuffered `Applicant.find({})` call and creates history records one by one. If any single `ParticipationHistory.create` call throws (network blip, validation error, duplicate key race), the script exits via the top-level `.catch`, logging the error but not identifying which applicant failed or which were left without records. For collections of any significant size this makes recovery manual. The fix is a per-document try/catch that skips and logs failed IDs, keeping the script running to completion.

</details>

---

<details>
<summary>File map</summary>

- `backend/middleware/auth.js` — adds `staffOrAdmin` middleware for staff+admin role check
- `backend/models/ParticipationHistory.js` — new model with full participation field set and `applicant` FK
- `backend/routes/applicants.js` — adds `/check-duplicate`, `/participations` CRUD routes; removes hard 409 block; auto-creates history on POST
- `backend/scripts/migrateParticipationHistory.js` — one-time migration to backfill history records for existing applicants
- `frontend/src/pages/Applicants.jsx` — adds Participation History tab with timeline UI, duplicate-detection dialog, and participation form

Full diff: `git -C c:/Users/Liatris/Documents/SMUnite/.worktrees/participant-profile-history diff main...HEAD`

</details>
