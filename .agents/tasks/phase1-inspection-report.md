# Phase 1 Inspection Report — SMUnite (`revamp` branch)

**Date:** 2025 (current HEAD: `f6d543f4`, tag: `backup/pre-revamp`)
**Branch:** `revamp`
**Inspection scope:** All backend models, all route files, all frontend pages and key components.

---

## 1. Architecture and Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 (Vite), React Router v6, Recharts, MUI icons, `globe.gl` |
| Backend | Node.js + Express |
| Database | MongoDB via Mongoose (hosted externally, URI in `MONGO_URI` env) |
| File storage | Supabase Storage (`documents` bucket, 50 GB cap) |
| Auth | JWT (`jsonwebtoken`), bcryptjs for password hashing, roles: `admin` / `staff` / `viewer` |
| Deployment | Vercel (frontend static + backend serverless), `VERCEL=1` env variable gates local listener |
| Security | `helmet`, `express-rate-limit` (login: 10 req / 15 min), CORS allowlist |
| PWA status | **Not a PWA.** No `manifest.json`, no service worker, no Vite PWA plugin. The app is an HTTPS web app only — not installable. |

**Folder structure:**
```
SMUnite/
├── backend/
│   ├── middleware/auth.js
│   ├── models/           (11 Mongoose models)
│   ├── routes/           (10 Express router files)
│   ├── utils/participations.js
│   ├── scripts/
│   ├── seed.js
│   └── server.js
└── frontend/
    └── src/
        ├── components/   (Layout, Sidebar, TopBar, Tour, ConfirmDialog, Skeleton, MultiSelect, SearchableSelect, MultiSearchInput, TableActions, NixieJourneyModal)
        ├── context/      (AuthContext, TourContext)
        ├── hooks/        (useDebounce, useCountdown)
        ├── pages/        (all 17 page components)
        └── utils/        (downloadCSV, notifyMutated)
```

---

## 2. Existing Modules and Functionality

### Dashboard (`/dashboard`)
Displays four KPI cards (total partners, active collaborations, pending renewals, total participants). Renders a region pie chart and a list of all partners with their status badges. Admin-only section shows recent activity logs. Uses `GET /api/reports/dashboard` and `GET /api/partners/stats`.

### Global Map (`/globalmap`)
Interactive 3D globe (`globe.gl`). Plots partners that have `latitude`/`longitude` stored. Coordinates are parsed automatically from Google Maps links at save time (backend `resolveCoords()`). Partners without coordinates are not plotted.

### Partners (`/partners`)
Full CRUD for partner institutions. Supports multi-select document types, areas of collaboration, multiple contact persons, Google Maps link auto-parsing, CHED compliance fields, MOU date fields, and status badges. Includes inline participant list, renewal timeline, documents tab, events tab, and CHED activities tab per partner. CSV export available.

### Partner History (`/partnerhistory`)
Dedicated page showing all partners as a searchable list. Clicking a partner opens a timeline modal of `RenewalHistory` entries (both "Renewal" and "Event/Activity" types). Staff/admin can log new renewal or event entries inline.

### Participants (`/applicants`)
Full CRUD for participant profiles (Applicant model). Tracks mobility type (Outbound/Inbound/Faculty/Foreign Visitors), activity type, status (New/Under Review/Accepted/Rejected), compliance checklist (Narrative Report, Evaluation, Social Media, CHED IAS, R02, Endorsement), Global Mobility Award qualifier. Each profile has a participation history (ParticipationHistory sub-records). Duplicate detection before creation. CSV export.

### Events (`/events`)
Full CRUD for events. Card view + calendar view. Auto-transitions Upcoming→Ongoing→Completed based on date. Collaborator and participant lists per event. Live countdown timer on cards. Status badges with distinct colors.

### CHED Activities (`/chedactivities`)
Full CRUD for CHED compliance activities (IAS Registration, R02 Submission, etc.). Links to related partners and participants. Tracks status (Pending/Submitted/Approved/Rejected/For Revision), deadlines, school year.

### Memberships (`/memberships`)
Full CRUD for organizational memberships (AUN, SEAMEO, etc.). Tracks type, status, expiry, focal person, annual fee. Cards show expiry countdown. `daysBeforeExpiry` virtual.

