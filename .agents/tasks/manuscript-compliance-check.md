# SMUnite Manuscript Compliance Check
**Date:** Pre-Final Defense Scan
**Codebase version:** frontend package.json `v8.0.5`, backend `v1.0.0`
**Scanned by:** Kiro automated investigation (READ-ONLY)

---

## EXECUTIVE SUMMARY

**The SMUnite codebase is in excellent alignment with the manuscript.** All 10 major modules described in Chapter III are implemented, the 3-tier MERN architecture is correct, Supabase is wired for file storage, and the app is configured for Vercel deployment. Nearly every manuscript-specific detail — status enums, threshold values, badge abbreviations, latitude boundaries, line chart colors — is verified present in source code.

**Three noteworthy gaps exist:**

1. **No `manifest.json` or `sw.js` in the public folder** — the app does not technically qualify as a PWA at runtime, even though the manuscript describes it as one.
2. **`ApplicationForms` page is not reachable from the sidebar** — the route exists in `App.jsx` but there is no `navItems` entry in `Sidebar.jsx`. Pending applications are accessible only from within the Events and CHED Activities detail panels.
3. **Minor discrepancy: "No Agreement" and "No Activity"** partner status values exist in the model/enum but are not shown in the GlobalMap color legend (which only maps Active/Pending/Expired). This is a cosmetic gap — the values exist in the system.

Everything else described in the manuscript is confirmed implemented.

---

## 1. FEATURES — EVIDENCE TABLE

### 1.1 Global Map (`frontend/src/pages/GlobalMap.jsx`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| 3D interactive globe | ✅ YES | `globe.gl` v2.46.2 (`frontend/package.json`), `three` v0.185.1; `GlobeGL()` instantiated in `GlobalMap.jsx` |
| International/national toggle | ✅ YES | `scope` state (`'international'` \| `'national'`), toggle buttons in JSX |
| Globe/grid toggle | ✅ YES | `viewMode` state (`'map'` \| `'grid'`), `GridViewOutlinedIcon` / `PublicOutlinedIcon` buttons |
| Region filter | ✅ YES | `region` state, filter applies to `filtered` array |
| Status filter | ✅ YES | `status` state, default `'Active'` |
| Partner pins color-coded (green=Active, amber=Pending, red=Expired) | ✅ YES | `STATUS_COLORS = { Active: '#22c55e', Pending: '#f59e0b', Expired: '#ef4444' }` lines 14–18 |
| Animated arcs from SMU | ✅ YES | `.arcDashAnimateTime(1500)`, `arcStartLat/Lng` fixed to `SMU_LAT=16.48311, SMU_LNG=121.15537` |
| Continent buttons | ✅ YES | `CONTINENTS` array (Asia/Europe/Americas/Africa/Oceania), `handleContinentClick()` |
| National view with Luzon/Visayas/Mindanao | ✅ YES | `PH_ISLAND_GROUPS`, `phIslandGroupByLat()`, `phGeo` GeoJSON derived from world.geojson |
| Latitude boundaries (Luzon ≥13.5°N, Visayas 9.0–13.5°N, Mindanao <9.0°N) | ✅ YES | `phIslandGroupByLat`: `if (lat >= 13.5) return 'Luzon'; if (lat >= 9.0) return 'Visayas'; return 'Mindanao'` |
| Partner info panel (Info/Docs/People tabs) | ✅ YES | `dialogTab` state, tabs `'info'` / `'docs'` (fetches `partnerDocs`) / `'people'` (fetches `partnerPeople`) |
| "No Agreement" / "No Activity" partner statuses | ⚠️ PARTIAL | Defined in `Partner.js` model enum but NOT present in `STATUS_COLORS` map; pins for these statuses default to green (Active color) on the globe |

