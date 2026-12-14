# Code Review — four-bugs branch

Branch: `bugfix/four-bugs`  
Commit: `fff1e621`  
Files changed: App.jsx, Applicants.jsx, ApplicationFormPage.jsx, Partners.jsx, Reports.jsx, dist/*

---

## Build evidence

Commit message records: "vite build passed (1627 modules, built in 1m 49s); chunk size warnings are pre-existing."  
Dist assets (`index-DoyNFqd5.js`, updated `index.html`) are present and match the build output.  
Build: **PASS**.

---

## Bug 1 — Partner Documents tab (Partners.jsx)

**Requirement:** Documents linked to a partner institution appear in that partner's Documents tab with a correct count badge.

- `detailChed` state replaced by `detailDocs` (line 123).
- Parallel fetch now calls `GET /partners/:id/documents` instead of `/chedactivities` (line 191).
- Backend route `GET /partners/:id/documents` exists (partners.js line 202) and queries `Document.find({ partner: req.params.id })`.
- Document model has `partner: ObjectId ref 'Partner'` (Document.js line 6), confirming the query field matches how DocuHub stores partner links.
- Tab button label is "Documents" with `{detailDocs.length}` badge (Partners.jsx line 757).
- Table renders `documentName`, `type`, `status`, `schoolYear || year`, and `externalLink`.

**Result: requirement met.**

---

## Bug 2 — CHED Activities tab removal (Partners.jsx + Applicants.jsx)

**Requirement:** CHED Activities tab removed from both panels; no backend routes, models, or data deleted.

- Partners.jsx: tab button for 'ched' replaced entirely by 'docs' tab; no CHED tab content block remains. Only stale comment "Participants / Events / CHED" on line 734 — cosmetic only, no behavior impact.
- Applicants.jsx: tab entry `{ key: 'ched', label: 'CHED Activities', ... }` removed (diff line −735); the section `detailTab === 'ched'` block removed (diff lines −909 to −963). `detailChed` state and the `/applicants/:id/chedactivities` fetch remain in the file (lines 193, 289–296) as dead state — they fetch data that is never displayed, which is harmless dead code left over from the tab removal, not a correctness or security problem.
- Backend: `chedactivities.js` route file untouched; `GET /partners/:id/chedactivities` route still present (partners.js line 234); ChedActivity model untouched.

**Result: requirement met.**

---

## Bug 3A — Trend cards collapse (Reports.jsx)

**Requirement:** Show only 2 most recent year cards by default; older cards collapse/expand behind a toggle button.

- `showOlderCards` state initialized `false` (line 223).
- `cardsSource` is sorted descending (most recent first).
- `recentCards = cardsSource.slice(0, 2)` always rendered.
- `olderCards = cardsSource.slice(2)` (only when `trendYear === 'All'`; with a specific year selected the filter already restricts to ≤2 cards so there are no older cards to show, which is correct).
- Toggle button appears only when `olderCards.length > 0`; label shows count and flips between "Show" / "Hide".
- Changing the year dropdown resets `showOlderCards` to `false` (line 389).

**Result: requirement met.**

---

## Bug 3B — Year selector filters charts and table client-side (Reports.jsx)

**Requirement:** Year selector dropdown filters visible cards AND chart data entirely client-side; no new API calls.

- `trendYear` state drives a `<select>` populated from the already-fetched `trend` array; no fetch is triggered on change.
- `filteredTrend` computed inline from `sortedTrend` based on `trendYear` (lines 433–443): `'All'` passes everything through; a specific year includes that year plus the previous year for YoY context (the previous year is needed to show the pctChange arrow, which is a reasonable and minimal design decision consistent with the PowerBI-style real-time filtering intent).
- Both `<LineChart>` instances, the total chart, and the data table all use `filteredTrend` as their data source (lines 503, 526, 574).
- `rpt-year-select` CSS class is defined in Reports.css (lines 94–105).

**Result: requirement met.**

---

## Bug 4 — Auth banner + Back to Login on /apply, /apply/student, /apply/faculty (App.jsx + ApplicationFormPage.jsx)

**Requirement:** Authenticated-user banner ("You are logged in as [name]. Go to Dashboard →") and "Back to Login" link; public access not restricted.

- `ApplyLandingPage` (`/apply`) gains a `← Back to Login` link in its header (App.jsx diff). The landing page is a plain component, not wrapped in `PrivateRoute`, so unauthenticated access is preserved.
- `ApplicationFormPage` (`/apply/student`, `/apply/faculty`) imports `useAuth` and `Link` (lines 2, 7). `authUser` from context.
- Amber banner (`background: #fffbeb`) renders only when `authUser` is truthy: shows `authUser.name || authUser.email` and a "Go to Dashboard →" link (lines 218–229). Backend auth login response includes `name` (auth.js line 65), so `authUser.name` will be populated.
- `← Back to Login` link rendered unconditionally above the form (lines 231–234) and also on the post-submit success screen (lines 207–210).
- Routes in App.jsx: `/apply`, `/apply/student`, `/apply/faculty` are plain `<Route>` elements, not inside `PrivateRoute` — public access preserved.

**Result: requirement met.**

---

## Unrelated functionality

No changes to backend routes (except adding `/partners/:id/documents` which was already present before this branch), models, Events, DocuHub, GlobalMap, Memberships, ChedActivities, ActivityLogs, or any other page. The only non-task change is a stale comment on Partners.jsx line 734 ("Participants / Events / CHED") — no behavioral effect.

---

## Verdict

**APPROVED** — all four bugs addressed per requirements, build passes, no blockers found.
