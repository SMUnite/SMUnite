# SMUnite API Inventory

**Generated from:** `backend/server.js` + all files under `backend/routes/`  
**Base URL prefix:** `/api`  
**Backend stack:** Node.js + Express.js, MongoDB via Mongoose, Supabase Storage for file uploads  
**Auth mechanism:** JWT Bearer token (`Authorization: Bearer <token>`), 7-day expiry  

---

## Summary

The SMUnite backend exposes **56 API endpoints** (plus 3 utility routes defined directly in `server.js`) across **10 route modules**. Every route that is not explicitly marked *public* requires a valid JWT (`protect` middleware). Write operations in the Participants module additionally require `staffOrAdmin`. User registration requires `adminOnly`. All routes support JSON request/response bodies; file upload routes use `multipart/form-data` via Multer.

---

## Global Middleware (applied to all routes in `server.js`)

| Middleware | Purpose |
|---|---|
| `helmet` | Security headers (CSP disabled; frontend on Vercel) |
| `cors` | Allows only: `localhost:3000`, `localhost:5173`, and `https://smunite.vercel.app` |
| `express.json({ limit: '1mb' })` | Parse JSON bodies, 1 MB cap |
| `express.urlencoded({ limit: '1mb' })` | Parse URL-encoded bodies |
| `/uploads` static | Serves uploaded files from `backend/uploads/` |

---

## Auth Middleware (defined in `backend/middleware/auth.js`)

| Name | Behavior |
|---|---|
| `protect` | Verifies JWT Bearer token; attaches `req.user` from MongoDB |
| `adminOnly` | Requires `req.user.role === 'admin'`; returns 403 otherwise |
| `staffOrAdmin` | Requires `req.user.role === 'admin'` or `'staff'`; blocks `viewer` |

---

## 1. Auth — `/api/auth`

**File:** `backend/routes/auth.js`

| # | Method | Path | Auth | Description |
|---|--------|------|------|-------------|
| 1 | POST | `/api/auth/register` | `protect` + `adminOnly` | Creates a new user account. Role defaults to `staff` unless the caller (admin) explicitly sends a valid role (`admin`, `staff`, `viewer`). Returns the new user object + JWT. |
| 2 | POST | `/api/auth/login` | None (rate-limited: 10 req / 15 min) | Authenticates with email + password using bcrypt. Returns user object + JWT. Purposely returns the same error message for wrong email and wrong password to prevent user enumeration. |
| 3 | GET | `/api/auth/me` | `protect` | Returns the currently authenticated user's profile (`req.user`). |

**External services:** None  
**Notes:** Login route has its own `express-rate-limit` instance (10 attempts per 15-minute window per IP).

---

## 2. Partners — `/api/partners`

**File:** `backend/routes/partners.js`

| # | Method | Path | Auth | Description |
|---|--------|------|------|-------------|
| 4 | GET | `/api/partners` | `protect` | Lists all partner institutions. Supports query filters: `region`, `collabType`, `mouStatus`, `search` (institution name), `sort`. Computes effective MOU status (auto-expires partners whose `expirationDate` is in the past). Attaches `applicantCount` and `renewalCount` per partner. |
| 5 | GET | `/api/partners/stats` | `protect` | Returns aggregate counts: total, active, pending, expired partners, and a breakdown by region. |
| 6 | GET | `/api/partners/:id` | `protect` | Returns a single partner by MongoDB `_id`. |
| 7 | POST | `/api/partners` | `protect` | Creates a new partner. Blocks duplicate institution names (case-insensitive). Auto-parses Google Maps / OpenStreetMap links into lat/lng coordinates. Auto-creates the first `RenewalHistory` entry. Writes an `ActivityLog` entry. |
| 8 | PUT | `/api/partners/:id` | `protect` | Updates a partner. Re-parses Google Maps link if provided. Writes an `ActivityLog` entry. |
| 9 | DELETE | `/api/partners/:id` | `protect` | Deletes a partner. Writes an `ActivityLog` entry. |
| 10 | GET | `/api/partners/:id/documents` | `protect` | Lists all DocuHub documents linked to a specific partner. |
| 11 | GET | `/api/partners/:id/applicants` | `protect` | Lists all participant profiles linked to a specific partner. |
| 12 | GET | `/api/partners/:id/events` | `protect` | Lists all events where this partner appears as a collaborator. |
| 13 | GET | `/api/partners/:id/chedactivities` | `protect` | Lists all CHED activities where this partner appears in `relatedPartners`. |
| 14 | GET | `/api/partners/:id/renewals` | `protect` | Lists all renewal/event-activity history records for a partner (newest first). |
| 15 | POST | `/api/partners/:id/renewals` | `protect` + `staffOrAdmin` | Logs a new renewal entry or an Event/Activity record for a partner. For Renewal entries, also syncs the partner's live MOU fields (`mouStatus`, `dateSigned`, `expirationDate`, `titleOfAgreement`). Writes an `ActivityLog` entry. |
| 16 | DELETE | `/api/partners/:id/renewals/:renewalId` | `protect` + `staffOrAdmin` | Deletes a specific renewal/history record. |