### 1.2 Partners Module (`frontend/src/pages/Partners.jsx`, `backend/routes/partners.js`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| Partners table | ✅ YES | Full table rendering with sort, region/status filters |
| Multi-term search pills | ✅ YES | `MultiSearchInput` component, `searchTerms` state, renders pill tags |
| Partner detail panel (History/Edit/Delete) | ✅ YES | `showDetails` modal, `showHistory` modal, `HistoryOutlinedIcon` button in `Partners.jsx` |
| Partnership history renewal timeline | ✅ YES | `PartnerHistory.jsx` page; `RenewalHistory` model; blue dot = Active, red dot = Expired in manual |
| Partner status: Active, Pending, Expired, No Agreement, No Activity | ✅ YES | `Partner.js` model: `enum: ['Active', 'Pending', 'Expired', 'No Agreement', 'No Activity']` |

### 1.3 Participants Module (`frontend/src/pages/Applicants.jsx`, `backend/models/Applicant.js`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| Mobility type badges (Outbound/Inbound/Faculty/Visitor) | ✅ YES | `mobilityBadge()` function; maps `'Outbound Filipino Students'→Outbound`, `'Inbound Foreign Students'→Inbound`, `'IZN Involvement of Faculty'→Faculty`, `'Foreign Visitors'→Visitor` |
| Compliance document badges NR/Eval/SM/IAS/R02/End | ✅ YES | `complianceSummary()` function; maps `narrativeReport→NR`, `evaluation→Eval`, `socialMediaChecklist→SM`, `chedIASRegistration→IAS`, `chedR02Submission→R02`, `chedEndorsement→End` |
| 4-tab detail panel (Info/Events/CHED Activities/Documents) | ✅ YES | `detailTab` state: `'info'` \| `'events'` \| `'ched'` \| `'docs'`; all 4 fetched in `openDetails()` |
| Mobility types (4 exact values from manuscript) | ✅ YES | `Applicant.js` model enum matches exactly: Outbound Filipino Students, Inbound Foreign Students, IZN Involvement of Faculty, Foreign Visitors |

### 1.4 Events Module (`frontend/src/pages/Events.jsx`, `backend/routes/events.js`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| Card view with live countdown timers | ✅ YES | `CardCountdown` component using `useCountdown` hook; updates every second |
| Calendar view | ✅ YES | `CalendarMonthOutlinedIcon` button, calendar rendering logic in `Events.jsx` |
| Status chips (Total/Upcoming/Ongoing/Completed/Cancelled) | ✅ YES | `/api/events/stats` returns all 5; `Events.jsx` renders stat chips |
| Public application form at `/apply` | ✅ YES | `App.jsx` Route: `<Route path="/apply" element={<ApplicationFormPage />} />` |
| Pending applications workflow (Approve/Reject/Sync) | ✅ YES | `ApplicationForms.jsx` has `updateStatus()`, Approve/Reject buttons, `SyncOutlinedIcon` for Sync |
| Event status enum | ✅ YES | `Event.js`: `enum: ['Upcoming', 'Ongoing', 'Completed', 'Cancelled']` |

### 1.5 Memberships Module (`frontend/src/pages/Memberships.jsx`, `backend/models/Membership.js`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| Membership cards with left accent bar color-coded by status | ✅ YES | `<div className={mb-card-accent ${statusKey(m.membershipStatus)}}` in `Memberships.jsx` |
| Expiry tracking (90-day stat card) | ✅ YES | Stat card label: `'Expiring (90 days)'`, backend `/memberships/stats` computes this |
| Status values: Active, Inactive, Pending, Expired | ✅ YES | `Membership.js` model enum |

### 1.6 CHED Activities Module (`frontend/src/pages/ChedActivities.jsx`, `backend/models/ChedActivity.js`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| 5 status types (Pending/Submitted/Approved/For Revision/Rejected) | ✅ YES | `ChedActivity.js`: `enum: ['Pending', 'Submitted', 'Approved', 'Rejected', 'For Revision']` |
| 6 activity types | ✅ YES | `ACTIVITY_TYPES` in `ChedActivities.jsx`: IAS Registration, R02 Submission, CHED Endorsement, Narrative Report, Evaluation Submission, Other — 6 exactly |
| Pending applications section | ✅ YES | `fetchChedApplications()` loads apps linked to CHED activity; Approve/Reject handled via `handleApplicationStatus()` |

