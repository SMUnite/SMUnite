# Implementation Plan — Public Application Form Feature

## Context

- **Build command**: `npm run build` (Vite) from `frontend/`
- **No test framework** — verify by successful `vite build` with zero errors
- **Axios base URL**: uses `import.meta.env.VITE_API_URL + '/api'` if set, else `http://localhost:5000/api` locally, else `/api` on production
- **Auth middleware**: `protect` from `backend/middleware/auth.js` — JWT via `Authorization: Bearer` header
- **ActivityLog categories** (enum): only existing values are valid — `'Application'` is NOT in the enum. Use `'Other'` for the log category, not `'Application'`. *(The existing enum is: Document Upload, Partner Added, Renewal Pending, Application Approved, Application Rejected, MOU Expired, MOU Signed, Partner Updated, User Action, Other)*
- **Event fields**: `eventName`, `startDate`, `venue`, `status`, `collaborators[].partnerName` — no `sponsors` or `internationalPartners` on Event model
- **ChedActivity fields**: `activityName`, `dateSubmitted`/`deadline`, `status`, `relatedPartners[].partnerName` — no `activityDate`, `location`, `sponsors`, `internationalPartners` on ChedActivity model
- **Decision on missing fields**: The spec references `sponsors`, `internationalPartners`, `dateOfActivity`, `placeOfActivity` for auto-fill. Since these don't exist on Event/ChedActivity models, the public-events endpoint will return what fields exist. The frontend auto-fill will map: Event → `eventName` as activity name, `startDate` as dateOfActivity, `venue` as placeOfActivity, collaborator partner names joined as `internationalPartners`, `sponsors` left blank (not on model). ChedActivity → `activityName`, `deadline` or `dateSubmitted` as dateOfActivity, `implementingUnit` as placeOfActivity, `relatedPartners[].partnerName` joined as `internationalPartners`.
- **Sidebar icon**: `AssignmentOutlinedIcon` is already imported in Sidebar.jsx — reuse it for the Applications nav item.

---

- [ ] 1. Create `backend/models/ApplicationForm.js`

  Define the Mongoose schema exactly as specified: all fields listed in the task, status enum `['Pending', 'Accepted', 'Rejected']` defaulting to `'Pending'`, `timestamps: true`. `eventRef` refs `'Event'`, `chedActivityRef` refs `'ChedActivity'`.

  Files: `backend/models/ApplicationForm.js`

  Verify: `node -e "require('./models/ApplicationForm')"` from `backend/` exits with no error.

---

- [ ] 2. Create `backend/routes/applicationforms.js`

  Implement all four routes:

  - **GET `/api/applicationforms/public-events`** — no `protect` middleware. Query `Event.find({ status: { $in: ['Upcoming', 'Ongoing'] } })` selecting `_id, eventName, startDate, endDate, venue, status, collaborators`; query `ChedActivity.find({ status: { $in: ['Pending', 'Submitted'] } })` selecting `_id, activityName, activityType, deadline, dateSubmitted, implementingUnit, status, relatedPartners`. Return `{ events, chedActivities }`.

  - **POST `/api/applicationforms`** — no `protect`. Create `ApplicationForm` doc from `req.body` (status forced to `'Pending'`). Then create `ActivityLog` with: `action: 'New Application Submitted'`, `category: 'Other'`, `description: 'New application from ' + name + ' for ' + internalizationActivity`, `performedByName: req.body.name`. Return 201 with the saved doc.

  - **GET `/api/applicationforms`** — `protect`. Return all sorted by `createdAt: -1`.

  - **PUT `/api/applicationforms/:id`** — `protect`. Find by id, set `status` from `req.body.status`, save, return updated doc.

  Files: `backend/routes/applicationforms.js`

  Verify: `node -e "require('./routes/applicationforms')"` from `backend/` exits with no error.

---

