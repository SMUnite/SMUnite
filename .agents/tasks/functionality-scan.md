# SMUnite Functionality Scan Report

**Date:** Read-only investigation, no code modified.  
**Scope:** Full codebase scan — `frontend/src`, `backend`, `vercel.json`, `frontend/dist`, `frontend/public`.

---

## Summary

The app is in **substantially working condition**. All 18 feature areas are implemented and structurally sound. Five issues warrant attention:

1. **Supabase keep-alive ping is missing** — MongoDB backend is kept warm via a 4-minute heartbeat, but no equivalent exists for Supabase. The free-tier Supabase bucket will sleep.
2. **Print / Save PDF button uses `window.print()`** — This is correct browser behavior, but the feature list described it ambiguously. It is present and works.
3. **Reports page — "Trend" and "Insights" tabs have no Export CSV button** — Every other tab has one. This may be intentional or an oversight.
4. **Manual has 15 parts** ✓ — Confirmed. All 15 parts present, all images committed to both `public/` and `dist/`.
5. **Tour has 18 steps** ✓ — Confirmed. `tourSteps` array in `TourContext.jsx` contains exactly 18 entries.

No crashes, missing imports, or broken routes found.

---

## Detailed Findings by Feature

### 1. LOGIN PAGE ✓

| Item | Status | Evidence |
|------|--------|----------|
| Video logo `SMUnite_Login_Logo.webm` plays once and freezes on last frame | ✓ Correct | `LoginPage.jsx:155–162` — `onEnded` sets `currentTime = duration` then `pause()`. File exists in `public/` and `dist/`. |
| Triple-click logo resets tutorial (`smunite_tour_seen`) | ✓ Correct | `LoginPage.jsx:43–51` — `handleLogoClick` removes `smunite_tour_seen` on 3rd click within 1.5 s. Visual flash feedback implemented. |
| Login with email/password | ✓ Correct | `LoginPage.jsx:118–127` — calls `login(email, password, remember)` from `AuthContext`. Backend at `POST /api/auth/login`. JWT returned and stored. |
| Remember Me (localStorage vs sessionStorage) | ✓ Correct | `AuthContext.jsx:30–38` — `remember=true` → `localStorage`, else → `sessionStorage`. |
| Forgot Password link | ✓ Correct | `LoginPage.jsx:238–266` — Opens modal with IT Expert contact info (Vhince Gabrielle Pascua). |
| Live stats (partners, applicants, documents) | ✓ Correct | `LoginPage.jsx:62–67` — fetches `GET /api/stats`. Backend `server.js:63–77` returns all three counts. |
| Dashboard globe preview | ✓ Correct | `LoginPage.jsx:70–109` — `globe.gl` initialized with `enablePointerInteraction(false)`, autoRotate=true, altitude 2.2. |
| `__APP_VERSION__` in footer | ✓ Correct | `vite.config.js` defines it from `package.json`. Used in `LoginPage.jsx:214`. |

**No issues.**

---

### 2. TOUR / TUTORIAL ✓

| Item | Status | Evidence |
|------|--------|----------|
| Auto-plays on first login | ✓ Correct | `Layout.jsx:9–13` — checks `localStorage.getItem('smunite_tour_seen')`; if absent, fires `startTour()` after 800 ms. |
| Does not replay within same session without logout | ✓ Correct | `TourContext.jsx:startTour` writes `smunite_tour_seen` to localStorage immediately on start, so `Layout.jsx`'s check will not re-fire. |
| Tutorial button in sidebar replays it manually | ✓ Correct | `Sidebar.jsx:55` — `<button … onClick={startTour}>`. |
| 18 steps | ✓ Correct | `TourContext.jsx` — `tourSteps` array has exactly 18 elements (confirmed by count: Welcome, sidebar, dashboard, globalmap, partners, partnerhistory, applicants, events, chedactivities, memberships, docuhub, activitylogs, reports, notif-bell, user-info, manual-btn, tutorial-btn, farewell). |
| Correct selectors and placements | ✓ Correct | Selectors match `data-tour` attributes in `Sidebar.jsx`, `TopBar.jsx`, and `Layout.jsx` Hamburger button. Steps 1 and 18 are `placement: center` (no selector — centered). |

**No issues.**

---

### 3. SIDEBAR NAVIGATION ✓

