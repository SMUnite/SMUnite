# Dead Links & Broken Functionality Scan — SMUnite
**Date:** 2025  
**Scope:** frontend/src (all .jsx), backend/routes (all .js), App.jsx routes, Sidebar, TopBar

---

## Summary

Three confirmed broken routes/links and three form-level issues were found. The core notification wiring for applications is now already fixed (Events and ChedActivities both handle `?open=<id>`), but the **fallback path in TopBar still navigates to `/applicationforms`**, a route that does not exist in App.jsx. Everything else — all sidebar links, all backend API connections, all CRUD forms — is wired correctly and functional.

---

## 1. Dead / Broken Routes and Links

### 🔴 CRITICAL — TopBar.jsx: three references to `/applicationforms` (route does not exist)

**File:** `frontend/src/components/TopBar.jsx`

| Location | Code | Problem |
|---|---|---|
| Line 27 | `'/applicationforms': 'Application Forms'` | Entry in `pageTitles` map for a non-existent route — harmless on its own but confirms the intent was a real page |
| Line 326 | `const dest = … : '/applicationforms'` | **Fallback destination when an application has neither `eventRef` nor `chedActivityRef`** — clicking such a notification navigates to a blank/404 page |
| Line 341 | `onClick={() => goTo('/applicationforms')}` | "View all applications →" button at the bottom of the Applications tab also navigates to `/applicationforms` |

`App.jsx` has **no** `<Route path="applicationforms" …>`. The wildcard catch-all (`path="*"`) redirects to `/dashboard` instead, so the user lands on Dashboard with no feedback.

The page file `frontend/src/pages/ApplicationForms.jsx` **exists** in the filesystem but is never imported or routed in `App.jsx`. It is a fully built admin applications management page.

**Exact fix needed:** Either add `<Route path="applicationforms" element={<ApplicationForms />} />` to App.jsx and import the component, OR change the three TopBar references to `/applicants` (closest existing route). Given that `ApplicationForms.jsx` is complete and functional, adding the route is the right fix.

---

### 🟡 MEDIUM — Dashboard.jsx: search navigates to `/partners?search=` but Partners.jsx ignores it

**File:** `frontend/src/pages/Dashboard.jsx` line 237  
**Code:** `navigate('/partners?search=${dashSearch.trim()}')`

Partners.jsx does **not** import `useSearchParams` or `useLocation`. It has no `useEffect` that reads `?search=` from the URL. The user types in the Dashboard search box, presses Enter, lands on `/partners`, but the search field there is empty and unfilled. Silently does nothing.

---

### 🟡 MEDIUM — Applicants.jsx: partner link navigates to `/partners?highlight=` but Partners.jsx ignores it

**File:** `frontend/src/pages/Applicants.jsx` line 444  
**Code:** `navigate('/partners?highlight=${a.partnerInstitution._id || a.partnerInstitution}')`

Same root cause as above: Partners.jsx has zero URL param handling. The click navigates to `/partners` but the target partner is never highlighted or scrolled into view.

---

## 2. Broken or Missing API Connections

### All frontend → backend connections are intact

Every `api.get/post/put/delete` call from the frontend has a matching route in the backend. Full cross-reference:

| Frontend call | Backend route | Status |
|---|---|---|
| `api.get('/reports/notifications')` | `reports.js: GET /notifications` | ✅ |
| `api.get('/reports/dashboard')` | `reports.js: GET /dashboard` | ✅ |
| `api.get('/reports/summary')` | `reports.js: GET /summary` | ✅ |
| `api.get('/reports/enrollment-trend')` | `reports.js: GET /enrollment-trend` | ✅ |
| `api.get('/reports/events-by-year')` | `reports.js: GET /events-by-year` | ✅ |
| `api.get('/reports/export/partners')` | `reports.js: GET /export/partners` | ✅ |
| `api.get('/reports/export/applicants')` | `reports.js: GET /export/applicants` | ✅ |
| `api.get('/reports/export/events')` | `reports.js: GET /export/events` | ✅ |
| `api.get('/reports/export/memberships')` | `reports.js: GET /export/memberships` | ✅ |
| `api.get('/reports/export/ched')` | `reports.js: GET /export/ched` | ✅ |
| `api.get('/reports/export/documents')` | `reports.js: GET /export/documents` | ✅ |
| `api.get('/reports/export/applications')` | `reports.js: GET /export/applications` | ✅ |
| `api.get('/applicationforms/public-events')` | `applicationforms.js: GET /public-events` | ✅ |
| `api.post('/applicationforms')` | `applicationforms.js: POST /` | ✅ |
| `api.get('/applicationforms')` | `applicationforms.js: GET /` | ✅ |
| `api.put('/applicationforms/:id')` | `applicationforms.js: PUT /:id` | ✅ |
| `api.delete('/applicationforms/:id')` | `applicationforms.js: DELETE /:id` | ✅ |
| `api.post('/applicationforms/repair-accepted')` | `applicationforms.js: POST /repair-accepted` | ✅ |
| `api.get('/partners')` | `partners.js: GET /` | ✅ |
| `api.get('/partners/stats')` | `partners.js: GET /stats` | ✅ |
| `api.get('/partners/:id')` | `partners.js: GET /:id` | ✅ |
| `api.get('/partners/:id/applicants')` | `partners.js: GET /:id/applicants` | ✅ |
| `api.get('/partners/:id/events')` | `partners.js: GET /:id/events` | ✅ |
| `api.get('/partners/:id/chedactivities')` | `partners.js: GET /:id/chedactivities` | ✅ |
| `api.get('/partners/:id/documents')` | `partners.js: GET /:id/documents` | ✅ |
| `api.get('/partners/:id/renewals')` | `partners.js: GET /:id/renewals` | ✅ |
| `api.post('/partners/:id/renewals')` | `partners.js: POST /:id/renewals` | ✅ |
| `api.delete('/partners/:id/renewals/:renewalId')` | `partners.js: DELETE /:id/renewals/:renewalId` | ✅ |
| `api.post('/partners')` | `partners.js: POST /` | ✅ |
| `api.put('/partners/:id')` | `partners.js: PUT /:id` | ✅ |
| `api.delete('/partners/:id')` | `partners.js: DELETE /:id` | ✅ |
| `api.get('/events')` | `events.js: GET /` | ✅ |
| `api.get('/events/stats')` | `events.js: GET /stats` | ✅ |
| `api.get('/events/:id')` | `events.js: GET /:id` | ✅ |
| `api.post('/events')` | `events.js: POST /` | ✅ |
| `api.put('/events/:id')` | `events.js: PUT /:id` | ✅ |
| `api.delete('/events/:id')` | `events.js: DELETE /:id` | ✅ |
| `api.get('/chedactivities')` | `chedactivities.js: GET /` | ✅ |
| `api.get('/chedactivities/stats')` | `chedactivities.js: GET /stats` | ✅ |
| `api.get('/chedactivities/:id')` | `chedactivities.js: GET /:id` | ✅ |
| `api.post('/chedactivities')` | `chedactivities.js: POST /` | ✅ |
| `api.put('/chedactivities/:id')` | `chedactivities.js: PUT /:id` | ✅ |
| `api.delete('/chedactivities/:id')` | `chedactivities.js: DELETE /:id` | ✅ |
| `api.get('/memberships')` | `memberships.js: GET /` | ✅ |
| `api.get('/memberships/stats')` | `memberships.js: GET /stats` | ✅ |
| `api.put('/memberships/:id')` | `memberships.js: PUT /:id` | ✅ |
| `api.post('/memberships')` | `memberships.js: POST /` | ✅ |
| `api.delete('/memberships/:id')` | `memberships.js: DELETE /:id` | ✅ |
| `api.get('/documents')` | `documents.js: GET /` | ✅ |
| `api.get('/documents/stats')` | `documents.js: GET /stats` | ✅ |
| `api.get('/documents/storage')` | `documents.js: GET /storage` | ✅ |
| `api.post('/documents')` | `documents.js: POST /` (multipart) | ✅ |
| `api.put('/documents/:id')` | `documents.js: PUT /:id` (multipart) | ✅ |
| `api.delete('/documents/:id')` | `documents.js: DELETE /:id` | ✅ |
| `api.get('/applicants')` | `applicants.js: GET /` | ✅ |
| `api.get('/applicants/stats')` | `applicants.js: GET /stats` | ✅ |
| `api.get('/applicants/:id/events')` | `applicants.js: GET /:id/events` | ✅ |
| `api.get('/applicants/:id/chedactivities')` | `applicants.js: GET /:id/chedactivities` | ✅ |
| `api.get('/applicants/:id/documents')` | `applicants.js: GET /:id/documents` | ✅ |
| `api.post('/applicants')` | `applicants.js: POST /` | ✅ |
| `api.put('/applicants/:id')` | `applicants.js: PUT /:id` | ✅ |
| `api.delete('/applicants/:id')` | `applicants.js: DELETE /:id` | ✅ |
| `api.get('/activitylogs')` | `activitylogs.js: GET /` | ✅ |
| `api.get('/activitylogs/stats')` | `activitylogs.js: GET /stats` | ✅ |
| `api.post('/auth/login')` | `auth.js: POST /login` | ✅ |