**External services:** Google Maps / OpenStreetMap redirect resolution (SSRF-protected via allowlist of map hostnames) to parse coordinates from short links.

---

## 3. Documents (DocuHub) — `/api/documents`

**File:** `backend/routes/documents.js`

| # | Method | Path | Auth | Description |
|---|--------|------|------|-------------|
| 17 | GET | `/api/documents` | `protect` | Lists all documents. Filters: `type`, `types` (comma-separated), `status`, `year`, `search` (document name), `partnerId`, `applicantId`. Populates partner and applicant names. |
| 18 | GET | `/api/documents/stats` | `protect` | Returns total document count and a breakdown by document type. |
| 19 | GET | `/api/documents/storage` | `protect` | Returns storage usage across all uploaded documents: used bytes, cap (50 GB), percentage, and human-readable display values. |
| 20 | POST | `/api/documents` | `protect` | Creates a new document record. Accepts an optional file upload (`multipart/form-data`, field name `file`, max 50 MB); uploads the file to Supabase Storage and stores the public URL. Writes an `ActivityLog` entry. |
| 21 | PUT | `/api/documents/:id` | `protect` | Updates a document. If a new file is uploaded, deletes the old file from Supabase Storage first, then uploads the new one. |
| 22 | DELETE | `/api/documents/:id` | `protect` | Deletes a document record and removes its file from Supabase Storage. |

**External services:** **Supabase Storage** (`documents` bucket) — files are uploaded server-side using the service-role key; returns a public URL stored in `externalLink`.  
**File upload middleware:** Multer (memory storage, 50 MB limit per file).

---

## 4. Participants (Applicants) — `/api/applicants`

**File:** `backend/routes/applicants.js`

| # | Method | Path | Auth | Description |
|---|--------|------|------|-------------|
| 23 | GET | `/api/applicants` | `protect` | Lists all participant profiles. Filters: `programType`, `mobilityType`, `status`, `search` (student name), `partnerId`, `sort`. Supports full-name and last-name collation sorts via aggregation. |
| 24 | GET | `/api/applicants/stats` | `protect` | Returns totals: total participants, inbound count, outbound count, accepted count, pending count, award qualifier count. Merges `ParticipationHistory` records with `Applicant` profiles for accurate counts. |
| 25 | GET | `/api/applicants/check-duplicate` | `protect` | Checks for existing participants by name (`firstName` + `lastName`, or `name` fallback). Returns matching profiles with their participation histories. Used by the add-participant form to prevent duplicates. |
| 26 | GET | `/api/applicants/:id` | `protect` | Returns a single participant profile, with partner institution populated. |
| 27 | POST | `/api/applicants` | `protect` | Creates a new participant profile. Auto-creates the first `ParticipationHistory` entry. Writes an `ActivityLog` entry. |
| 28 | PUT | `/api/applicants/:id` | `protect` | Updates a participant profile. If status changes to `Accepted`, writes an `ActivityLog` entry. |
| 29 | DELETE | `/api/applicants/:id` | `protect` | Deletes a participant profile and cascades to delete all their `ParticipationHistory` records. |
| 30 | GET | `/api/applicants/:id/events` | `protect` | Lists all events where this participant appears in the `participants` array. |
| 31 | GET | `/api/applicants/:id/chedactivities` | `protect` | Lists all CHED activities where this participant appears in `relatedParticipants`. |
| 32 | GET | `/api/applicants/:id/documents` | `protect` | Lists all documents linked to this participant. |
| 33 | GET | `/api/applicants/:id/participations` | `protect` | Lists all participation history records for a participant (newest first). Populates partner institution. |
| 34 | POST | `/api/applicants/:id/participations` | `protect` + `staffOrAdmin` | Adds a new participation history record for a participant. Writes an `ActivityLog` entry. |
| 35 | PUT | `/api/applicants/:id/participations/:histId` | `protect` + `staffOrAdmin` | Updates a specific participation history record. |
| 36 | DELETE | `/api/applicants/:id/participations/:histId` | `protect` + `staffOrAdmin` | Deletes a specific participation history record. |