### DocuHub (`/docuhub`)
Document repository. Upload to Supabase Storage or store external links. Categorized by type into folder-style navigation (MOUs & Agreements, Narrative Reports, Evaluations, CHED Documents, Social Media Posts, Evidence, Accomplishment Reports, Templates). Storage usage gauge (used vs 50 GB cap). CSV export.

### Application Forms (`/apply` — public, no auth)
Public web form for internationalization activity applications. Activity auto-fill from live events. ID-number lookup widget for returning applicants. Submits to `POST /api/applicationforms`.

### Application Forms Management (`ApplicationForms.jsx` — internal, no dedicated route in `App.jsx` but accessible from other modules)
Internal view of all submitted forms. Accept/Reject workflow that auto-creates Applicant records and links them to Events/ChedActivities on acceptance.

### Reports (`/reports`)
Tabbed analytics page (admin/staff only): Participation Trend (line chart by school year), Partners (region pie + status pie + expired list), Participants (mobility bar chart + program bar chart), Events (by-year filter + status breakdown), Memberships (type pie + expiring list), CHED (type/status charts), Insights (rule-based DSS generating action items). CSV export per section.

### Activity Logs (`/activitylogs` — admin only)
Timeline of system events with category icons, color coding, search, category filter, and CSV export. Limited to 100 most recent. Stats: actions today, MOU signings, pending approvals.

### Auth (`/login`)
Email/password login with JWT. Rate-limited. `remember me` persists to localStorage vs sessionStorage. Roles: `admin`, `staff`, `viewer`.

---

## 3. Database Models

### Partner (`backend/models/Partner.js`)
| Field | Type | Notes |
|-------|------|-------|
| `institutionName` | String, required | |
| `country` | String, required | |
| `region` | String enum | Asia / Europe / Americas / Africa / Oceania |
| `documents` | [String] | Multi-select from DOCUMENT_TYPES |
| `documentsOther` | String | Custom value when 'Other' checked |
| `collabType` | String | Legacy single-value field |
| `titleOfAgreement` | String | |
| `mouStatus` | String enum | Active / Pending / Expired / No Agreement / No Activity |
| `dateSigned` | Date | |
| `expirationDate` | Date | |
| `contactPerson` | String | Legacy single-value |
| `contactEmail` | String | Legacy single-value |
| `contactPhone` | String | Legacy single-value |
| `contactPersons` | [{name, email, phone}] | Multiple contacts (no country code) |
| `areasOfCollaboration` | [String] | Multi-select |
| `areasOther` | String | |
| `disciplineCovered` | [String] | |
| `natureOfCooperation` | String | |
| `activityCode` | String | |
| `activities` | [activitySchema] | Embedded sub-documents |
| `schoolYear` | String | |
| `chedIASDateRegistered` | Date | |
| `implementingUnit` | String | |
| `withEvidence` | Boolean | |
| `googleMapsLink` | String | |
| `latitude` / `longitude` | Number | Auto-parsed from Maps link |
| `isNational` | Boolean | Philippine domestic partner flag |
| `notes` | String | |
| `website` | String | |
| Virtual: `daysBeforeExpiry` | Number | Computed from expirationDate |

**Status values:** Active, Pending, Expired, No Agreement, No Activity. Expiration is computed dynamically in backend: if `expirationDate < now`, effective status becomes `Expired` regardless of stored `mouStatus`.

### Document (`backend/models/Document.js`)
| Field | Type | Notes |
|-------|------|-------|
| `documentName` | String, required | |
| `partner` | ObjectId → Partner | |
| `partnerName` | String | Denormalized |
| `type` | String enum | 20 values: MOU, MOA, Framework of Cooperation, Student Exchange Agreement, Agreement regarding Cooperation, Affiliation Agreement, Narrative Report, Evaluation, Social Media Post, CHED IAS Registration, CHED R02 Report, CHED IAS Linkage Registry, Evidence, Accomplishment Report, Report, Template, Other |
| `status` | String enum | Signed / Draft / Under Review / Expired / Submitted / Pending |
| `schoolYear` | String | |
| `year` | Number | |
| `mobility` | String enum | Inbound / Outbound / Faculty / N/A |
| `applicant` | ObjectId → Applicant | |
| `applicantName` | String | |
| `externalLink` | String | Supabase public URL or manual link |
| `isAccomplishmentReport` | Boolean | |
| `filePath` | String | Supabase storage path |
| `fileSize` | String | e.g. "2.4 MB" |
| `uploadedBy` | ObjectId → User | |
| `uploadedByName` | String | |