**No orphaned backend routes** — every route defined in the backend is called by the frontend or serves a documented purpose.

---

## 3. Form Issues

### ApplicationFormPage.jsx (`/apply` — public form)
- **Submit handler:** `POST /api/applicationforms` via plain `fetch()` (not `api` instance, correct for unauthenticated public form). ✅
- **Validation:** Required fields checked before submit — firstName, lastName, and internalizationActivity. The HTML `required` attribute is also set on firstName/lastName inputs. ✅
- **Error feedback:** `setError()` renders an error div on validation failure and network failure. ✅
- **Reset after success:** Shows success screen; "Submit Another" button resets form state. ✅
- **Activity dropdown:** Correctly fetches from `/api/applicationforms/public-events`. ✅
- **Status: WORKING**

### Partners.jsx — add/edit form
- **Submit handler:** `POST /api/partners` / `PUT /api/partners/:id`. ✅
- **Validation:** institutionName required (guard on save). ✅
- **Error feedback:** ⚠️ No user-visible error message on API failure — catch block only calls `console.error`. If the server returns 400/500, the modal stays open but the user sees nothing.
- **Reset after success:** Modal closes and list refreshes. ✅
- **Status: FUNCTIONAL WITH MINOR GAP — no error toast on API failure**

### Events.jsx — add/edit form
- **Submit handler:** `POST /api/events` / `PUT /api/events/:id`. ✅
- **Validation:** eventName and startDate required (guard on save). ✅
- **Duplicate partner/participant guard:** Enforced with `collabDupErrors` and `participantDupErrors`. ✅
- **Error feedback:** ⚠️ Same as Partners — `catch (err) { console.error(err); }` only, no visible error shown to user.
- **Reset after success:** Modal closes, list refreshes. ✅
- **Status: FUNCTIONAL WITH MINOR GAP — no error toast on API failure**

### ChedActivities.jsx — add/edit form
- **Submit handler:** `POST /api/chedactivities` / `PUT /api/chedactivities/:id`. ✅
- **Validation:** activityName required. ✅
- **Error feedback:** ⚠️ Same silent `console.error` catch pattern.
- **Reset after success:** Modal closes, list refreshes. ✅
- **Status: FUNCTIONAL WITH MINOR GAP — no error toast on API failure**

### Memberships.jsx — add/edit form
- **Submit handler:** `POST /api/memberships` / `PUT /api/memberships/:id`. ✅
- **Validation:** organizationName required. ✅
- **Error feedback:** ⚠️ Same silent `console.error` catch pattern.
- **Reset after success:** Modal closes, list refreshes. ✅
- **Status: FUNCTIONAL WITH MINOR GAP — no error toast on API failure**

### Applicants.jsx — add/edit form
- **Submit handler:** `POST /api/applicants` / `PUT /api/applicants/:id`. ✅
- **Validation:** builds full name from firstName/lastName/middleName parts, passes to `studentName`. ✅
- **Error feedback:** ⚠️ Same silent catch pattern.
- **Reset after success:** Modal closes, list refreshes. ✅
- **Status: FUNCTIONAL WITH MINOR GAP — no error toast on API failure**

### DocuHub.jsx — upload/edit form
- **Submit handler:** `POST /api/documents` / `PUT /api/documents/:id` with multipart FormData. ✅
- **Validation:** documentName has `required` attribute on the HTML input. ✅
- **Error feedback:** ⚠️ Same silent catch pattern. No upload progress indicator.
- **Reset after success:** Modal closes, form resets, list refreshes. ✅
- **File download:** Uses Supabase public URL when available, falls back to `/uploads/filename`. ✅
- **Status: FUNCTIONAL WITH MINOR GAP — no error toast on API failure**