| Item | Status | Evidence |
|------|--------|----------|
| Logo `SMUnite_Sidebar_Logo.png` | ✓ | `Sidebar.jsx:40` — `<img src="/SMUnite_Sidebar_Logo.png" />`. File in `public/` and `dist/`. |
| All 11 nav links present | ✓ | `Sidebar.jsx:21–33` — `navItems` array: Dashboard, Global Map, Partners, Partner History, Participants, Events, CHED Activities, Memberships, DocuHub, Activity Logs, Reports. |
| User Manual link | ✓ | `Sidebar.jsx:50` — `<NavLink to="/manual">`. |
| Tutorial button | ✓ | `Sidebar.jsx:53` — calls `startTour()`. |
| Logout | ✓ | `Sidebar.jsx:57` — calls `logout()` and navigates to `/login`. |
| User info in TopBar | ✓ | `TopBar.jsx` renders `user-info` div with `data-tour="user-info"`. |

**No issues.**

---

### 4. DASHBOARD ✓

| Item | Status | Evidence |
|------|--------|----------|
| Stat cards (4) | ✓ | `Dashboard.jsx:81–85` — Total Partners, Active Collaborations, Pending Renewals, Total Participants. Fetched from `/api/reports/dashboard`. |
| Dashboard globe (international active partners only) | ✓ | `Dashboard.jsx:48` — filters `p.latitude && p.longitude && !p.isNational && p.mouStatus === 'Active'`. Arcs, nixie SMU pin, autoRotate=true. |
| Active Partners by Region chart | ✓ | `Dashboard.jsx:52–53` — fetches `/api/partners/stats`, maps `byRegion`. Rendered as a `PieChart`. |
| Recent Activity Log | ✓ | `Dashboard.jsx:55` — fetches `/api/activitylogs`, slices first 5. |
| Quick Actions | ✓ | `Dashboard.jsx:195–204` — Add Partner, Upload MOU, View Reports links. |
| Export Summary button | ✓ | `Dashboard.jsx:109` — `downloadCSV('reports/export/partners', 'partners-summary.csv')`. |

**No issues.**

---

### 5. GLOBAL MAP ✓

| Item | Status | Evidence |
|------|--------|----------|
| International globe with pins, arcs, autoRotate | ✓ | `GlobalMap.jsx` Effect 1 builds globe. Effect 2 sets `controls().autoRotate = !isNational`. Arcs animate with `arcDashAnimateTime(1500)`. |
| National view — Philippines globe | ✓ | Scope toggle sets `scope='national'`; globe filters `p.isNational`, loads `phGeo` polygons for island groups, disables autoRotate. |
| Nixie Journey auto-plays once per login session | ✓ | `GlobalMap.jsx:63–72` — checks `sessionStorage.getItem('smunite_nixie_played')`; sets it immediately before starting, so navigation away cannot re-trigger. |
| Nixie replay button (96px) bottom-right | ✓ | `GlobalMap.jsx:960–975` — button rendered. `GlobalMap.css:847–869` — `.nixie-replay-btn img { width: 96px; height: 96px; }`. Positioned `position: absolute; bottom: 16px; right: 16px` (confirmed in CSS). |
| NixieIntroFly on replay | ✓ | Clicking replay button captures button center coords, sets `nixieIntro`, renders `<NixieIntroFly>` which animates from button to Philippines, then clears `smunite_nixie_played` and starts journey. |
| Intro animation first visit (snap to PH then zoom out) | ✓ | `GlobalMap.jsx` Effect 2 — first visit: `sessionStorage.setItem('smunite_globalmap_visited','1')`, snaps to alt 0.5, then animates to 1.8 over 2500 ms. |
| Return visit — smooth glide, no flash | ✓ | `GlobalMap.jsx` Effect 2 — `hasVisited` branch: globe already starts at alt 0.5 (set in `buildGlobe`), glides to 1.8 over 1800 ms. No snap. |
| Scope toggle (International/National) | ✓ | Buttons in filter bar update `scope` and `scopeRef`. |
| View toggle (Globe/Grid) | ✓ | Buttons update `viewMode`. Globe destroyed on grid switch (Effect 1 returns early). |
| Partner sidebar list with search/filter | ✓ | Renders `map-partner-list` from `filtered` array. Search input updates `search` state. |
| Partner dialog on pin click | ✓ | `onPointClick → openPartner()` — fetches docs and people, flies globe to partner coords. |
| Continent panel (international) | ✓ | `onPolygonClick` triggers `handleContinentClick`; slide-in panel rendered at line ~960. |
| Island group panel (national) | ✓ | `handlePhRegionClick` triggered by polygon click in national view. |
| Status legend | ✓ | Rendered in `globe-legend` div with Active/Pending/Expired/SMU dots. |
| Scope badge top-left | ✓ | `globe-scope-badge` div shows "National View — Philippines" or "International View". |
| Day/night toggle REMOVED | ✓ | No day/night toggle found anywhere in `GlobalMap.jsx` or `GlobalMap.css`. Confirmed removed. |