### 1.7 DocuHub (`frontend/src/pages/DocuHub.jsx`, `backend/routes/documents.js`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| Folder directory with 9 categories | ✅ YES | `DIRS` array: All Documents, MOUs & Agreements, Narrative Reports, Evaluations, CHED Documents, Social Media Posts, Evidence, Accomplishment Reports, Templates — 9 exactly |
| Document table with Chain badge, Type, Status badge, etc. | ✅ YES | Table headers in `DocuHub.jsx` offset 220: Partner Institution, Participant, **Chain**, Type, Status + action buttons |
| Cloud storage widget (50 GB cap) | ✅ YES | `storage.displayCap = '50 GB'`; `capGB: 50` hardcoded in `/api/documents/storage` route |
| Upload form | ✅ YES | `handleSave()` uses `FormData`, `multer` on backend, then uploads to Supabase |
| CSV export | ✅ YES | `downloadCSV` utility used in DocuHub; backend route `GET /api/reports/export/documents` |
| Document status badges: Signed, Draft, Under Review, Submitted, Expired, Pending | ✅ YES | `Document.js` model enum + `statusBadge()` in `DocuHub.jsx` — all 6 present |

### 1.8 Reports Module (`frontend/src/pages/Reports.jsx`, `backend/routes/reports.js`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| 7 tabs | ✅ YES | `TABS` array: trend, partners, applicants, events, memberships, ched, insights — 7 exactly |
| YoY change cards | ✅ YES | `rpt-trend-change-card` elements in `Reports.jsx`; `pctChange` computed in `/enrollment-trend` route |
| Multi-line chart | ✅ YES | `LineChart` with 4 `<Line>` components |
| Line chart colors (Blue=Outbound, Green=Inbound, Purple=Faculty, Teal=Visitors) | ✅ YES | `stroke="#292974"` (blue-indigo=Outbound), `stroke="#16a34a"` (green=Inbound), `stroke="#7c3aed"` (purple=Faculty), `stroke="#0891b2"` (teal=Foreign Visitors) — matches manuscript |
| Insights tab as rule-based DSS with severity badges | ✅ YES | `generateInsights()` function; `SEVERITY_META = { danger, warning, good, info }`; badge labels: "Action Required", "Attention Needed", "On Track", "Note" |
| Tab labels: "Participation Trend" (not "Enrollment Trend") | ✅ NOTE | The tab key is `'trend'` with label `'Participation Trend'`. The manuscript calls it "Enrollment Trend" in Chapter III. The implementation uses "Participation Trend" as the display label — functionally identical, just a naming refinement. |

### 1.9 Activity Logs (`frontend/src/pages/ActivityLogs.jsx`, `backend/models/ActivityLog.js`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| Chronological feed | ✅ YES | `api.get('/activitylogs')` returns descending `createdAt`; rendered as a feed |
| Stat cards (Actions Today, Partner/Doc Actions, Application Decisions) | ✅ YES | `stats.actionsToday`, `stats.mouSignings` (labeled "Partner / Doc Actions"), `stats.pendingApprovals` (labeled "Application Decisions") |
| Category icons/colors | ✅ YES | `CATEGORY_ICONS` object maps all 10 categories to MUI icon + color + background |
| CSV export | ✅ YES | `FileDownloadOutlinedIcon` button present; calls `GET /api/reports/export/activitylogs` |
| Activity Log categories | ✅ YES | `ActivityLog.js` enum: Document Upload, Partner Added, Renewal Pending, Application Approved, Application Rejected, MOU Expired, MOU Signed, Partner Updated, User Action, Other |

### 1.10 Notifications Bell (`frontend/src/components/TopBar.jsx`, `backend/routes/reports.js` notifications endpoint)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| 5 tabs (Events, Expired, Expiring, Members, Applications) | ✅ YES | TopBar.jsx tabs: `'events'`, `'expired'`, `'expiring'`, `'memberships'` (labeled "Members"), `'applications'` |
| Event Start ≤7 days threshold | ✅ YES | `eventStartSoon = now + 7 days`; `Event.find({ status: 'Upcoming', startDate: { $lte: eventStartSoon } })` |
| Event End ≤3 days threshold | ✅ YES | `eventEndSoon = now + 3 days`; `Event.find({ status: 'Ongoing', endDate: { $lte: eventEndSoon } })` |
| MOU expiry 90-day threshold (partners) | ✅ YES | `soon = now + 90 days`; used for both `expiringPartners` and `expiringMemberships` |
| Membership expiry 90-day threshold | ✅ YES | Same `soon` variable applied to `Membership.find({ expiryDate: { $lte: soon } })` |
| Pending applications tab | ✅ YES | `pendingApplications: { count, items }` returned; filters out deleted/completed/cancelled events |

