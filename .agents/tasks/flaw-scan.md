# SMUnite — Flaw / Defect Scan Report

Read-only audit of the full stack (Express/Mongoose backend in `backend/`, React/Vite frontend in `frontend/src/`). No code was changed; no servers were restarted. Findings are grouped by severity with exact file + symbol/line citations and recommended fixes.

Project context: there is **no automated test suite** — neither `frontend/package.json` nor `backend/package.json` defines a `test` script or a test framework. The only build command is `npm run build` (Vite) in `frontend/`; the backend has `npm run dev`/`npm start`. So all verification below is build + manual. (`leaflet` is listed as a frontend dependency but the map uses `globe.gl` — `leaflet` appears unused.)

## Summary

Two HIGH-severity security flaws stand out and should be fixed before anything else:

1. **The `/api/auth/register` endpoint is public and lets anyone create an admin account** (`backend/routes/auth.js`). Anyone can POST `{"role":"admin",...}` and receive a valid JWT.
2. **Role-based authorization is not enforced anywhere** — `adminOnly` middleware exists (`backend/middleware/auth.js`) but is never imported/used, so every mutating route only checks authentication (`protect`). A `viewer` can create, edit, and delete every record, and accept/reject applications. The Sidebar shows all 12 nav items to every role with no gating.

Beyond those, the dominant systemic defect is **silent error handling**: nearly every page swallows fetch/save/delete errors with `catch (err) { console.error(err) }` (or `.catch(() => {})`) and then renders an empty state, so real network/server failures are indistinguishable from "no data." The other notable functional bug is the **application-form rejection flow**, whose `$pull`-with-`$or` + unescaped-name-regex is fragile and can either 500 the rejection or silently no-op, leaving rejected people in event/CHED participant lists.

Items the user requested earlier are already implemented and verified working in this scan: skeleton loaders exist (`Skeleton.jsx`) and are wired into Dashboard/GlobalMap/PartnerHistory/Applicants/Events/Memberships/ChedActivities/ActivityLogs/Reports/DocuHub; the Participants name renders as "Last, First Middle" via `formalName` and preserves compound surnames like "Delos Santos"; last-name A→Z/Z→A sort exists (`applicants.js` `lastname-asc/desc`); and the public application form dropdown already excludes completed/cancelled events and approved CHED activities (`applicationforms.js` `/public-events` filters `Upcoming/Ongoing` and `Pending/Submitted`).

---

## HIGH severity

### H1. Public registration endpoint allows arbitrary admin account creation
- **File/symbol:** `backend/routes/auth.js` — `router.post('/register', ...)` (no `protect`), reads `role` straight from `req.body`.
- **Problem:** Unauthenticated callers can register with `role: 'admin'` (or any role) and receive a signed JWT. The README documents creating the first admin via this endpoint, but it was never gated after bootstrap. The seed file (`backend/seed.js`) also hardcodes a default admin `admin@smu.edu / Admin@1234`.
- **Impact:** Full account takeover / privilege escalation by anyone who can reach the API.
- **Fix:** Remove `/register` from production (or gate it behind an existing-admin check / `adminOnly`), and never accept `role` from the request body — default new sign-ups to `staff`/`viewer` and require an admin to promote.

### H2. Role-based authorization is never enforced — `adminOnly` is dead code
- **File/symbol:** `backend/middleware/auth.js` lines ~26-33 define `adminOnly`; a repo-wide grep shows it is **never imported or used**. Every route file uses only `protect`.
- **Problem:** `protect` verifies the JWT (authentication) but never checks `req.user.role`. So `staff` and `viewer` roles can call every POST/PUT/DELETE: partners, documents, applicants, events, memberships, CHED activities, and the application-form accept/reject (`applicationforms.js` PUT). The frontend does not compensate — `Sidebar.jsx` renders all 12 nav links to every role, and `TopBar.jsx` shows the role only as a label.
- **Impact:** The role system is cosmetic. Any authenticated user has full write/delete access.
- **Fix:** Add `adminOnly` (or a role check) to all mutating routes, and hide/gate write actions in the UI by role.

---

## MEDIUM severity