**No `isArchived` field.** Document archiving is **not implemented** in the model.

### Applicant (`backend/models/Applicant.js`)
| Field | Type | Notes |
|-------|------|-------|
| `studentName` | String, required | Full name |
| `firstName`, `middleName`, `lastName` | String | Split name fields |
| `idNumber` | String | |
| `courseAndYear` | String | |
| `studentLeadership` | String | |
| `programType` | String, required | Free text program name |
| `partnerInstitution` | ObjectId → Partner | |
| `partnerInstitutionName` | String | Denormalized |
| `submittedDate` | Date | |
| `mobilityType` | String enum | Outbound Filipino Students / Inbound Foreign Students / IZN Involvement of Faculty / Foreign Visitors |
| `dateOfArrival` | Date | |
| `preMobility`, `duringMobility`, `afterMobility`, `mobilityRequirement` | String | Narrative fields |
| `filesSubmitted`, `filesRequired` | Number | |
| `status` | String enum | New / Under Review / Accepted / Rejected |
| `globalMobilityAwardQualifier` | Boolean | |
| `awardReceived`, `iznAwardReceived` | String | |
| `isFaculty`, `isForeignVisitor` | Boolean | |
| `schoolYear` | String | |
| `school` | String | SAB, STEH, SEAIT, SHANS |
| `dateOfActivity` | String | |
| `natureOfInvolvement` | String | |
| `platform` | String | Physical / Online Course / Online |
| `sendingInstitution` | String | For inbound |
| `activityType` | String enum | Student Exchange / Faculty Exchange / Research / Internship-Practicum / Dual Degree / Joint Program / Conference-Event / Other |
| `activityStatus` | String enum | Planned / Ongoing / Completed |
| `activityStartDate`, `activityEndDate` | Date | |
| `narrativeReport`, `evaluation`, `socialMediaChecklist`, `chedIASRegistration`, `chedR02Submission`, `chedEndorsement` | Boolean | Compliance checklist |

**No `participantType` field distinguishing Student vs Faculty/Staff** beyond the `mobilityType` enum values (`IZN Involvement of Faculty`) and the `isFaculty` boolean.

### ParticipationHistory (`backend/models/ParticipationHistory.js`)
Mirrors most Applicant fields per-participation-record. One Applicant can have many ParticipationHistory entries. Used by reports to count unique participations. Auto-created on new Applicant POST.

### RenewalHistory (`backend/models/RenewalHistory.js`)
| Field | Type | Notes |
|-------|------|-------|
| `partner` | ObjectId → Partner, required | |
| `entryType` | String enum | Renewal / Event/Activity |
| `titleOfAgreement`, `documents`, `mouStatus`, `dateSigned`, `expirationDate` | — | Used when entryType = Renewal |
| `activityName`, `activityType`, `dateConducted`, `participantsInvolved`, `description` | — | Used when entryType = Event/Activity |
| `notes` | String | |
| `recordedDate` | Date | Override for past entries |
| `renewedBy` | ObjectId → User | |
| `renewedByName` | String | |

**No termination fields.** There is no `terminationDate`, `terminationReason`, or `terminationStatus` on either Partner or RenewalHistory.

### ActivityLog (`backend/models/ActivityLog.js`)
| Field | Type | Notes |
|-------|------|-------|
| `action` | String, required | Free text action name |
| `description` | String | Human-readable detail |
| `performedBy` | ObjectId → User | |
| `performedByName` | String | |
| `relatedTo` | String | Name of affected record (denormalized) |
| `category` | String enum | Document Upload / Partner Added / Renewal Pending / Application Approved / Application Rejected / MOU Expired / MOU Signed / Partner Updated / User Action / Other |
| Timestamps: `createdAt`, `updatedAt` | — | Auto via Mongoose |

**No before/after value capture.** The model stores a description string only — no `before` or `after` JSON snapshot of the changed document.

### Event (`backend/models/Event.js`)
eventName, description, venue, startDate (required), endDate, status enum (Upcoming/Ongoing/Completed/Cancelled), collaborators[] → Partner refs, participants[] → Applicant refs, notes, createdBy.