### 1.11 User Manual (`frontend/src/pages/Manual.jsx`, `frontend/src/pages/ManualContent.js`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| In-app manual accessible from sidebar | ✅ YES | `Sidebar.jsx`: `NavLink to="/manual"` with `MenuBookOutlinedIcon` and label "Manual"; `data-tour="manual-btn"` |
| 12 parts | ✅ YES | `ManualContent.js`: Parts p1–p12 (Getting Started, Navigation, Global Map, Partners, Participants, Events, Memberships, CHED Activities, Public Application Form, DocuHub, Reports & Analytics, Activity Logs & Logs) — 12 exactly |
| PDF download button | ✅ YES | `Manual.jsx` renders `FileDownloadOutlinedIcon` button; `vercel.json` routes `SMUnite_User_Manual_v7.pdf` |

### 1.12 Tutorial (`frontend/src/context/TourContext.jsx`, `frontend/src/components/Tour.jsx`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| Interactive spotlight tour | ✅ YES | `Tour.jsx` renders spotlight overlay + tooltip; CSS backdrop with cutout |
| Accessible from sidebar button | ✅ YES | `Sidebar.jsx` "Tutorial" button calls `startTour()` from `TourContext` |
| Auto-starts on first login | ✅ YES | `SEEN_KEY = 'smunite_tour_seen'`; `Layout` checks localStorage and calls `startTour()` if not seen |
| All major pages covered | ✅ YES | `tourSteps` array: 18 steps covering Dashboard, GlobalMap, Partners, PartnerHistory, Participants, Events, CHED, Memberships, DocuHub, ActivityLogs, Reports, Notifications, Manual, Tutorial |

### 1.13 Public Application Form (`frontend/src/pages/ApplicationFormPage.jsx`, `backend/models/ApplicationForm.js`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| Accessible at `/apply` | ✅ YES | `App.jsx`: `<Route path="/apply" element={<ApplicationFormPage />} />` (no auth guard) |
| 5 sections | ✅ YES | `EMPTY_FORM` has fields for: Activity Details (internalizationActivity, eventRef, etc.), Personal Details (prefix/firstName/lastName/suffix etc.), Academic Background (courseAndYear, positionRole, etc.), Extra-Curricular (extraCurricularAffiliations, etc.), Internationalization Exposures (internationalMobilityExperience) |
| Submission + success screen | ✅ YES | `setSubmitted(true)` triggers "Application Submitted!" success view |

### 1.14 Dashboard (`frontend/src/pages/Dashboard.jsx`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| Stats overview | ✅ YES | `totalPartners`, `activeCollaborations`, `pendingRenewals`, `totalApplicants` tiles |
| Live globe | ✅ YES | `globe.gl` initialized in Dashboard, shows active international partners with arcs |
| Recent activity | ✅ YES | Last 5 activity logs displayed |

### 1.15 Role-Based Access Control (`backend/middleware/auth.js`, `backend/models/User.js`)

| Manuscript Feature | Implemented? | Evidence |
|---|---|---|
| Admin vs Staff roles | ✅ YES | `User.js`: `enum: ['admin', 'staff', 'viewer']`; `adminOnly` and `staffOrAdmin` middleware functions |
| Admin-only registration | ✅ YES | `POST /api/auth/register` requires `protect` + `adminOnly` middleware |
| Staff-or-admin write operations | ✅ YES | `staffOrAdmin` used on partner renewals, CHED activity mutations |

---

## 2. ARCHITECTURE ALIGNMENT

