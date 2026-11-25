# Investigation Report: Notifications — Applications Tab Filter Bug

## Summary Answer

The "Applications" tab in the notification panel shows **all ApplicationForm documents with `status: 'Pending'`**, with no regard for whether the linked event has since been deleted or moved to `'Completed'`. The fix is a single query change in the backend `GET /api/reports/notifications` route: replace the two plain `ApplicationForm` queries with ones that perform a `$lookup` (or a two-step filter) to exclude any application whose `eventRef` points to a non-existent event or an event whose `status === 'Completed'` (or `'Cancelled'`).

---

## 1. Where the Notification Count and List Are Generated

### Frontend — `TopBar.jsx`

**File:** `frontend/src/components/TopBar.jsx`

The component polls `GET /api/reports/notifications` every 30 seconds (and on visibility change / `smunite:mutated` events):

```js
// TopBar.jsx  line ~93
const loadNotifs = () => api.get('/reports/notifications').then(r => setNotifs(r.data)).catch(() => {});
```

It reads two values from the response:

```js
// TopBar.jsx  lines ~105-106
const pendingAppsCount = notifs?.pendingApplications?.count ?? 0;
const pendingAppsItems = notifs?.pendingApplications?.items ?? [];
```

Both values are rendered verbatim — the frontend applies **no additional filtering**. Whatever the backend sends, it displays.

### Backend — `GET /api/reports/notifications`

**File:** `backend/routes/reports.js`, lines ~530–590 (the `router.get('/notifications', …)` handler)

The two relevant queries inside the `Promise.all`:

```js
// reports.js  lines ~558-565
ApplicationForm.countDocuments({ status: 'Pending' }),              // ← count
ApplicationForm.find({ status: 'Pending' })                         // ← items
  .sort({ createdAt: -1 })
  .limit(10)
  .select('_id name internalizationActivity dateOfApplication eventRef chedActivityRef')
  .lean(),
```

Both queries match only on `{ status: 'Pending' }`. There is **no join to Event or ChedActivity** to verify the referenced record still exists or is still active.

---

## 2. What Query Produces the Applications Tab Entries

```js
ApplicationForm.countDocuments({ status: 'Pending' })
ApplicationForm.find({ status: 'Pending' })
```

Matching criterion: `status === 'Pending'`. Nothing else.

---

## 3. Does It Currently Filter Out Deleted / Completed Events?

**No.** The queries have no awareness of:

- Whether `eventRef` resolves to a real Event document (the referenced Event may have been deleted).
- Whether the referenced Event's `status` is `'Completed'` or `'Cancelled'`.
- Whether `chedActivityRef` resolves to a real ChedActivity document.

This is exactly the scenario described in the user report: "Benedict Lapurga Sales" submitted an application (`status: 'Pending'`) that referenced an event which was subsequently moved to `Completed`. The application document was never updated and therefore still surfaces as a pending alert.

---

## 4. Fields That Link an Application to an Event

**Model:** `backend/models/ApplicationForm.js`

| Field | Type | Ref |
|---|---|---|
| `eventRef` | `ObjectId` | `'Event'` |
| `chedActivityRef` | `ObjectId` | `'ChedActivity'` |

Both are optional. An application may have one, the other, both, or neither. The Event model (`backend/models/Event.js`) defines:

```js
status: { type: String, enum: ['Upcoming', 'Ongoing', 'Completed', 'Cancelled'], default: 'Upcoming' }
```

---

## 5. Exact Location and Recommended Fix

### File to Change

**`backend/routes/reports.js`** — the `GET /api/reports/notifications` handler

### Lines to Change

The two `ApplicationForm` queries inside the `Promise.all` call (approximately lines 558–565):

```js
// CURRENT — no event status check
ApplicationForm.countDocuments({ status: 'Pending' }),
ApplicationForm.find({ status: 'Pending' })
  .sort({ createdAt: -1 })
  .limit(10)
  .select('_id name internalizationActivity dateOfApplication eventRef chedActivityRef')
  .lean(),
```

