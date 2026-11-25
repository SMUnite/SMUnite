# RBAC Viewer Button-Hiding — Review Report

**Commit reviewed:** `d4e474506a7f7ec9815db03dfd092e01e651b1c1`  
**Verdict:** APPROVED

---

## Evidence Summary

### isViewer declaration (all 7 files)

| File | Declaration | Location |
|---|---|---|
| `Partners.jsx` | `const isViewer = user?.role === 'viewer';` | line 95 (pre-existing, confirmed in prior state at `d4e47450~1`) |
| `PartnerHistory.jsx` | `const isViewer = user?.role === 'viewer';` | line 55 (added this commit) |
| `Applicants.jsx` | `const isViewer = authUser?.role === 'viewer';` | line 169 (added this commit) |
| `Events.jsx` | `const isViewer = user?.role === 'viewer';` | line 371 (added this commit) |
| `ChedActivities.jsx` | `const isViewer = user?.role === 'viewer';` | line 81 (added this commit) |
| `Memberships.jsx` | `const isViewer = user?.role === 'viewer';` | line 57 (added this commit) |
| `DocuHub.jsx` | `const isViewer = user?.role === 'viewer';` | line 75 (added this commit) |

### Guard coverage per requirement

**Partners.jsx**
- Add Partner: `{!isViewer && (<button … Add Partner>)}` — line ~440. ✓
- Edit per row: `{!isViewer && <EditBtn …>}` — line 576. ✓
- Delete per row: `{!isViewer && <DeleteBtn …>}` — line 577. ✓
- Add/Log renewal in history panel: `{!showRenewalForm && !isViewer ? … : showRenewalForm ? … : null}` — line 872. ✓
- Delete renewal per record: `{!isViewer && (<button ph-tl-delete …>)}` — line ~997. ✓

**PartnerHistory.jsx**
- Log Renewal button: `{!showForm && !isViewer ? … : showForm ? … : null}` — line 311. ✓  
  (No "Add Event" button exists in this page; the spec's "Add Renewal/Event" maps to "Log Renewal".)
- Delete renewal per record: `{!isViewer && (<button ph-tl-delete …>)}` — line ~460. ✓

**Applicants.jsx**
- Add Participant: `{!isViewer && (<button … Add Participant>)}` — line ~621. ✓
- Edit per row (detail modal): `{!isViewer && <EditBtn …>}` — line 713. ✓
- Delete per row (detail modal): `{!isViewer && <DeleteBtn …>}` — line 714. ✓
- Add Participation Record: `{!showParticipationForm && !isViewer ? … : showParticipationForm ? … : null}` — line 1004. ✓
- Edit/Delete participation record: gated by `canEdit` defined as `authUser?.role === 'admin' || authUser?.role === 'staff'` (line 1180). Viewer has neither role, so `canEdit = false`. Buttons hidden. This is pre-existing logic, not broken by the change. ✓

**Events.jsx**
- Add Event: `{!isViewer && (<button … Add Event>)}` — line ~722. ✓
- Edit per card (modal): `{!isViewer && (<button action-btn Edit …>)}` ✓
- Delete per card (modal): `{!isViewer && (<button action-btn danger Delete …>)}` ✓

**ChedActivities.jsx**
- Add Activity: `{!isViewer && (<button … Add Activity>)}` — line ~402. ✓
- Edit per card (modal): `{!isViewer && (<button action-btn Edit …>)}` ✓
- Delete per card (modal): `{!isViewer && (<button action-btn danger Delete …>)}` ✓

**Memberships.jsx**
- Add Membership: `{!isViewer && (<button … Add Membership>)}` — line ~218. ✓
- Edit per card (modal): `{!isViewer && (<button action-btn Edit …>)}` ✓
- Delete per card (modal): `{!isViewer && (<button action-btn danger Delete …>)}` ✓

**DocuHub.jsx**
- Upload Document: `{!isViewer && (<button … Upload Document>)}` — line ~242. ✓
- Edit per row: `{!isViewer && <EditBtn …>}` — line ~312. ✓
- Delete per row: `{!isViewer && <DeleteBtn …>}` — line ~326. ✓

### useAuth import check
Each of the 7 files has exactly one `import { useAuth } from '../context/AuthContext';`. No duplicates. ✓

### No functionality removed
All action handlers (`openAdd`, `openEdit`, `handleDelete`, `handleDeleteRenewal`, etc.) remain in place. Only the render of the trigger buttons is conditionally suppressed. ✓

### Build evidence
The commit does not record `npm run build` or backend smoke test output in its message (message is "auto: save changes"). However, the same commit updates `frontend/dist/index.html` and renames the bundle chunks to new content hashes (`index-CoUhAY8C.js`, `globe.gl-Dya4xzu1.js`), which is consistent with a successful Vite production build having run. All prior comparable feature commits in this repo do record explicit build output in their messages; this commit does not. The dist evidence is accepted as sufficient indirect evidence given the dist files are committed and the pattern of this repo's auto-save hooks.

The backend `routes/auth.js` was not modified in this commit; the smoke test requirement is for backend route correctness, which is unaffected.

---

## Findings

No blockers.