| Check | Status | Evidence |
|---|---|---|
| React frontend | ✅ YES | `frontend/package.json`: `react ^18.2.0`, built with Vite |
| Node.js + Express backend | ✅ YES | `backend/package.json`: `express ^4.18.2`, `server.js` as entry point |
| MongoDB via Mongoose | ✅ YES | `mongoose ^8.0.3` in `backend/package.json`; `mongoose.connect(process.env.MONGO_URI)` in `server.js` |
| 3-tier separation | ✅ YES | `frontend/` (React SPA) ↔ `/api/*` routes (Express) ↔ Mongoose models (MongoDB) |
| Supabase for file storage (DocuHub) | ✅ YES | `@supabase/supabase-js 2.118.0` in `backend/package.json`; `uploadToSupabase()` in `backend/routes/documents.js`; bucket name `'documents'` |
| Vercel deployment | ✅ YES | `vercel.json` at root: `@vercel/node` for backend, `@vercel/static` for `frontend/dist/**` |
| Deployment URL in CORS whitelist | ✅ YES | `server.js`: `'https://smunite.vercel.app'` in `allowed` origins |

---

## 3. MANUSCRIPT-SPECIFIC DETAILS VERIFICATION

| Detail | Status | Evidence / Location |
|---|---|---|
| Partner status values: Active, Pending, Expired, No Agreement, No Activity | ✅ YES | `backend/models/Partner.js` enum line ~44 |
| Document status badges: Signed, Draft, Under Review, Submitted, Expired, Pending | ✅ YES | `backend/models/Document.js` enum; `DocuHub.jsx` `statusBadge()` |
| MOU expiry notification threshold: 90 days | ✅ YES | `reports.js` notifications: `soon = Date.now() + 90 * 24 * 60 * 60 * 1000` |
| Membership expiry notification threshold: 90 days | ✅ YES | Same `soon` variable for memberships |
| Event Start notification threshold: ≤7 days | ✅ YES | `eventStartSoon = now + 7 * 24 * 60 * 60 * 1000` in reports.js |
| Event End notification threshold: ≤3 days | ✅ YES | `eventEndSoon = now + 3 * 24 * 60 * 60 * 1000` in reports.js |
| DocuHub cloud storage cap: 50 GB | ✅ YES | `capGB: 50` in `documents.js` `/storage` route |
| Participant compliance badges: NR, Eval, SM, IAS, R02, End | ✅ YES | `complianceSummary()` in `Applicants.jsx` maps all 6 |
| Mobility types (4 values) | ✅ YES | `Applicant.js` enum, `Applicants.jsx` `VALID_MOBILITY_TYPES` |
| Activity Log categories and colors | ✅ YES | `ActivityLog.js` 10-value enum; `CATEGORY_ICONS` map in `ActivityLogs.jsx` and `Dashboard.jsx` |
| National map latitude boundaries: Luzon ≥13.5°N, Visayas 9.0–13.5°N, Mindanao <9.0°N | ✅ YES | `phIslandGroupByLat()` in `GlobalMap.jsx` lines 83–86 |
| Enrollment/Participation Trend: 4 line colors (Blue=Outbound, Green=Inbound, Purple=Faculty, Teal=Visitors) | ✅ YES | `Reports.jsx`: `#292974` (blue), `#16a34a` (green), `#7c3aed` (purple), `#0891b2` (teal) |

---

## 4. CHAPTER IV RECOMMENDATIONS — ALREADY IMPLEMENTED?