### Membership (`backend/models/Membership.js`)
organizationName, acronym, organizationType enum (6 values), website, description, membershipType enum (6 values), membershipStatus enum (Active/Inactive/Pending/Expired), dateJoined, expiryDate, focalPerson, focalEmail, focalPhone, focalSocial, benefits, annualFee, notes. Virtual: `daysBeforeExpiry`.

### ChedActivity (`backend/models/ChedActivity.js`)
activityName, activityType enum (6 values), schoolYear, implementingUnit, relatedPartners[], relatedParticipants[], dateSubmitted, dateApproved, deadline, status enum (Pending/Submitted/Approved/Rejected/For Revision), referenceNumber, remarks.

### ApplicationForm (`backend/models/ApplicationForm.js`)
Full applicant personal data (prefix, firstName, middleName, lastName, suffix, idNumber, homeAddress, dateOfBirth, contactNumber, email, facebookName, passportNumber, passportValidUntil), academic background (courseAndYear, coCurricularAffiliations, positionRole, activitiesConducted), extra-curricular, international mobility experience, activity details (internalizationActivity, eventRef, chedActivityRef, dateOfActivity, placeOfActivity, sponsors, internationalPartners, reasonForApplying), status (Pending/Accepted/Rejected).

### User (`backend/models/User.js`)
name, email, password (bcrypt, select:false), role enum (admin/staff/viewer), avatar, title.

---

## 4. Feature Classification

### MODULE 1 — Partner Management

#### 1.1 Country-code selector on phone fields
**Status: Missing**

The Partner model stores phone in `contactPhone` (legacy string) and within `contactPersons[].phone` (also plain string). No `countryCode` sub-field exists on either. The frontend Partners.jsx renders plain text inputs for phone. No country-code selector component exists anywhere in the codebase.

#### 1.2 Preferred Means of Communication field
**Status: Missing**

Searched all model files and form components. No field named `preferredContact`, `preferredMeans`, `communicationMethod`, or anything semantically equivalent exists on the Partner model or in the Partners.jsx form. This field does not exist anywhere.

#### 1.3 Partner ranking
**Status: Missing**

Searched across all models, routes, and frontend pages for `rank`, `score`, `weight`, `criteria`. Zero matches in source code (excluding compiled dist files). No ranking field on the Partner model, no ranking endpoint in `partners.js`, no ranking UI in `Partners.jsx`. **Do not invent ranking criteria — this requires explicit specification from stakeholders before implementation.**

#### 1.4 Partnership expiration tracking
**Status: Implemented**

The Partner model has `expirationDate` (Date) and `mouStatus` enum. The backend computes effective status dynamically: if `expirationDate < now`, status is overridden to `Expired` regardless of stored `mouStatus`. The `daysBeforeExpiry` virtual exists. The reports notifications endpoint (`GET /api/reports/notifications`) surfaces expired partners and partners expiring within 90 days. Frontend Dashboard and Reports pages display expired partner lists. **Notification is UI-only (dashboard alerts) — no email or push notification system exists.**

#### 1.5 Partnership renewal
**Status: Implemented**

The `RenewalHistory` model is fully implemented. `POST /api/partners/:id/renewals` creates entries, auto-syncs the partner's live agreement fields for Renewal-type entries. `GET /api/partners/:id/renewals` retrieves the full timeline. The PartnerHistory page renders this as a visual timeline. The Partners.jsx detail panel also shows the renewal tab. The workflow is complete.

#### 1.6 Partnership termination
**Status: Missing**

There is no `terminationDate`, `terminationReason`, or formal "Terminated" status value on the Partner model (mouStatus enum values: Active, Pending, Expired, No Agreement, No Activity). There is no way to formally end a partnership with a reason and recorded date. A partner can be deleted, but that is destructive. There is no soft-termination workflow.

---

### MODULE 2 — Document Management (DocuHub)

#### 2.1 Module rename
**Status: Current name is already "DocuHub"**

The sidebar label (`Sidebar.jsx` line `label: 'DocuHub'`), the page title (`DocuHub.jsx`), and the route (`/docuhub`) all use "DocuHub". The route file is `backend/routes/documents.js` and the model is `Document.js` (backend), but the user-facing label is already "DocuHub". **If the enhancement means renaming DocuHub to something else, the replacement name has not been confirmed — flag this.**