### M1. Application-form rejection `$pull` is fragile / likely broken, with regex injection
- **File/symbol:** `backend/routes/applicationforms.js`, `router.put('/:id', ...)` REJECTED branch (~lines 155-180), and the `findOne` applicant lookups in both ACCEPTED (~line 149) and REJECTED (~line 157) branches.
- **Problem (a) — regex injection / crash:** The applicant is matched and pulled using `new RegExp(`^${displayName.trim()}$`, 'i')` where `displayName` is unescaped user input. Any name containing regex metacharacters (`(`, `)`, `+`, `*`, `[`, `\`, `^`, `$`, `|`) — e.g. "Mary Ann (MA)" or "A+B" — throws `SyntaxError: Invalid regular expression`, which the outer `catch` returns as a 500. The rejection (and the accept applicant-lookup) simply fails for those names.
- **Problem (b) — `$pull` + `$or`:** The reject branch removes from `Event.participants` / `ChedActivity.relatedParticipants` with `$pull: { <array>: { $or: [ {applicant: id}, {participantName: {$regex: ...}} ] } }`. MongoDB's `$pull` docs state the condition is applied "as if each array element were a document in a collection," which *suggests* `$or` may be honored in modern MongoDB — but this is version-dependent and I could not run MongoDB here to confirm. If `$or` is not honored on the deployed version, the `$pull` is a silent no-op and the rejected participant stays in the event/CHED list (the exact symptom the brief flagged). Either way the construct is brittle.
- **Fix:** Match the participant by the stable `applicant` ObjectId (not a name regex). If a name match is truly needed, escape the regex (or use a literal `$eq`). For removal, issue two explicit `$pull`s (one keyed on `applicant`, one on `participantName`) or pull by the known `_id` of the embedded entry added on accept.

### M2. Systemic silent error handling — failures shown as "no data"
- **Files/symbols:** Every page's fetch uses `catch (err) { console.error(err) }` with no error state, then renders the empty state: `Applicants.jsx` (`fetchAll`), `Partners.jsx` (`fetchPartners` ~147), `Events.jsx` (`fetchEvents` ~376), `Memberships.jsx` (`fetchAll`), `ChedActivities.jsx` (`fetchAll`), `PartnerHistory.jsx` (`fetchPartners`), `ApplicationForms.jsx` (`fetchForms`), `DocuHub.jsx` (`fetchDocs`), `ActivityLogs.jsx` (`fetchLogs`), `Reports.jsx` (`.catch(console.error)` on summary + trend + events-by-year), `Dashboard.jsx` (`fetchAll`). Outright `.catch(() => {})` is used in: `TopBar.jsx` notification loader (~line 102), `GlobalMap.jsx` GeoJSON fetch (~199), dropdown list fetches in `DocuHub.jsx`/`Events.jsx`/`ChedActivities.jsx`/`Applicants.jsx` (`/partners`,`/applicants`), `LoginPage.jsx` live stats (~33), `PartnerHistory.jsx` auto-open (~130).
- **Impact:** A network error or 500 looks identical to "No records found," so users (and support) cannot tell a real outage from empty data. The TopBar notification bell specifically: on load failure `notifs` stays `null`, the badge disappears, and every tab shows "No expired partnerships," etc., instead of an error — the concern raised in the brief.
- **Fix:** Add an `error` state per page and render a retry-able error banner when a fetch fails (distinguish from genuinely-empty).

### M3. Delete/save failures are unhandled (no try/catch in `onConfirm`/save)
- **Files/symbols:** Each ConfirmDialog `onConfirm` does `await api.delete(...)` (or save) with no try/catch: `Applicants.jsx`, `Partners.jsx` (~handleDelete ~line 355), `Events.jsx`, `Memberships.jsx`, `ChedActivities.jsx`, `DocuHub.jsx`, `PartnerHistory.jsx` (`handleDeleteRenewal` ~267). The save handlers catch only with `console.error` and show no user message: `Partners.jsx` (~343), `Events.jsx`, `Memberships.jsx`, `ChedActivities.jsx`, `DocuHub.jsx` (`handleSave` ~180), `ApplicationForms.jsx` (`updateStatus`), `PartnerHistory.jsx` (`handleSaveRenewal` ~263).
- **Impact:** If a delete/save fails (network blip, expired token race, server error), the promise rejects unhandled — the dialog already closed, no message is shown, and the list is not refreshed, so the user believes it succeeded.
- **Fix:** Wrap mutations in try/catch, surface the error in the UI, and only close the dialog / refresh on success.

### M4. Hardcoded localhost URL in Participants documents tab (broken in production)
- **File/symbol:** `frontend/src/pages/Applicants.jsx` ~line 769: `<a href={`http://localhost:5000/${d.filePath.replace(/\\/g,'/')}`}>Download</a>`.
- **Problem:** On Vercel this points at the visitor's own machine (dead link). Worse, for Supabase-hosted docs `d.filePath` is a Supabase storage object key (e.g. `1789563657297-name.pdf`), not a local file — so even on localhost the constructed URL is wrong. The sibling "View" branch correctly uses `d.externalLink` (the Supabase public URL); DocuHub and GlobalMap do the same.
- **Fix:** Use `d.externalLink` for the download link here too (matching the View branch / DocuHub pattern); drop the localhost fallback.

### M5. Partner save can hang indefinitely on short Google Maps links (and is a mild SSRF surface)
- **File/symbol:** `backend/routes/partners.js` `resolveRedirect`/`resolveCoords` (~lines 30-75), called from POST/PUT.
- **Problem:** For `goo.gl` / `maps.app` / `/maps/place/` links the server follows redirects via `https.get`/`http.get` with **no timeout**. A short link whose host doesn't respond hangs the request indefinitely; the frontend has no per-request timeout either, so the "Save" button spins forever. Separately, the server fetches a user-supplied URL server-side — a mild SSRF vector (admin-only, so lower risk here).
- **Fix:** Add a request timeout to `resolveRedirect` (and an axios timeout on the client), and consider resolving coordinates client-side or restricting to known hosts.

### M6. Activity Log "MOU Signings" and "Pending Approvals" stats are always 0
- **File/symbol:** `backend/routes/activitylogs.js` `/stats` (~lines 33-40) counts categories `'MOU Signed'` and `'Renewal Pending'`; nothing in the codebase ever creates an ActivityLog with those categories (routes use `'Partner Added'`, `'Partner Updated'`, `'Document Upload'`, `'Application Approved'/'Rejected'`, `'Other'`, `'User Action'`). The `ActivityLogs.jsx` stat cards therefore always read 0.
- **Fix:** Either emit those log entries at the relevant events (e.g. when a partner MOU is signed / a renewal is pending) or remove the always-zero cards.

### M7. `/reports/enrollment-trend` `$match` duplicate-key bug + en-dash/hyphen split
- **File/symbol:** `backend/routes/reports.js` `/enrollment-trend` `$match` (~lines 78-82): `{ schoolYear: { $exists: true, $ne: null, $ne: '' } }`. Duplicate `$ne` key — JS keeps only the last (`$ne: ''`), so the `$ne: null` intent is dropped; documents with `schoolYear: null` pass `$exists:true` + `$ne:''` and create a spurious `null` group in the trend.
- **Related:** `getSchoolYear` (~line 430) emits `2024–2025` using an en-dash (U+2013), but school years typed by users in the free-text fields of `Applicants.jsx` / `ChedActivities.jsx` / `DocuHub.jsx` / `Partners.jsx` may use a regular hyphen `2024-2025`. The enrollment-trend groups by the raw `schoolYear` string, so the same logical year can appear as two separate groups ("2024–2025" vs "2024-2025").
- **Fix:** Use a single combined condition (`{ $and: [{$exists:true}, {$ne:null}, {$ne:''}] }`) or `$nin: [null,'']`, and normalize the dash (store/compare a canonical form) so the trend groups correctly.

### M8. Applicants live search matches name only despite the multi-field UI
- **File/symbol:** `Applicants.jsx` sends the live search term server-side as `search` → `studentName` `$regex` only (`backend/routes/applicants.js` ~line 16); committed `MultiSearchInput` pills are filtered client-side across many fields. (The aggregation-pipeline search itself works — `$match` + `$regex` handles name search fine, as the brief asked to confirm.)
- **Problem:** Typing a course/school/partner name *without* committing it as a pill returns "No participants found" even when matches exist, because the server pre-filters by name only before the client-side multi-field filter runs. Behavior is inconsistent depending on whether the term is committed as a pill.
- **Fix:** Either search all intended fields server-side (or remove the server `search` param and do all filtering client-side on the full list), so single-term search behaves like pill search.

### M9. Print produces a blank first page (user-reported)
- **File/symbol:** `frontend/src/index.css` `@media print` (~line 214) and `Reports.css` `@media print` (~line 178). The print CSS neutralizes overflow/height on `.app-layout`, `.main-content`, `.page-body`, `.rpt-page`, `.rpt-body`, but several viewport-height page roots are **not** neutralized: `.dashboard { height: calc(100vh - 108px) }` (`Dashboard.css` ~line 6) and `.globalmap { height: calc(100vh - 112px) }` (`GlobalMap.css` ~line 5). Also `thead th { position: sticky; top: 0 }` (`index.css` ~line 109) and the forced `.recharts-responsive-container { height: 220px }` in print.
- **Problem:** "Page 1 entirely empty" with content flowing to later pages is the classic symptom of a leading near-full-page blank block from an un-collapsed `100vh` container (or a sticky header) ahead of the content. The Reports page containers *are* overridden, so if the blank page happens on Reports the culprit is more likely the sticky `thead th` / the forced ResponsiveContainer height interacting with `break-inside: avoid`; if it happens on Dashboard/GlobalMap it is the un-neutralized `calc(100vh)` roots. The exact trigger needs a print-preview check (I can't run a browser here).
- **Fix:** In `@media print`, set `height: auto !important; overflow: visible !important` on all page roots (`.dashboard`, `.globalmap`, etc.), neutralize `thead th { position: static }`, and verify each page with the browser print preview.

---

## LOW severity

### L1. Applicants `/stats` "Pending Review" omits `New` status
- `backend/routes/applicants.js` ~line 50: `pending = countDocuments({status:'Under Review'})`. The model enum is `New|Under Review|Accepted|Rejected`; "New" applicants are never counted in the "Pending Review" card, understating pending workload. Count `{status: {$in: ['New','Under Review']}}` if both are meant to be pending.

### L2. CHED "For Revision" card includes Rejected
- `backend/routes/chedactivities.js` ~line 35 counts `Rejected || 'For Revision'` into `rejected`; `ChedActivities.jsx` labels that card "For Revision", so Rejected records inflate it. Either split the two or label it "Rejected / For Revision".

### L3. Dashboard "New Applicants" card is actually total applicants
- `Dashboard.jsx`: the 4th stat card labeled "New Applicants" uses `stats.totalApplicants` (from `/reports/dashboard`, which counts all applicants). Relabel to "Total Participants" or wire it to a real "new" count.

### L4. DocuHub download fallback broken on Vercel; cross-origin `download` attribute ignored
- `DocuHub.jsx` ~line 316: fallback `${window.location.origin}/uploads/...` only resolves on localhost (backend static `/uploads`); on Vercel `/uploads/` is not served by the frontend origin. Supabase-hosted docs correctly use `externalLink` (the Supabase public URL) — the brief's concern is answered: the Supabase path **is** correct. Additionally `a.download = name` is ignored for the cross-origin Supabase URL, so "Download" just opens the file in a new tab (same as "View"). Also `ViewBtn` and `EditBtn` both call `openEdit(d)` (`DocuHub.jsx` ~line 310), so "View" is actually the editable form — there is no read-only view.

### L5. Login shows a technical axios error instead of the backend message
- `LoginPage.jsx` ~line 116: `setError(err.message || 'Login failed...')`. `err.message` from axios is "Request failed with status code 401", not the backend's "Invalid email or password" (at `err.response.data.message`). Use `err.response?.data?.message`. Also "Forgot Password?" is a dead `href="#"`.

### L6. SearchableSelect `options`/`placeholder` props are not defaulted
- `SearchableSelect.jsx` ~line 30: `options.filter(...)` with no default — a caller passing `undefined` would crash. Currently safe because every caller initializes its list to `[]`, but the component is fragile; default `options = []`.

### L7. Orphaned references on delete (data integrity)
- Deleting a Partner (`partners.js` DELETE), Applicant (`applicants.js` DELETE), or Event does not clean up related arrays: deleting an applicant leaves its entry in `Event.participants` / `ChedActivity.relatedParticipants`; deleting a partner leaves `RenewalHistory`, `Document.partner`, `Applicant.partnerInstitution`, `Event.collaborators`, `ChedActivity.relatedPartners` pointing at a non-existent id. Detail pages then render stale/broken links. Consider cascading cleanup or nulling refs on delete.

### L8. Misc
- `leaflet` dependency listed but unused (map is `globe.gl`).
- Duplicate `// GET /api/partners` comment in `partners.js`.
- `PartnerHistory.jsx` auto-open `useLayoutEffect` has no dependency array (runs every render, gated by a ref) — harmless but inefficient.
- `ApplicationFormPage.jsx` public-events fetch `.catch(() => {})` — if it fails the dropdown is just empty and the manual-input fallback still shows (acceptable, but no error surfaced).

---

## Conclusions & recommendations

The two fixes that matter most are security: **gate `/api/auth/register`** (H1) and **actually enforce `adminOnly` on mutating routes** (H2). Until H2 is done, the role field is decorative and any logged-in user can destroy or alter all data.

The single most impactful reliability improvement is **M2/M3**: give every page an explicit error state and wrap all mutations in try/catch with user-facing messages. Right now the app silently turns failures into empty screens and silently drops failed deletes/saves, which makes support and debugging very hard.

The most impactful *correctness* fix is **M1**: rebuild the application-form reject path to match participants by `_id` (not an unescaped name regex) and to pull by a stable key, so rejection reliably removes the person from the linked event/CHED activity and doesn't 500 on names with special characters.

After those, address the data-quality nits (M6, M7, L1–L3), the production-only link bugs (M4, L4), and the print blank-page issue (M9). None of these require architecture changes — they are localized fixes per the file/line citations above.

Verification note: because there is no test suite, each fix should be confirmed with `npm run build` in `frontend/` (to catch compile/syntax errors) plus manual checks of the affected flow (login/role gating, accept/reject, partner save with a short map link, participant document download, and a print preview of the affected page).