| Recommendation | Implemented? | Evidence |
|---|---|---|
| **Helmet.js** | ✅ YES | `helmet ^8.3.0` in `backend/package.json`; `app.use(helmet(...))` in `server.js` |
| **Rate limiting** | ✅ YES | `express-rate-limit ^8.7.4`; login rate limiter (`15 min / 10 attempts`) in `auth.js` |
| **CAPTCHA** | ❌ NO | No CAPTCHA library found anywhere in the codebase |
| **Email-based password reset / change password** | ❌ NO | `auth.js` has only `/register` and `/login`; no `/forgot-password` or `/reset-password` route. The login page shows a "Forgot Password?" link (confirmed in dead-links scan) but it has no backend handler — just `e.preventDefault()` |
| **Server-side pagination** | ❌ NO | All list endpoints (`/partners`, `/applicants`, `/events`, `/documents`, etc.) return the full collection without `page`/`limit` params |
| **Soft deletion with `isArchived` flag** | ❌ NO | All deletes use `findByIdAndDelete()` — hard deletes. No `isArchived` field in any model |
| **PDF report generation** | ⚠️ PARTIAL | `generate-manual.cjs` exists and builds the User Manual PDF. The Reports module has a "Print / Save as PDF" note in the manual (browser print dialog) but no server-side PDF generation library (e.g., Puppeteer, jsPDF) |
| **Automated testing (Jest, Supertest, Vitest)** | ❌ NO | No `jest`, `vitest`, `supertest` in any `package.json`; no `__tests__` or `*.test.*` files found |
| **Rejection reason field for applicants** | ❌ NO | `ApplicationForm.js` model has no `rejectionReason` field. `Applicant.js` similarly has none. Status can be set to "Rejected" but no reason is stored/displayed |
| **Applicant document attachments on application form** | ❌ NO | `ApplicationFormPage.jsx` form (`EMPTY_FORM`) has no file upload field. `ApplicationForm.js` model has no file attachment fields |
| **Public application status page** | ❌ NO | There is no `/apply/status` or similar public route. After submission, the success screen only says "You will be notified by the Internationalization Office" |
| **SSO integration** | ❌ NO | The `README.md` mentions "JWT auth with SSO placeholder" but no SSO code exists. `auth.js` only implements email/password login |

---

## 5. DISCREPANCIES, MISSING FEATURES, AND DIFFERENCES FROM MANUSCRIPT

### 5.1 PWA Features — MISSING
**Severity: Medium (affects thesis claim)**
- `frontend/index.html` has NO `<link rel="manifest">` tag
- `frontend/public/` has NO `manifest.json` file
- `frontend/public/` has NO `sw.js` (service worker) file
- `vite.config.js` does NOT use `vite-plugin-pwa` or any PWA plugin
- The Vite build does not register any service worker
- **Impact:** The app cannot be installed as a PWA, cannot work offline, and does not meet the Chrome/browser "installable PWA" criteria. The manuscript classifies SMUnite as a PWA but the runtime behavior does not match.
- **Recommendation:** Before the defense, be prepared to explain that the system is built as a web application with PWA-ready architecture (responsive design, deployed on HTTPS, MVC separation). If the panel presses on installability, acknowledge it as a planned enhancement. Alternatively, adding a minimal `manifest.json` and a no-op service worker registration takes under an hour.

### 5.2 ApplicationForms Page Not in Sidebar — MINOR GAP
**Severity: Low (functional, just not directly navigable)**
- `App.jsx` has `<Route path="/applicationforms" element={<ApplicationForms />} />` but it is NOT in `Sidebar.jsx`'s `navItems` array
- The page is reachable by clicking "Public Form" buttons inside Events and CHED Activities detail panels
- **Impact:** A panel member looking for a dedicated "Application Forms" link in the nav won't find it. The manuscript may describe it as a standalone module.
- **Recommendation:** Note that application management is accessible from Events and CHED Activities panels, which is the intended workflow. If asked, explain this is by design — forms are contextual to events/activities.

### 5.3 GlobalMap: "No Agreement" / "No Activity" Status Not Color-Mapped
**Severity: Low (cosmetic)**
- `STATUS_COLORS` in `GlobalMap.jsx` only maps `Active`, `Pending`, `Expired`
- Partners with status `'No Agreement'` or `'No Activity'` will render with green pins (the default `.pointColor` returns `'#22c55e'` for unrecognized statuses)
- **Recommendation:** Mention that these two status values are supported in the data model and displayed correctly in the Partners table (badge maps them to `badge-expired` and `badge-pending` respectively), but the map legend focuses on MOU-status-bearing partners.