#### 2.2 File upload support
**Status: Partially Implemented**

Frontend hint text reads "PDF, DOCX, XLSX, PNG, JPG" (`DocuHub.jsx` line ~472). However, the `<input type="file">` has **no `accept=` attribute**, meaning any file type is accepted by the browser. The backend Multer configuration (`documents.js`) sets only a 50 MB size limit and no MIME-type filter — it accepts any file type. File type validation exists only as a UI hint label, not as an actual restriction on either frontend or backend.

#### 2.3 Document archiving
**Status: Missing**

The Document model has no `isArchived`, `archivedAt`, `archivedBy`, or equivalent field. There is no archive toggle in the DocuHub UI. Documents can only be deleted (hard delete, also removes the Supabase file).

#### 2.4 Document organization
**Status: Implemented**

Documents are categorized by `type` field (20 enum values). The DocuHub frontend maps types to folder-style "directories" (`DIR_TYPE_MAP` in `DocuHub.jsx`). Documents can be associated with a partner (via `partner` ObjectId) and/or a participant (via `applicant` ObjectId). Filter by type, status, year, partner, and applicant is supported on `GET /api/documents`.

---

### MODULE 3 — Reports and Analytics

#### 3.1 Year filter
**Status: Partially Implemented**

A school-year filter exists for the **Events** tab in Reports (uses `GET /api/reports/events-by-year?schoolYear=...`). The **Participation Trend** tab groups by school year. However, there is **no year/school-year filter on the Partners, Participants, or CHED tabs** — those tabs always show all-time aggregates. No global year selector applies to the summary.

#### 3.2 Participant count per school/institution
**Status: Partially Implemented**

The Partners list (`GET /api/partners`) returns an `applicantCount` per partner (from an aggregation over the Applicant collection). This count is displayed in the Partners page. However, there is **no dedicated report view** in the Reports page that shows participant counts grouped by partner institution in a sortable, exportable table format. The data is available from the API but not surfaced as a report.

#### 3.3 Statistical summaries — frequency, percentage, weighted mean
**Status: Partially Implemented**

**Frequency and percentage:** The Reports summary provides counts and the DSS insights engine computes percentages for partner status and participation trend. Bar charts and pie charts display frequency data. Year-over-year percentage change is computed for the participation trend.

**Weighted mean:** No weighted mean calculation exists anywhere in the codebase. The term does not appear in any source file. This would require defined criteria and weights that do not currently exist.

---

### MODULE 4 — Internationalization Activity Registration

#### 4.1 Activity registration (public application form)
**Status: Implemented**

`/apply` route renders `ApplicationFormPage.jsx`. The form collects full personal data (prefix/name/suffix, ID, address, DOB, contact, email, Facebook, passport), academic background, extra-curricular, and international mobility experience. It auto-fills activity details when the user selects a live event from a dropdown (`public-events` endpoint). An ID-number lookup widget pre-fills fields from prior submissions. Submit calls `POST /api/applicationforms` (no auth required).

#### 4.2 Separate forms for Student vs Faculty/Staff
**Status: Missing**

There is one unified application form (`ApplicationFormPage.jsx`). No conditional logic switches between a "Student form" and a "Faculty/Staff form". The `ApplicationForm` model has a `positionRole` field and `courseAndYear`, but there is no `applicantType` selector that changes which fields are shown. No separate form component for Faculty/Staff exists.

#### 4.3 Participant status tracking
**Status: Implemented**

Application form status: Pending → Accepted / Rejected (managed in `ApplicationForms.jsx`). Applicant profile status: New → Under Review → Accepted / Rejected (managed in `Applicants.jsx`). Activity status on ParticipationHistory: Planned → Ongoing → Completed. Accepting a form auto-creates an Applicant record and links them to the referenced Event and ChedActivity.

---

### MODULE 5 — History Logs

**What is logged:** Every significant system action creates an ActivityLog entry. Actions currently logged:
- Partner Added (on `POST /api/partners`)
- Partner Updated (on `PUT /api/partners`)
- Event/Activity Logged and Renewal Logged (on `POST /api/partners/:id/renewals`)
- Document Upload (on `POST /api/documents`)
- Application Received (on `POST /api/applicants`)
- Application Approved (on `PUT /api/applicants/:id` when status = Accepted)
- Participation Record Added (on `POST /api/applicants/:id/participations`)
- Event Created (on `POST /api/events`)
- Event Updated (on `PUT /api/events`)
- New Application Submitted (on public `POST /api/applicationforms`)
- Application Accepted / Application Rejected (on `PUT /api/applicationforms/:id`)
- Application Deleted (on `DELETE /api/applicationforms/:id`)

