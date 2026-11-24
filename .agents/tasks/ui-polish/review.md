# Participant modal sizing, Partners modal overflow fix, "Record Participation" button label

This change addresses three UI polish items from the user: making the participant details modal bigger and less cramped (with tab content contained), stopping the Partners details modal from leaking content outside the viewport, and relabeling the final submit button to "Record Participation" when the user chose to record under an existing duplicate profile. The approach is purely presentational: CSS scoping under new/existing modal classes plus a one-line conditional label in JSX, with the rebuilt `dist` committed. No handler, API, or logic paths were touched.

Watch for: nothing blocking. The label correctly falls back to "Add Participant" for new entries and "Update Participant" in edit mode, and `dupChoice`/`dupTargetId` are reset together when the form is reopened, so the conditional cannot show the participation label on a stale state.

**Verdict**: APPROVED

## High-level view

The participant details modal grows to a 1280px/92vh canvas and switches to a flex-column layout where only the body scrolls; the header, tab bar, and footer stay pinned. Tab tables each get their own 60vh scroll cap so the Events, CHED, Documents, and Participation History tabs no longer feel cramped or push content out of the modal.

The Partners details modal gets the same treatment from the other direction: a new `modal-partner-details` class caps it at 960px/90vh, wraps long institutional text, and gives tag lists and the Participants/Events/CHED tables internal scroll regions, so long strings that previously stretched rows past the viewport now break inside their cells.

The submit label is a single ternary in `Applicants.jsx`. The save handler was already branching on `dupChoice === 'existing' && dupTargetId` to post to the participations endpoint, so the label now tells the truth about what the button does.

<details>
<summary>Issues (0)</summary>

No blocking or non-blocking issues found. The observations below are informational.

</details>

<details>
<summary>Details</summary>

### Applicant modal: pinned chrome, scrolling body

The key design decision here is that `modal-applicant-details` sets `overflow: hidden` on the modal shell and delegates scrolling to `.modal-scrollable-body`. Because `Applicants.css` loads after `index.css`, this cleanly overrides the base `.modal` `overflow-y: auto`, which previously scrolled the entire modal including the header and tab bar — the source of the old cramping. Each tab's `.table-wrapper` additionally caps at 60vh with its own scroll; all five tabs render their tabular content inside `.table-wrapper` nodes, so the cap applies uniformly.

One structural observation, not a defect: a long History tab can produce nested scrollbars (body scroll plus table scroll at the 60vh cap). Standard for modals of this shape and rarely triggered.

### Partners modal containment

The partner details modal previously used bare `modal-wide` (95vw) with no height cap of its own beyond the base 90vh and no containment for long strings. The new rules set `overflow-y: auto` on the shell, `overflow-wrap: anywhere` on contact pills, and `word-break: break-word` on detail rows; tag lists cap at 140px and the three tab tables at 320px. Verified the scoping does not leak: the main partners table's cells use `tag-list tag-list-cell` under a different ancestor than `.modal-partner-details`, so the 140px cap only affects the details modal. The class is appended after `modal-wide` on the same element and its rules appear later in the stylesheet, so the 960px cap wins the specificity contest.

### Submit label conditional

The ternary chain is `saving ? 'Saving…' : editTarget ? 'Update Participant' : dupChoice === 'existing' ? 'Record Participation' : 'Add Participant'`. `editTarget` is checked before `dupChoice`, so an edit session always shows "Update Participant". `dupChoice` and `dupTargetId` are both cleared in the form-open handler and are only set together by the duplicate dialog buttons, so the label cannot claim "Record Participation" while the handler creates a new profile. The built bundle contains the new string, confirming the committed `dist` matches the source.

### Scope hygiene

The diff touches only the four expected source files and the rebuilt `dist` artifacts (bundle hash rotation plus the new label string). No unrelated modules, no handler or logic changes, matching the task's "UI/CSS only" constraint for items 1 and 2.

</details>

<details>
<summary>Files changed</summary>

- `frontend/src/pages/Applicants.css` — bigger applicant modal, pinned chrome, 60vh tab table caps, text wrapping in detail rows
- `frontend/src/pages/Applicants.jsx` — 24px→28px inline paddings; conditional "Record Participation" submit label
- `frontend/src/pages/Partners.css` — new `modal-partner-details` containment rules (wrap, tag-list and table scroll caps)
- `frontend/src/pages/Partners.jsx` — add `modal-partner-details` class to details modal
- `frontend/dist/*` — rebuilt bundle with the new label and styles

Full diff: `git diff b65a47ab..61ba22d4 -- frontend/src frontend/dist`
