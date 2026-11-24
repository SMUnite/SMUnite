# Participant modal sizing, Partners modal overflow fix, "Record Participation" button label

This change addresses three UI polish items from the user: making the participant details modal bigger and less cramped (with tab content contained), stopping the Partners details modal from leaking content outside the viewport, and relabeling the final submit button to "Record Participation" when the user chose to record under an existing duplicate profile. The approach is purely presentational: CSS scoping under new/existing modal classes plus a one-line conditional label in JSX, with the rebuilt `dist` committed. No handler, API, or logic paths were touched.

Watch for: nothing blocking. The label correctly falls back to "Add Participant" for new entries and "Update Participant" in edit mode, and `dupChoice`/`dupTargetId` are reset together when the form is reopened, so the conditional cannot show the participation label on a stale state.

**Verdict**: APPROVED

## High-level view

The participant details modal grows to a 1280px/92vh canvas and switches to a flex-column layout where only the body scrolls; the header, tab bar, and footer stay pinned. Tab tables each get their own 60vh scroll cap so the Events, CHED, Documents, and Participation History tabs no longer feel cramped or push content out of the modal. This is the right structure: the earlier base `.modal` style scrolled the whole modal, which is what caused the cramping at the old 1100px width.

The Partners details modal gets the same treatment from the other direction: a new `modal-partner-details` class caps it at 960px/90vh, wraps long institutional text, and gives tag lists and the Participants/Events/CHED tables internal scroll regions. Long URLs and names that previously stretched rows past the viewport now break inside their cells.

The submit label is a single ternary added to the button text in `Applicants.jsx`. The save handler was already branching on `dupChoice === 'existing' && dupTargetId` to post to the participations endpoint, so the label now tells the truth about what the button does.

<details>
<summary>Issues (0)</summary>

No blocking or non-blocking issues found. Details below are confirmations of correct scoping.

</details>

<details>
<summary>Details</summary>

### Applicant modal layout: pinned chrome, scrolling body

`modal-applicant-details` sets `overflow: hidden` on the modal shell and delegates scrolling to `.modal-scrollable-body` (`flex: 1; min-height: 0; overflow-y: auto`). Because `Applicants.css` loads after `index.css`, this cleanly overrides the base `.modal` `overflow-y: auto`, which previously scrolled the entire modal including the header and tab bar. Each tab's `.table-wrapper` additionally caps at 60vh with its own scroll, which gives wide tables (Events, CHED, Documents, History) a contained scroll region inside the already-scrollable body. Confirmed that all five tabs render their tabular content inside `.table-wrapper` nodes, so the cap applies uniformly. The inline paddings in `Applicants.jsx` (header, tab bar, footer) were bumped from 24px to 28px to match the new body padding of 28px, keeping the left edge aligned.

One structural note, not a defect: with the body scroll and a 60vh table cap, a long History tab can produce nested scrollbars (body scroll plus table scroll). This is standard for modals of this shape and the 60vh cap is generous enough to rarely trigger.

### Partners modal containment

The partner details modal previously used bare `modal-wide` (95vw) with no height cap of its own beyond the base 90vh and no containment for long strings. The new `modal-partner-details` class sets `overflow-y: auto` on the shell, `overflow-wrap: anywhere` on contact pills, and `word-break: break-word` on detail rows. Tag lists (documents, areas of collaboration) cap at 140px; the three tab tables cap at 320px. The scoping selector `.modal-partner-details .tag-list` does not leak into the main partners table, whose cells use `tag-list tag-list-cell` under a different ancestor, confirmed by class usage in `Partners.jsx`. The class is appended after `modal-wide` on the same element and its rules appear later in the stylesheet, so the 960px cap wins the specificity contest.

### Submit label conditional

The ternary chain is `saving ? 'Saving…' : editTarget ? 'Update Participant' : dupChoice === 'existing' ? 'Record Participation' : 'Add Participant'`. `editTarget` is checked before `dupChoice`, so an edit session always shows "Update Participant" even if `dupChoice` somehow held a value. `dupChoice` and `dupTargetId` are both cleared in the form-open handler (Applicants.jsx lines 264-266) and are only set together by the duplicate dialog buttons, so the label cannot claim "Record Participation" while the handler creates a new profile. The built bundle contains the new string, confirming the committed `dist` matches the source.

### Scope hygiene

The diff touches only `Applicants.css`, `Applicants.jsx` (three padding tweaks and the label), `Partners.css`, `Partners.jsx` (one className), and the rebuilt `dist` artifacts (bundle hash rotation plus the new label string). No unrelated modules, no handler or logic changes, matching the task's "UI/CSS only" constraint for items 1 and 2.

</details>

<details>
<summary>Files changed</summary>

- `frontend/src/pages/Applicants.css` — bigger applicant modal, pinned chrome, 60vh tab table caps, text wrapping in detail rows
- `frontend/src/pages/Applicants.jsx` — 24px→28px inline paddings; conditional "Record Participation" submit label
- `frontend/src/pages/Partners.css` — new `modal-partner-details` containment rules (wrap, tag-list and table scroll caps)
- `frontend/src/pages/Partners.jsx` — add `modal-partner-details` class to details modal
- `frontend/dist/*` — rebuilt bundle with the new label and styles

Full diff: `git diff b65a47ab..61ba22d4 -- frontend/src frontend/dist`