**Fields captured per log entry:** `action` (string), `description` (string), `performedBy` (User ObjectId), `performedByName` (string), `relatedTo` (affected record name), `category` (enum), `createdAt` (auto timestamp).

**Before/after values:** Not captured. The model has no `before` or `after` field. Only the description string records what changed. This means the audit trail shows that something changed, but not what the previous value was.

**Gaps in logging:** Partner deletes, document updates, document deletes, applicant deletes, event deletes, membership CRUD, CHED activity CRUD, and user management actions are **not logged** (no `ActivityLog.create()` call in those routes).

---

### MODULE 6 — Event Visual Improvements

**Current visual indicators (Events.jsx):**

| Status | CSS class | Color (from Events.css) |
|--------|-----------|------------------------|
| Upcoming | `ev-badge upcoming` | Blue tones |
| Ongoing | `ev-badge ongoing` | Green tones |
| Completed | `ev-badge completed` | Gray tones |
| Cancelled | `ev-badge cancelled` | Red tones |

Each event card shows:
- `StatusBadge` component with text label (not color-only)
- `CardCountdown` component with live countdown timer (days/hours/minutes/seconds for Upcoming and Ongoing)
- Icon (`TimerOutlinedIcon`) in the countdown
- Completed and Cancelled cards show text labels ("Completed", "Cancelled") not timers

**Calendar view:** Implemented — `CalendarMonthOutlinedIcon` toggle exists in Events.jsx (ViewModule vs CalendarMonth button, line ~25 imports). The calendar view shows events on a monthly grid.

**Status is communicated by both color and text** — badges always show the status text label, not color alone. This is accessible.

---

### MODULE 7 — Record Autofill

**Currently autofilling:**
- **ApplicationFormPage.jsx:** When user selects an event from the activity dropdown, `internalizationActivity`, `eventRef`, `dateOfActivity`, `placeOfActivity`, and `internationalPartners` auto-fill from the Event record. The ID-number lookup widget pre-fills name, activity, and date from prior form submissions.
- **applicationforms.js (backend):** When a form is accepted, the Applicant record is auto-created from form fields (name, courseAndYear, etc.) and linked to the Event/ChedActivity.

**Forms that ask for data already stored and could autofill:**
- **Applicants.jsx (new participant form):** The `partnerInstitutionName` is a free-text field that duplicates the partner's stored name — it does not auto-fill from the selected partner ObjectId.
- **DocuHub.jsx upload form:** `partnerName` is typed manually, not fetched from the linked partner record. `applicantName` is typed manually, not fetched from the linked applicant.
- **Events.jsx (new event form):** Collaborator `partnerName` is typed manually alongside the partner ObjectId dropdown — not auto-filled from the selected partner.
- **ChedActivities.jsx:** Related partner/participant names are typed manually in addition to their ObjectId selectors.
- **RenewalHistory form (PartnerHistory.jsx):** When creating a Renewal entry, `titleOfAgreement` and `mouStatus` are typed manually even though the partner's current values are already stored. The backend falls back to partner data for empty fields, but the frontend does not pre-fill the form fields.

---

## 5. Conflicts, Risks, and Unclear Requirements

### 🚩 Ranking criteria not defined
The original instructions say "do not invent partner ranking criteria." No ranking logic, scoring field, weight, or criteria exist anywhere in the codebase. **Implementation requires the client to define the ranking criteria, their weights, and the data inputs before any code can be written.** This is blocked.

### 🚩 DocuHub rename — replacement name not confirmed
The current label is "DocuHub". The enhancement says to rename the module, but no replacement name appears in the instructions. **Confirm the new name before implementing** to avoid a double rename.

### ⚠️ File upload type validation is inconsistent
The frontend shows "PDF, DOCX, XLSX, PNG, JPG" as a hint but has no `accept=` attribute on the file input. The backend has no MIME-type validation. Any file type can currently be uploaded. If the intent is to restrict to those five types, both frontend and backend need changes.