### Recommended Fix — Two-Step Filter (no aggregation pipeline change needed)

Fetch the applications, then populate `eventRef` with a minimal select, and filter out those whose linked event is gone or has `status 'Completed'`/`'Cancelled'`. This keeps the code simple and avoids a Mongoose aggregation rewrite:

```js
// STEP 1: fetch all pending forms with their refs populated
const allPending = await ApplicationForm.find({ status: 'Pending' })
  .populate('eventRef', 'status')           // only need 'status'
  .populate('chedActivityRef', 'status')    // ChedActivity has a status field too
  .sort({ createdAt: -1 })
  .select('_id name internalizationActivity dateOfApplication eventRef chedActivityRef')
  .lean();

// STEP 2: keep only applications whose linked record is still active
const INACTIVE_EVENT_STATUSES = new Set(['Completed', 'Cancelled']);

const activePending = allPending.filter(a => {
  // If the application has an eventRef but the event no longer exists (null after populate)
  // or the event is Completed/Cancelled — exclude it.
  if (a.eventRef !== null && a.eventRef !== undefined) {
    if (!a.eventRef._id) return false;                          // deleted — populate returns null
    if (INACTIVE_EVENT_STATUSES.has(a.eventRef.status)) return false;
  }
  // Same logic for chedActivityRef (optional — ChedActivity doesn't have Completed/Cancelled
  // but applying the same null-check is defensive)
  if (a.chedActivityRef !== null && a.chedActivityRef !== undefined) {
    if (!a.chedActivityRef._id) return false;                   // deleted
  }
  return true;
});

// Replace the two Promise.all slots with:
const pendingApplicationsCount = activePending.length;
const pendingApplicationItems  = activePending.slice(0, 10);
```

Then replace `pendingApplicationsCount` and `pendingApplicationItems` in the `res.json(...)` call and in `totalAlerts`.

> **Note on `lean()` and `populate`:** When `.lean()` is combined with `.populate()`, Mongoose still replaces the ref field with the populated subdocument (a plain object) or `null` if the referenced document was deleted. So `a.eventRef` will be `null` for deleted events and `{ _id: ..., status: '...' }` for existing ones.

### Why This Approach

- Avoids a MongoDB aggregation pipeline rewrite.
- Handles both the "event deleted" case (populate returns `null`) and the "event completed" case (`status` check).
- Covers `chedActivityRef` with the same pattern.
- The `.limit(10)` moves from the query to a `.slice(0, 10)` on the already-filtered array; this is acceptable since pending applications in practice will not number in the thousands.

### Alternative (If Volume Becomes a Concern)

Use a `$lookup` + `$match` aggregation directly in MongoDB to avoid fetching all pending applications into memory. For current expected data volumes, the two-step approach above is simpler and correct.

---

## 6. No Frontend Change Required

The `TopBar.jsx` Applications tab renders exactly what the backend returns. Once the backend filters correctly, stale entries will disappear from the count and the list automatically. No change is needed in `TopBar.jsx`.

---

## Conclusions

| Question | Answer |
|---|---|
| Where is the count/list generated? | `backend/routes/reports.js` — `GET /api/reports/notifications`, inside `Promise.all` |
| What query produces the tab entries? | `ApplicationForm.countDocuments({ status: 'Pending' })` and `ApplicationForm.find({ status: 'Pending' })` |
| Does it filter deleted/Completed events? | **No** — zero filtering on the linked event's existence or status |
| Fields linking an application to an event | `ApplicationForm.eventRef` (→ `Event`) and `ApplicationForm.chedActivityRef` (→ `ChedActivity`) |
| Fix location | `backend/routes/reports.js`, the two `ApplicationForm` queries in the `GET /api/reports/notifications` handler |
| Fix description | Populate `eventRef` and filter out applications where the event was deleted or has `status 'Completed'`/`'Cancelled'` before returning the count and items |