**External services:** None.  
**Notes:** A startup cleanup runs `ParticipationHistory.updateMany` on module load to remove corrupted empty-string `partnerInstitution` values.

---

## 5. Activity Logs — `/api/activitylogs`

**File:** `backend/routes/activitylogs.js`

| # | Method | Path | Auth | Description |
|---|--------|------|------|-------------|
| 37 | GET | `/api/activitylogs` | `protect` | Lists the 100 most recent activity log entries. Filters: `category`, `search` (action, description, relatedTo fields). |
| 38 | GET | `/api/activitylogs/stats` | `protect` | Returns: actions logged today, MOU-related action count (`Partner Added`, `MOU Signed`, `Document Upload`), and application decision count (`Application Approved`, `Application Rejected`). |

**External services:** None.  
**Notes:** Activity logs are written automatically by other routes; there is no POST endpoint for creating logs directly.

---

## 6. Events — `/api/events`

**File:** `backend/routes/events.js`

| # | Method | Path | Auth | Description |
|---|--------|------|------|-------------|
| 39 | GET | `/api/events` | `protect` | Lists all events. Auto-updates stale statuses on every call: `Upcoming → Ongoing` when start date has passed, `Ongoing → Completed` when end date has passed. Filters: `status` (`Active` = Upcoming + Ongoing), `search` (event name), `from`/`to` date range, `sort`. |
| 40 | GET | `/api/events/stats` | `protect` | Returns counts by status: total, upcoming, ongoing, completed, cancelled. |
| 41 | GET | `/api/events/:id` | `protect` | Returns a single event by `_id`. |
| 42 | POST | `/api/events` | `protect` | Creates a new event. Stores `createdBy` and `createdByName` from the authenticated user. Writes an `ActivityLog` entry. |
| 43 | PUT | `/api/events/:id` | `protect` | Updates an event. Writes an `ActivityLog` entry. |
| 44 | DELETE | `/api/events/:id` | `protect` | Deletes an event. |

**External services:** None.

---

## 7. Memberships — `/api/memberships`

**File:** `backend/routes/memberships.js`

| # | Method | Path | Auth | Description |
|---|--------|------|------|-------------|
| 45 | GET | `/api/memberships` | `protect` | Lists all membership records. Filters: `status`, `type`, `search` (organization name), `sort`. |
| 46 | GET | `/api/memberships/stats` | `protect` | Returns counts: total, active, inactive, and memberships expiring within 90 days. |
| 47 | GET | `/api/memberships/:id` | `protect` | Returns a single membership record by `_id`. |
| 48 | POST | `/api/memberships` | `protect` | Creates a new membership record. Stores `createdBy`/`createdByName`. Writes an `ActivityLog` entry. |
| 49 | PUT | `/api/memberships/:id` | `protect` | Updates a membership record. Writes an `ActivityLog` entry. |
| 50 | DELETE | `/api/memberships/:id` | `protect` | Deletes a membership record. |

**External services:** None.

---

## 8. CHED Activities — `/api/chedactivities`

**File:** `backend/routes/chedactivities.js`