---

## 4. Working Correctly (confirmed good)

- **All 11 Sidebar nav items** map exactly to defined routes in App.jsx. No dead sidebar links.
- **Notification → Events flow:** clicking an event notification calls `goTo('/events')` ✅; clicking a specific event notification item from the notification panel navigates to `/events` (list view) ✅.
- **Notification → Applications → Event detail:** TopBar computes `dest = a.eventRef ? /events?open=${a.eventRef} : a.chedActivityRef ? /chedactivities?open=${a.chedActivityRef} : '/applicationforms'`. Events.jsx and ChedActivities.jsx both have `useEffect` hooks that watch `location.search` and auto-open the matching detail modal when `?open=<id>` is present. ✅ (Only the fallback `/applicationforms` path is broken.)
- **Notification → Partner History:** `goTo('/partnerhistory?partnerId=...')` and PartnerHistory reads `searchParams.get('partnerId')` and auto-opens the timeline. ✅
- **Notification → Memberships:** `goTo('/memberships')` is valid and functional. ✅
- **Public form link:** Both Events.jsx (`window.open('/apply', '_blank')`) and ChedActivities.jsx (`window.open('/apply', '_blank')`) and ApplicationForms.jsx (`<a href="/apply">`) open the correct unauthenticated form. ✅
- **Login/logout flow:** LoginPage navigates to `/dashboard` on success; Sidebar logout navigates to `/login`. ✅
- **Export CSV buttons** in Reports, ApplicationForms, Dashboard, DocuHub all use the `downloadCSV` util correctly and target routes that exist in the backend. ✅
- **No truly dead `href="#"` links** — the one instance in LoginPage.jsx (line 240 "Forgot Password?") has a proper `onClick` handler and `e.preventDefault()`. ✅
- **No permanently-disabled buttons** found in any form.
- **ApplicationForm model** correctly auto-composes the `name` field from firstName/middleName/lastName on POST, so notification display of `a.name` works for new submissions.

---

## 5. Recommended Fixes (prioritized)

### Priority 1 — Fix the dead `/applicationforms` route (30 min)

The cleanest fix: `ApplicationForms.jsx` already exists and is complete. Add it to the router.

**`frontend/src/App.jsx`** — add one import and one route:
```jsx
import ApplicationForms from './pages/ApplicationForms';
// inside the private Route children:
<Route path="applicationforms" element={<ApplicationForms />} />
```

This immediately fixes:
- TopBar line 326: the fallback navigation for applications without an event or ched ref
- TopBar line 341: the "View all applications →" button
- TopBar line 27: the page title will resolve correctly

Also consider adding `ApplicationForms` to the Sidebar nav if you want it permanently accessible.

---

### Priority 2 — Make Partners.jsx read the `?search=` URL param from Dashboard (1 hour)

**`frontend/src/pages/Partners.jsx`** — add `useSearchParams` and an effect:
```jsx
import { useSearchParams } from 'react-router-dom';
// inside the component:
const [searchParams] = useSearchParams();
useEffect(() => {
  const s = searchParams.get('search');
  if (s) setSearch(s);
}, []); // run once on mount
```
This makes the Dashboard search bar actually land the user on Partners with the search pre-filled.

The same pattern should be applied for the `?highlight=` param from Applicants.jsx (scroll to or expand the matching partner row).

---

### Priority 3 — Add user-visible error feedback to all admin forms (2–3 hours)

All six admin forms (Partners, Events, ChedActivities, Memberships, Applicants, DocuHub) silently swallow API errors. The pattern to add is consistent across all of them:

```jsx
const [saveError, setSaveError] = useState('');
// in handleSave catch block:
} catch (err) {
  setSaveError(err.response?.data?.message || 'Save failed. Please try again.');
}
// in modal JSX before the submit button:
{saveError && <div className="form-error-banner">{saveError}</div>}
```

This prevents users from being stuck in a "nothing happened" state when the server rejects a submission.

---

### Priority 4 — Minor: clean up TopBar `pageTitles` entry (5 min)

Once Priority 1 is done, the `'/applicationforms': 'Application Forms'` entry in TopBar.jsx line 27 becomes valid and will show the correct page title. No separate action needed.

If Priority 1 is NOT done, change line 27 to map to an existing route or remove the entry entirely to avoid confusion.