**No issues.**

---

### 6. PARTNERS ✓

Confirmed: list with search and multi-term search (`MultiSearchInput`), filter by status/region/sort, Add/Edit/Delete modal, partner detail with documents and people tabs, MOU status badges (Active/Pending/Expired), contact persons, map link (lat/lng stored), `isNational` flag for national partners. The view/detail button is `ViewBtn` from `TableActions.jsx`. History tab links to `/partnerhistory`.

**No issues.**

---

### 7. PARTNER HISTORY ✓

Confirmed: Partner list on left, timeline modal on right showing renewal records per partner. Add/Edit/Delete renewal records (via `RenewalHistory` model route). Year filter for timeline. URL param `?partnerId=` auto-opens from notification links and TopBar expired/expiring partner notifications.

**No issues.**

---

### 8. PARTICIPANTS (Applicants) ✓

Confirmed: List with search, filter by mobility type and status. Add/Edit/Delete. All four mobility types present in `EMPTY_FORM` default and `mobilityBadge` map: Outbound Filipino Students, Inbound Foreign Students, IZN Involvement of Faculty, Foreign Visitors. School year field present. `globalMobilityAwardQualifier` boolean field present. Compliance checklist fields: `narrativeReport`, `evaluation`, `socialMediaChecklist`, `chedIASRegistration`, `chedR02Submission`, `chedEndorsement`.

**No issues.**

---

### 9. EVENTS ✓

Confirmed: List with status filter. Default filter is `'Active'` (which the backend translates to `Upcoming + Ongoing` via `filter.status = { $in: ['Upcoming', 'Ongoing'] }`). Backend auto-completes stale events on every `GET /api/events` call. Add/Edit/Delete. Live countdown on cards (`CardCountdown`) and in modal (`ModalCountdown`). Calendar view (`CalendarView`) with popover on day click. Collaborators and participants sub-lists in the add/edit form.

**No issues.**

---

### 10. CHED ACTIVITIES ✓

Confirmed: List with status filter default `'Active'` — backend translates to `{ $in: ['Pending', 'Submitted', 'For Revision'] }` (`chedactivities.js:15–17`). Add/Edit/Delete. Related partners and participants sub-lists. Auto-open from notification param `?open=`. Deadline-soon highlighting (`isDeadlineSoon` within 14 days).

**No issues.**

---

### 11. MEMBERSHIPS ✓

Confirmed: Card-based list view. Add/Edit/Delete. Status filter, type filter. Expiry tracking with `expiryDate` field. `expiryDate` feeding into the notifications API (90-day window). Stats tile shows Active, Inactive, Expiring counts.

**No issues.**

---

### 12. DOCUHUB ✓

Confirmed: Document list with folder sidebar (`DIRS` / `DIR_TYPE_MAP`). Upload via Supabase Storage (`documents.js` — `multer.memoryStorage()` → `supabase.storage.from('documents').upload()`). View/download via `externalLink` (Supabase public URL). Delete removes from both MongoDB and Supabase (`deleteFromSupabase`). Storage usage widget (`GET /api/documents/storage`). Partner and applicant linkage.

**No issues.**

---

### 13. ACTIVITY LOGS ✓

Confirmed: Auto-logged across all CRUD operations (every route calls `ActivityLog.create()`). Filterable by category (`CATEGORY_ICONS` map). Search by keyword (debounced). Export CSV via `downloadCSV('reports/export/activitylogs', …)` — the export endpoint exists in `reports.js`.

**No issues.**

---

### 14. REPORTS ✓ with minor gap

| Item | Status | Evidence |
|------|--------|----------|
| 7 tabs | ✓ | `TABS` array in `Reports.jsx`: Enrollment Trend, Partners, Participants, Events, Memberships, CHED, Insights. |
| Insights tab | ✓ | `generateInsights()` function — rule-based DSS reading `data` and `trend`. Severity-sorted (`SEVERITY_ORDER`): danger → warning → info → good. Findings + recommended actions rendered. |
| `COLORS` constant defined | ✓ | `Reports.jsx:line 190` — `const COLORS = ['#292974', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2'];`. No white-screen risk. |
| Export CSV per tab | ✓ for 5 tabs | Partners, Participants, Events, Memberships, CHED all have Export CSV buttons. |
| **Missing Export CSV** | ⚠️ **Gap** | **Enrollment Trend tab** and **Insights tab** have **no Export CSV button**. This may be intentional (trend data is in the enrollment CSV; insights are dynamic), but it's absent compared to the stated feature list. |
| Print / Save PDF | ✓ | `Reports.jsx:905` — `<button … onClick={() => window.print()}>`. `PrintOutlinedIcon` imported. Browser print dialog opens. |