### ⚠️ No before/after audit trail
Adding before/after value capture to ActivityLog requires either: (a) a schema migration to add `before`/`after` fields and updating every logging call site, or (b) a separate `AuditEntry` model. All existing logs will have no before/after data. This risks misleading the UI if before/after is displayed for mixed old/new records.

### ⚠️ No termination workflow — delete is destructive
Currently the only way to remove a partner is hard delete (`DELETE /api/partners/:id`), which also silently orphans linked Applicants, Documents, and RenewalHistory records (the route does not cascade). Adding a termination status requires a new `mouStatus` enum value ("Terminated") and new fields (`terminationDate`, `terminationReason`). This is a schema migration on the Partner model.

### ⚠️ Separate Student / Faculty forms require schema changes
Splitting the application form by applicant type requires either: a new `applicantType` field on ApplicationForm and conditional rendering, or two separate form components with different field sets. The backend ApplicationForm model has no `applicantType` field.

### ⚠️ Participant count per institution as a report view
The data exists (applicantCount on each partner object) but building a dedicated sortable report view requires a new API endpoint or the frontend consuming the existing `/api/partners` response in the Reports page.

### ⚠️ Country-code selector — phone storage format
Adding a country code requires deciding whether to store it as a separate field (e.g., `contactPersons[].phoneCountryCode`) or as a combined E.164 string. Existing data has no country code stored. A migration strategy is needed.

### ℹ️ PWA status mismatch
The manuscript describes SMUnite as a PWA, but the app has no `manifest.json` and no service worker. It is not installable. This may be flagged during the defense panel review.

### ℹ️ Weighted mean — no basis in codebase
Weighted mean is mentioned as a desired statistic. No criteria, weights, or scale exist in the system. This cannot be implemented until the formula and input variables are defined.

### ℹ️ ActivityLog gaps
Partner deletes, document deletes, membership CRUD, CHED activity CRUD, and user management are not logged. If a full audit trail is required, these gaps need to be filled in their respective route files.

---

## 6. Recommended Implementation Order

Order by dependency depth and risk to existing data:

**Tier 1 — Zero schema changes, low risk (safe to do first):**
1. **File upload type validation** (1.2 above, also 2.2) — add `accept=` to DocuHub file input, add MIME filter to Multer. No data migration.
2. **Record autofill improvements** (Module 7) — pre-fill partner/applicant names from selected ObjectId in DocuHub, Events, and ChedActivities forms. Frontend only.
3. **Participant count per institution as report view** (3.2) — the data exists; add a table to the Reports Participants tab consuming partner applicantCounts. Frontend only.
4. **Activity logs gap filling** (Module 5) — add `ActivityLog.create()` calls to delete and CRUD routes that currently don't log. Backend only, additive.
5. **Year filter on Reports tabs** (3.1) — add a school-year selector to Partners and Participants tabs; query already has `schoolYear` field on models. Backend filter + frontend selector.

**Tier 2 — Additive schema fields, low migration risk:**
6. **Preferred Means of Communication** (1.2) — add `preferredContact` field to Partner model and form. Additive; existing records get `undefined` (safe).
7. **Country-code on phone fields** (1.1) — add `phoneCountryCode` sub-field to `contactPersons[]`. Additive. Add country-code selector component to Partners form.
8. **Document archiving** (2.3) — add `isArchived` Boolean to Document model. Add archive/unarchive button in DocuHub. Filter archived docs by default.
9. **Separate Student / Faculty application forms** (4.2) — add `applicantType` field to ApplicationForm model, add conditional form rendering in ApplicationFormPage.jsx.

**Tier 3 — Enum changes / new status values, moderate risk:**
10. **Partnership termination** (1.6) — add "Terminated" to `mouStatus` enum, add `terminationDate` and `terminationReason` fields to Partner model. Update status badge and filter UI. No data migration required (additive enum value).

**Tier 4 — Requires external specification (blocked until clarified):**
11. **Partner ranking** (1.3) — blocked. Requires the client to define criteria, weights, and data inputs.
12. **Weighted mean statistics** (3.3) — blocked. Requires formula and variable definitions.
13. **DocuHub rename** — blocked. Requires confirmation of the new name.

---

*Report generated by read-only inspection of the `revamp` branch HEAD (`f6d543f4`). No files were modified.*