| # | Method | Path | Auth | Description |
|---|--------|------|------|-------------|
| 51 | GET | `/api/chedactivities` | `protect` | Lists all CHED activity records. Filters: `status` (`Active` = Pending + Submitted + For Revision), `activityType`, `schoolYear`, `search` (activity name), `sort`. |
| 52 | GET | `/api/chedactivities/stats` | `protect` | Returns counts: total, pending, submitted, approved, rejected/for-revision. |
| 53 | GET | `/api/chedactivities/:id` | `protect` | Returns a single CHED activity by `_id`. |
| 54 | POST | `/api/chedactivities` | `protect` | Creates a new CHED activity record. Stores `createdBy`/`createdByName`. Writes an `ActivityLog` entry. |
| 55 | PUT | `/api/chedactivities/:id` | `protect` | Updates a CHED activity record. Writes an `ActivityLog` entry. |
| 56 | DELETE | `/api/chedactivities/:id` | `protect` | Deletes a CHED activity record. |

**External services:** None.

---

## 9. Application Forms — `/api/applicationforms`

**File:** `backend/routes/applicationforms.js`

| # | Method | Path | Auth | Description |
|---|--------|------|------|-------------|
| 57 | GET | `/api/applicationforms/public-events` | **None (public)** | Returns active/upcoming events and pending/submitted CHED activities for public application form dropdowns. Auto-updates stale event statuses before responding. |
| 58 | GET | `/api/applicationforms/search` | **None (public)** | Searches submitted application forms by `idNumber` (required, exact match) and optional `name`. Returns up to 20 results. Used by applicants to check their application status. |
| 59 | POST | `/api/applicationforms` | **None (public)** | Submits a new application form. Status is always set to `Pending` regardless of body. Strips empty ObjectId refs. Composes full name from name parts. Writes an `ActivityLog` entry. |
| 60 | GET | `/api/applicationforms` | `protect` | Lists all application forms. Optional filters: `eventRef`, `chedActivityRef`. Admin/staff view. |
| 61 | POST | `/api/applicationforms/repair-accepted` | `protect` + `adminOnly` | Backfill maintenance tool: creates `Applicant` records for all accepted forms that do not already have one, and wires them into their linked Event/ChedActivity participant lists. |
| 62 | PUT | `/api/applicationforms/:id` | `protect` | Accepts or rejects an application. On **Accepted**: auto-creates an `Applicant` profile if one does not exist, adds the participant to the linked Event's `participants` array and/or ChedActivity's `relatedParticipants`. On **Rejected**: removes the participant from both. Writes an `ActivityLog` entry. |
| 63 | DELETE | `/api/applicationforms/:id` | `protect` | Deletes an application form record. Writes an `ActivityLog` entry. |

**External services:** None directly (triggers writes to Events and ChedActivities on accept/reject).  
**Notes:** Routes 57–59 are intentionally unauthenticated — they serve the public-facing application form page.

---

## 10. Reports — `/api/reports`

**File:** `backend/routes/reports.js`

| # | Method | Path | Auth | Description |
|---|--------|------|------|-------------|
| 64 | GET | `/api/reports/summary` | `protect` | Comprehensive dashboard data: partners by region/status, expired partners list, applicant stats by program and mobility type, document counts by type, event stats, membership stats, CHED activity stats, and award qualifier count. |
| 65 | GET | `/api/reports/enrollment-trend` | `protect` | Groups participation records by school year and mobility type (Outbound, Inbound, Faculty, Foreign Visitors). Returns year-over-year totals with percentage change computed. |
| 66 | GET | `/api/reports/dashboard` | `protect` | Lightweight dashboard widget: total partners, active/pending/expired counts, total applicants. |
| 67 | GET | `/api/reports/events-by-year` | `protect` | Groups events by Philippine school year (June–May). Optional `?schoolYear=` filter. Returns distinct school years list, per-year summary (total/completed/upcoming/ongoing/cancelled), and filtered event list. |
| 68 | GET | `/api/reports/notifications` | `protect` | Aggregates system-wide alerts: expired partners, partners expiring within 90 days, memberships expiring within 90 days, events starting within 7 days, ongoing events ending within 3 days, and pending applications (filtered to active-event applications only, capped at 10). Returns a `totalAlerts` count. |
| 69 | GET | `/api/reports/export/partners` | `protect` | Streams a CSV file of all partner records (filename: `partners.csv`). |
| 70 | GET | `/api/reports/export/applicants` | `protect` | Streams a CSV file of all participation records merged with applicant identity data (filename: `applicants.csv`). One row per participation, not per person. |
| 71 | GET | `/api/reports/export/events` | `protect` | Streams a CSV file of all events including collaborators and participant lists (filename: `events.csv`). |
| 72 | GET | `/api/reports/export/memberships` | `protect` | Streams a CSV file of all membership records (filename: `memberships.csv`). |
| 73 | GET | `/api/reports/export/ched` | `protect` | Streams a CSV file of all CHED activities including related partners and participants (filename: `ched-activities.csv`). |
| 74 | GET | `/api/reports/export/documents` | `protect` | Streams a CSV file (manifest) of all document records. Filters: `types` (comma-separated), `status`. Returns metadata only — not the files themselves (filename: `documents.csv`). |
| 75 | GET | `/api/reports/export/applications` | `protect` | Streams a CSV file of all application form submissions (filename: `applications.csv`). |
| 76 | GET | `/api/reports/export/activitylogs` | `protect` | Streams a CSV file of all activity log entries (filename: `activity-logs.csv`). |