**One minor gap: Enrollment Trend and Insights tabs lack Export CSV buttons.** All other tabs have them. No crash risk.

---

### 15. USER MANUAL ✓

Confirmed: `/manual` route active (`App.jsx`). `ManualContent.js` exports `MANUAL_PARTS` with exactly 15 parts (p1–p15). Each part has image-only sub-pages (`{ type: 'figure', src: '/SMUnite_User_Manual/pNpageM.jpg' }`). All 41 manual images confirmed in `dist/SMUnite_User_Manual/`. PDF download link points to `/SMUnite_User_Manual_v6.pdf`, served via `vercel.json` with `Content-Disposition: attachment`. PDF file confirmed in `dist/`.

**No issues.**

---

### 16. PUBLIC APPLICATION FORM ✓

Confirmed: `/apply` route in `App.jsx` (no `PrivateRoute` wrapper — public). `ApplicationFormPage.jsx` renders header with `SMUnite_PublicForm_Logo.png`. The logo file was updated in the latest commit (`fd244309`) and correctly reflects in both `public/` (4,603,849 bytes) and `dist/` (same size, same timestamp — both updated together). Form submits to `POST /api/applicationforms` (no auth). Activity dropdown populated from `GET /api/applicationforms/public-events` (no auth). First/last name required validation present.

**No issues.**

---

### 17. NOTIFICATIONS ✓

Confirmed: Bell icon with live badge in `TopBar.jsx`. Fetches `GET /api/reports/notifications` on mount, every 30 s, on tab focus, and after any `smunite:mutated` event. Five tabs: Events, Expired, Expiring, Memberships, Applications. Counts: expired partners, expiring partners (90 days), expiring memberships (90 days), events starting within 7 days, events ending within 3 days, pending applications. `totalAlerts` shown on bell badge. Countdown timers inside event notification items via `NotifCountdown` hook.

**No issues.**

---

### 18. GENERAL ✓ with one gap

| Item | Status | Evidence |
|------|--------|----------|
| Build clean | ✓ | `dist/` contains only two asset chunks (`globe.gl-CAJO5-kE.js`, `index-DKlpzvGN.css`, `index-DthDNKNg.js`). No broken imports detected in source. |
| `vercel.json` routes cover webm, mp4, pdf, static assets | ✓ | Routes include explicit PDF entry, `SMUnite_User_Manual` directory, `/assets/`, and a catch-all regex `\.(js|css|png|jpg|jpeg|gif|svg|ico|woff|woff2|ttf|eot|map|webm|mp4|pdf)`. |
| `dist/` committed and pushed | ✓ | `dist/` contents visible in workspace and tracked by git (latest commit updated `dist/SMUnite_PublicForm_Logo.png`). |
| Autosave commits to main | ✓ | `git log` shows "auto: save changes" commits. HEAD is `fd244309 (HEAD -> main)`. |
| MongoDB keep-alive (ping) | ✓ | `AuthContext.jsx:21–26` — pings `GET /api/health` immediately on login, then every 4 minutes while user is active. |
| **Supabase keep-alive** | ❌ **Missing** | No Supabase ping anywhere in the codebase (searched all `.js`/`.jsx` files). The free-tier Supabase bucket will pause after inactivity. The user asked specifically for a Supabase ping on login, but it was never added. |

---

## Issues and Recommendations

### ❌ Issue 1 — Supabase keep-alive not implemented (Priority: Medium)

**What's missing:** The user explicitly requested a Supabase ping on every login to prevent the free-tier bucket from sleeping. MongoDB has this (a `GET /api/health` call on login + every 4 minutes via `AuthContext.jsx`). There is no equivalent for Supabase.

**Recommended fix:** In `AuthContext.jsx`, inside the same `useEffect` that pings MongoDB, also call a lightweight Supabase operation on login. The simplest approach is a backend endpoint like `GET /api/health` (already exists) where the server also does `supabase.storage.getBucket('documents')` or `supabase.from('some_table').select('id').limit(1)`. Alternatively, add a separate `GET /api/ping-supabase` endpoint and call it once from `AuthContext` when the user logs in.

---

### ⚠️ Issue 2 — Enrollment Trend and Insights tabs missing Export CSV (Priority: Low)

**Location:** `Reports.jsx` — `trend` and `insights` panels.