- [ ] 3. Register the new route in `backend/server.js`

  After the `app.use('/api/chedactivities', ...)` line and before the health check `app.get('/api/health', ...)`, add:
  ```js
  app.use('/api/applicationforms', require('./routes/applicationforms'));
  ```

  Files: `backend/server.js`

  Verify: `node -e "require('./server')"` from `backend/` exits with no error (MongoDB won't connect, but route registration happens before the connect call — if it throws it means a require error).

  > Note: If `node -e "require('./server')"` hangs waiting for MongoDB, just run `node --input-type=module -e ""` or simply rely on the frontend build step at the end as the primary verification checkpoint. Alternatively verify by checking that `node -e "const e=require('express');const a=e();a.use('/api/applicationforms', require('./routes/applicationforms'));console.log('ok')"` succeeds from `backend/`.

---

- [ ] 4. Update `GET /api/reports/notifications` in `backend/routes/reports.js`

  At the top of the file (with the other `require` statements), add:
  ```js
  const ApplicationForm = require('../models/ApplicationForm');
  ```

  In the `router.get('/notifications', ...)` handler, add to the `Promise.all` array (or run separately after):
  - `ApplicationForm.countDocuments({ status: 'Pending' })` → `pendingApplicationsCount`
  - `ApplicationForm.find({ status: 'Pending' }).sort({ createdAt: -1 }).limit(10).select('_id name internalizationActivity dateOfApplication')` → `pendingApplicationItems`

  Update the `res.json(...)` call:
  - Add `pendingApplications: { count: pendingApplicationsCount, items: pendingApplicationItems }` to the response object
  - Change `totalAlerts:` to include `pendingApplicationsCount` in the sum: `totalAlerts: expiredPartners.length + expiringPartners.length + expiringMemberships.length + eventAlerts.length + pendingApplicationsCount`

  Files: `backend/routes/reports.js`

  Verify: `node -e "require('./routes/reports')"` from `backend/` exits with no error.

---

- [ ] 5. Create `frontend/src/pages/ApplicationFormPage.jsx` and `ApplicationFormPage.css`

  **`ApplicationFormPage.jsx`**:
  - No Layout/Sidebar/TopBar — completely standalone page
  - On mount, call `fetch(baseURL + '/applicationforms/public-events')` where `baseURL` mirrors the `axios.js` logic: `import.meta.env.VITE_API_URL ? import.meta.env.VITE_API_URL + '/api' : (hostname is localhost ? 'http://localhost:5000/api' : '/api')`. Store events and chedActivities in state.
  - Combine into one dropdown list: events prefixed `[Event]`, chedActivities prefixed `[CHED]`.
  - Selecting an item auto-fills form fields using the field mapping from the Context section above.
  - Form sections (5 sections) in the exact order specified in the task.
  - On submit: POST to the same base URL at `/applicationforms` using `fetch` with `Content-Type: application/json`. On success show confirmation screen with the exact message specified and a reset button.
  - Primary color `#1d4ed8` throughout.
  - Minimal header: `LanguageIcon` from `@mui/icons-material/Language` + title text (import MUI icon directly — the page imports it standalone just like `LoginPage.jsx` does).

  **`ApplicationFormPage.css`**:
  - Clean white professional form, primary `#1d4ed8`, no sidebar
  - Section cards with subtle box-shadow and border-radius
  - Responsive single-column on mobile, max-width ~860px centered
  - Submit button styled with `#1d4ed8` background

  Files:
  - `frontend/src/pages/ApplicationFormPage.jsx`
  - `frontend/src/pages/ApplicationFormPage.css`

  Verify: included in the final `npm run build` step (item 12).

---

- [ ] 6. Add the public `/apply` route in `frontend/src/App.jsx`

  At the top of the imports, add:
  ```jsx
  import ApplicationFormPage from './pages/ApplicationFormPage';
  ```

  Inside `<Routes>`, **before** the `<Route path="*" .../>` catch-all and **outside** the PrivateRoute wrapper, add:
  ```jsx
  <Route path="/apply" element={<ApplicationFormPage />} />
  ```

  Files: `frontend/src/App.jsx`

  Verify: included in the final `npm run build` step.

---

- [ ] 7. Create `frontend/src/pages/ApplicationForms.jsx` and `ApplicationForms.css`

  **`ApplicationForms.jsx`**:
  - Protected admin page — rendered inside the existing `<Layout>` (no wrapper needed here; it's placed inside the PrivateRoute Layout children in App.jsx)
  - On mount: `api.get('/applicationforms')` using the existing `api` axios instance from `../api/axios`
  - Table with columns: Name, Activity (internalizationActivity), Date Applied (format with `toLocaleDateString('en-PH')`), Status, Actions
  - Status badges: Pending (`color: #f59e0b, background: #fef3c7`), Accepted (`color: #16a34a, background: #dcfce7`), Rejected (`color: #ef4444, background: #fee2e2`)
  - Accept button: calls `api.put('/applicationforms/' + id, { status: 'Accepted' })`, then refreshes list. Only show when status is `'Pending'` or `'Rejected'`.
  - Reject button: calls `api.put('/applicationforms/' + id, { status: 'Rejected' })`, then refreshes list. Only show when status is `'Pending'` or `'Accepted'`.
  - Page title heading: "Application Forms"

  **`ApplicationForms.css`**:
  - Consistent with existing page styles in the project (white card, subtle shadow, clean table)
  - Status badge as inline pill span

  Files:
  - `frontend/src/pages/ApplicationForms.jsx`
  - `frontend/src/pages/ApplicationForms.css`

  Verify: included in the final `npm run build` step.

---

- [ ] 8. Update `frontend/src/components/Sidebar.jsx` — add Applications nav item

  `AssignmentOutlinedIcon` is already imported. In the `navItems` array, insert after the `activitylogs` entry and before the `reports` entry:
  ```js
  { path: '/applicationforms', label: 'Applications', Icon: AssignmentOutlinedIcon },
  ```
  No new imports needed.

  Files: `frontend/src/components/Sidebar.jsx`

  Verify: included in the final `npm run build` step.

---

- [ ] 9. Update `frontend/src/components/TopBar.jsx` — add Applications notification tab

  **Imports to add**:
  ```js
  import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
  ```

  **In `pageTitles`**, add:
  ```js
  '/applicationforms': 'Application Forms',
  ```

  **New state derivations** (after the existing `eventCount` lines):
  ```js
  const pendingAppsCount = notifs?.pendingApplications?.count ?? 0;
  const pendingAppsItems = notifs?.pendingApplications?.items ?? [];
  ```

  **Update `totalAlerts` display**: the backend already returns the updated `totalAlerts`, so no frontend change needed — it auto-includes pendingApplications.

  **In the tab bar**, add a new `<button>` after the memberships tab:
  ```jsx
  <button
    className={`notif-tab${tab === 'applications' ? ' active' : ''}`}
    onClick={() => setTab('applications')}
  >
    <AssignmentTurnedInOutlinedIcon sx={{ fontSize: 13 }} />
    Applications
    {pendingAppsCount > 0 && <span className="notif-tab-badge blue">{pendingAppsCount}</span>}
  </button>
  ```

  **In the content section**, add a new tab panel after the memberships block:
  ```jsx
  {tab === 'applications' && (
    pendingAppsCount === 0 ? (
      <p className="notif-empty">No pending applications.</p>
    ) : (
      <>
        {pendingAppsItems.map(a => (
          <div key={a._id} className="notif-item" onClick={() => goTo('/applicationforms')}>
            <div className="notif-item-icon blue">
              <AssignmentTurnedInOutlinedIcon sx={{ fontSize: 14 }} />
            </div>
            <div className="notif-item-body">
              <div className="notif-item-name">{a.name}</div>
              <div className="notif-item-meta">{a.internalizationActivity} · Click to review</div>
            </div>
          </div>
        ))}
        <button className="notif-action-btn" onClick={() => goTo('/applicationforms')}>
          View all applications →
        </button>
      </>
    )
  )}
  ```

  Files: `frontend/src/components/TopBar.jsx`

  Verify: included in the final `npm run build` step.

---

- [ ] 10. Update `frontend/src/pages/LoginPage.jsx` — add Apply Now link

  In the left panel, inside `<div className="login-left-footer">` (the footer at the bottom of the left panel), add a styled anchor **before** the existing footer spans, or alternatively add a new small styled block just above the footer. Place it in the `login-stats` section or just before `login-left-footer` as a clearly visible CTA:

  Add this just before `<div className="login-left-footer">`:
  ```jsx
  <div className="login-apply-cta">
    <a href="/apply" className="login-apply-link">Submit an Application →</a>
  </div>
  ```

  Add to `LoginPage.css`:
  ```css
  .login-apply-cta {
    text-align: center;
    margin-top: 12px;
  }
  .login-apply-link {
    color: rgba(255,255,255,0.75);
    font-size: 13px;
    text-decoration: none;
    border: 1px solid rgba(255,255,255,0.3);
    padding: 6px 16px;
    border-radius: 20px;
    transition: all 0.2s;
  }
  .login-apply-link:hover {
    color: #fff;
    border-color: rgba(255,255,255,0.7);
    background: rgba(255,255,255,0.08);
  }
  ```

  Files:
  - `frontend/src/pages/LoginPage.jsx`
  - `frontend/src/pages/LoginPage.css`

  Verify: included in the final `npm run build` step.

---

- [ ] 11. Add the protected `/applicationforms` route in `frontend/src/App.jsx`

  Add import at the top:
  ```jsx
  import ApplicationForms from './pages/ApplicationForms';
  ```

  Inside the PrivateRoute Layout children (alongside other routes like `<Route path="activitylogs" ...>`), add:
  ```jsx
  <Route path="applicationforms" element={<ApplicationForms />} />
  ```

  Files: `frontend/src/App.jsx`

  Verify: included in the final `npm run build` step.

---

- [ ] 12. Build frontend and commit all changes

  **Build**:
  ```powershell
  cd c:\Users\Liatris\Documents\SMUnite\frontend; npm run build
  ```
  Expect: `✓ built in X.XXs` with zero errors. If warnings appear about unused variables they are acceptable; errors are not.

  **Stage and commit** (from repo root `c:\Users\Liatris\Documents\SMUnite`):
  ```powershell
  git add backend/models/ApplicationForm.js
  git add backend/routes/applicationforms.js
  git add backend/server.js
  git add backend/routes/reports.js
  git add frontend/src/pages/ApplicationFormPage.jsx
  git add frontend/src/pages/ApplicationFormPage.css
  git add frontend/src/pages/ApplicationForms.jsx
  git add frontend/src/pages/ApplicationForms.css
  git add frontend/src/App.jsx
  git add frontend/src/components/Sidebar.jsx
  git add frontend/src/components/TopBar.jsx
  git add frontend/src/pages/LoginPage.jsx
  git add frontend/src/pages/LoginPage.css
  git add frontend/dist
  ```
  Do **NOT** stage `backend/.env` or `frontend/.env`.

  ```powershell
  git commit -m "feat: add public application form and admin review page"
  ```

  Verify: `git log --oneline -1` shows the new commit with the correct message.

---

## Implementation Notes

1. **ActivityLog category**: Use `'Other'` (not `'Application'`) — the ActivityLog enum does not include `'Application'`. The action string `'New Application Submitted'` is expressive enough.

2. **Event/ChedActivity field mapping for auto-fill** — these models do not have `sponsors` or `internationalPartners` fields. Map as follows:
   - Event: `eventName` → activity label, `startDate` → dateOfActivity (format as date string), `venue` → placeOfActivity, `collaborators.map(c=>c.partnerName).join(', ')` → internationalPartners, sponsors → empty string
   - ChedActivity: `activityName` → activity label, `deadline || dateSubmitted` → dateOfActivity, `implementingUnit` → placeOfActivity, `relatedPartners.map(p=>p.partnerName).join(', ')` → internationalPartners, sponsors → empty string

3. **Public API calls in ApplicationFormPage.jsx**: Use plain `fetch()` (not the axios instance) since the axios instance attaches JWT tokens and is intended for authenticated requests. Compute the base URL inline following the same pattern as `axios.js`.

4. **Route order in App.jsx**: The `/apply` public route must appear before the `path="*"` catch-all. The existing catch-all redirects to `/dashboard` which would redirect unauthenticated users to `/login` — so positioning matters.

5. **`AssignmentOutlinedIcon` reuse in Sidebar**: This icon is already imported and used for "Activity Logs". Reusing it for "Applications" is intentional per the task spec and avoids adding a new import.