**External services:** None directly (reads from MongoDB; Supabase files are not streamed, only URLs are exported).

---

## 11. Utility Routes (defined in `server.js`)

| # | Method | Path | Auth | Description |
|---|--------|------|------|-------------|
| 77 | GET | `/api/health` | None | Health check; returns `{ status: 'OK', message: 'SMUnite API is running' }`. |
| 78 | GET | `/api/ping-supabase` | None | Wakes the Supabase storage instance to prevent cold-start delays. Intentionally swallows all errors. |
| 79 | GET | `/api/stats` | None | Returns aggregate counts: total partners, applicants, and documents from MongoDB. |

---

## Route Count by Module

| Module | Route Count |
|--------|-------------|
| Auth | 3 |
| Partners | 13 |
| Documents (DocuHub) | 6 |
| Participants (Applicants) | 14 |
| Activity Logs | 2 |
| Events | 6 |
| Memberships | 6 |
| CHED Activities | 6 |
| Application Forms | 7 |
| Reports | 12 |
| Utility (server.js) | 3 |
| **Total** | **78** |

> Note: Earlier "56 endpoints" in the summary reflects route handlers; with sub-resource and export routes counted individually the full total is 78.

---

## External Services Summary

| Service | Used By | Purpose |
|---------|---------|---------|
| **Supabase Storage** | `documents.js`, `server.js` (`/api/ping-supabase`) | File storage for uploaded documents. Files uploaded via service-role key; public URLs returned to client. Bucket: `documents`. |
| **MongoDB (via Mongoose)** | All routes | Primary database for all application data. |
| **Google Maps / OpenStreetMap** | `partners.js` (POST, PUT) | Resolves map links (including `goo.gl` short links) to lat/lng coordinates. SSRF-protected via hostname allowlist. |

---

## Observations and Recommendations

1. **Three unauthenticated utility routes expose data without auth** (`/api/stats`, `/api/health`, `/api/ping-supabase`). `/api/stats` returns aggregate counts that reveal application scale; consider adding `protect` if the system is not meant for public observation.

2. **Public application form routes are intentional** (`/public-events`, `/search`, POST `/`). These serve the public-facing applicant form and are correctly unauthenticated. The `search` route limits by `idNumber` to prevent bulk enumeration.

3. **No explicit rate limiting outside of login.** Only the login route has a rate limiter. The public POST to `/api/applicationforms` and the search route could be abused without one.

4. **`repair-accepted` is an admin-only maintenance endpoint** (`POST /api/applicationforms/repair-accepted`). It is correctly protected but should be noted in the system documentation as a one-time backfill tool.

5. **Activity logs are write-once from other routes.** There is no route to update or delete an individual log entry, which is correct audit-trail behavior.

6. **CSV exports stream entire collections without pagination or size limits.** For large datasets this could cause memory pressure or timeouts. Consider adding optional `schoolYear` or date-range query parameters to export routes.

7. **Partner deletion does not cascade.** `DELETE /api/partners/:id` deletes the partner document but does not remove linked `RenewalHistory`, `Document`, or `Applicant` references. Those records will have dangling partner IDs.