**Impact:** Minor UX gap vs. stated feature list. No crash risk. The `export/applicants` endpoint already returns all participant data including school year, so the trend data is indirectly exportable from the Participants tab.

**Recommended fix:** Add an Export CSV button to the Enrollment Trend panel that calls `downloadCSV('reports/export/applicants', 'enrollment.csv')`. The Insights panel does not need CSV export (it shows dynamic rule output, not raw records).

---

### ✅ Confirmed Working — Items Previously Flagged as Risks

| Item | Verdict |
|------|---------|
| `COLORS` constant in Reports (was missing, caused white screen) | Fixed — defined on line ~190 of `Reports.jsx` |
| Nixie journey flag set immediately on start | Fixed — `sessionStorage.setItem('smunite_nixie_played','1')` before `setNixiePlaying(true)` |
| Return visit no jarring flash | Fixed — globe initialized at alt 0.5, glides to 1.8 on return; no snap-to-zero |
| Day/night toggle removed | Confirmed absent from both JSX and CSS |
| Public form logo updated | Confirmed — 4.6 MB PNG in both `public/` and `dist/`, updated in commit `fd244309` |
| `__APP_VERSION__` defined | Confirmed — `vite.config.js` injects it via `define:` |
| Tour auto-starts only once | Confirmed — flag written at `startTour()` call, before any navigation |

---

## File Citation Summary

| File | What was checked |
|------|-----------------|
| `frontend/src/pages/LoginPage.jsx` | Video freeze, triple-click, login, remember-me, forgot, live stats, globe |
| `frontend/src/context/AuthContext.jsx` | Remember-me storage, MongoDB ping, session flags on logout |
| `frontend/src/context/TourContext.jsx` | 18 tour steps, flag management, startTour/closeTour |
| `frontend/src/components/Layout.jsx` | Auto-start tour effect |
| `frontend/src/components/Sidebar.jsx` | Nav items, logo, tutorial button, manual link |
| `frontend/src/components/TopBar.jsx` | Notifications bell, 5 tabs, counts, event countdowns |
| `frontend/src/components/NixieJourney.jsx` | Journey animation, NixieIntroFly, route building |
| `frontend/src/pages/GlobalMap.jsx` | Globe init, scope/view toggle, Nixie flags, replay button, panels |
| `frontend/src/pages/GlobalMap.css` | `.nixie-replay-btn img { width: 96px; height: 96px }` |
| `frontend/src/pages/Dashboard.jsx` | 4 stat cards, globe (active intl only), region chart, activity log, quick actions |
| `frontend/src/pages/Reports.jsx` | 7 tabs, COLORS const, generateInsights(), severity sort, Print button, Export CSV per tab |
| `frontend/src/pages/Manual.jsx` | 15 parts, image-only pages, PDF download link |
| `frontend/src/pages/ManualContent.js` | All 15 parts confirmed (p1–p15), 41 images |
| `frontend/src/pages/ApplicationFormPage.jsx` | Public logo, form submission, no-auth endpoints |
| `frontend/src/pages/Events.jsx` | Status filter default 'Active', countdown, calendar view |
| `frontend/src/pages/ChedActivities.jsx` | Status filter default 'Active' (Pending+Submitted+For Revision) |
| `frontend/src/pages/Applicants.jsx` | 4 mobility types, school year, award qualifier, compliance fields |
| `frontend/src/pages/DocuHub.jsx` | Supabase upload, folder sidebar, storage widget |
| `frontend/src/pages/ActivityLogs.jsx` | Category filter, search, export |
| `frontend/src/pages/PartnerHistory.jsx` | Timeline modal, URL param auto-open, renewal CRUD |
| `frontend/src/pages/Memberships.jsx` | CRUD, expiry tracking, status/type filter |
| `backend/server.js` | Routes, health check, stats endpoint, MongoDB connect |
| `backend/routes/reports.js` | summary, enrollment-trend, dashboard, notifications, all CSV exports |
| `backend/routes/events.js` | Auto-complete on GET, 'Active' virtual filter |
| `backend/routes/chedactivities.js` | 'Active' virtual filter (Pending+Submitted+For Revision) |
| `backend/routes/documents.js` | Supabase upload/delete, multer memory storage |
| `backend/routes/applicationforms.js` | Public endpoints (no auth), auto-complete events |
| `backend/middleware/auth.js` | JWT protect middleware |
| `vercel.json` | Routes: api, uploads, PDF, manual images, assets, webm/mp4, catch-all |
| `frontend/dist/` | All assets, images, PDF, webm confirmed present |
| `frontend/public/` | Same assets confirmed in source |
| `frontend/vite.config.js` | `__APP_VERSION__` define, proxy config |