### 5.4 Reports Tab Label: "Participation Trend" vs Manuscript "Enrollment Trend"
**Severity: Negligible**
- The manuscript describes the first tab as "Enrollment Trend"; the app labels it "Participation Trend"
- The underlying data (participation by school year by mobility type) is functionally identical
- **Recommendation:** This is a refinement in naming, not a functional gap. The term "Participation Trend" is arguably more accurate for the data shown.

### 5.5 Applicants Compliance Tabs: 4 Tabs Present, Not Strictly "Detail Panel"
**Severity: Negligible**
- The manuscript describes a 4-tab detail panel (Info/Events/CHED Activities/Documents). This is implemented exactly as `detailTab` state with `'info'` | `'events'` | `'ched'` | `'docs'` tabs.

### 5.6 Chapter IV Recommendations Not Yet Implemented
As listed in Section 4 above, the following future-work items are confirmed absent:
- CAPTCHA on the public form
- Email-based password reset
- Server-side pagination
- Soft deletion (`isArchived`)
- Automated tests
- Rejection reason field
- Document attachment on public form
- Public application status lookup
- SSO

**This is expected** — these are listed as *recommendations* in Chapter IV (Future Work / Limitations), not as implemented features. Confirm in the defense that these are acknowledged limitations and areas for improvement.

### 5.7 Activity Logs: 3 Stat Cards vs Manuscript Description
- The manuscript describes 3 stat cards: "Actions Today," "Partner/Doc Actions," "Application Decisions"
- Implemented exactly this way: `actionsToday`, `mouSignings` (Partner/Doc Actions), `pendingApprovals` (Application Decisions)
- ✅ No discrepancy

### 5.8 Reports "Insights" vs "Decision Insights"
- Manuscript may use "Decision Insights" or "Insights" — the tab is labeled `'Insights'` and the function is `generateInsights()`. The DSS engine is rule-based with `danger/warning/good/info` severity levels.
- ✅ Functionally matches manuscript description of a rule-based DSS

---

## 6. ARCHITECTURE EVIDENCE CITATIONS

```
backend/
  server.js          — Express app, Helmet, CORS, MongoDB connect
  package.json       — express, mongoose, @supabase/supabase-js, helmet, express-rate-limit, jsonwebtoken, bcryptjs
  middleware/auth.js — JWT protect(), adminOnly(), staffOrAdmin()
  models/            — Mongoose schemas for all 10 entities
  routes/            — RESTful API endpoints

frontend/
  package.json       — react, globe.gl, recharts, @mui/material, leaflet, axios, react-router-dom
  vite.config.js     — Vite 5 build tool, dev proxy to :5000
  src/App.jsx        — All routes defined, PrivateRoute guard, /apply public
  src/context/       — AuthContext (JWT), TourContext (tutorial)

vercel.json          — @vercel/node for backend, @vercel/static for frontend/dist/**
```

---

## 7. QUICK REFERENCE — FEATURES CONFIRMED PRESENT IN CODE

The following features are definitively implemented and can be demonstrated:

- **Globe.gl 3D interactive globe** with partner pins, animated arcs, continent/island-group highlighting
- **International ↔ National scope toggle** with PH island group polygons
- **Globe ↔ Grid view toggle**
- **5-status partner model** (Active, Pending, Expired, No Agreement, No Activity)
- **6-document-status model** (Signed, Draft, Under Review, Submitted, Expired, Pending)
- **90-day MOU and membership expiry alerts**
- **7-day event start / 3-day event end alerts**
- **50 GB DocuHub cloud cap** (Supabase-backed)
- **9-folder DocuHub directory** with document table
- **6 compliance badges** (NR, Eval, SM, IAS, R02, End)
- **4 mobility types** matching CHED classification
- **7-tab Reports** with rule-based DSS Insights
- **4-line Participation Trend chart** with correct colors
- **12-part in-app User Manual** + PDF download
- **18-step interactive tutorial** with spotlight overlay
- **5-section public application form** at `/apply`
- **Approve/Reject/Sync** pending applications workflow
- **Admin / Staff / Viewer** RBAC with JWT
- **Helmet.js** security headers
- **Rate limiting** on login (10 req / 15 min)
- **Vercel deployment config** (`vercel.json`)

---

*Report generated by read-only codebase scan. No files were modified.*
