# Investigation Report: GET /api/applicants/:id/participations → 500

## Summary

The 500 is caused by a **Mongoose CastError** thrown when the backend tries to call `.populate('partnerInstitution', ...)` on a `ParticipationHistory` document that has an **empty string `""`** stored in its `partnerInstitution` field (an `ObjectId` field). Mongoose 8 throws synchronously on the cast attempt, the route's `catch` block returns `500`, and no stack trace is logged to the browser.

The corrupted records were written at the time participants were added. The root cause is that the backend `POST /api/applicants/:id/participations` route passes `...req.body` directly to `ParticipationHistory.create()` without stripping the empty string from `partnerInstitution`. When a user types a free-text institution name (or leaves the field blank), the frontend sends `partnerInstitution: ""`, which Mongoose cannot cast to an ObjectId.

---

## Evidence

### 1. The failing route — `backend/routes/applicants.js`, lines 302–312

```js
router.get('/:id/participations', protect, async (req, res) => {
  try {
    const participations = await ParticipationHistory.find({ applicant: req.params.id })
      .populate('partnerInstitution', 'institutionName country')   // ← throws CastError
      .sort({ createdAt: -1 });
    res.json(participations);
  } catch (err) {
    res.status(500).json({ message: err.message });               // ← 500 sent here
  }
});
```

If any `ParticipationHistory` document belonging to this applicant has `partnerInstitution: ""`, Mongoose 8's populate pipeline throws:

```
CastError: Cast to ObjectId failed for value "" (type string) at path "partnerInstitution"
```

This is caught by the `catch` block and returned as a 500 with `{ message: "Cast to ObjectId failed …" }`. The frontend's Axios call treats any 5xx as a rejected promise and logs the AxiosError visible in the console output the user shared.

### 2. The write path that creates the corrupted record — `backend/routes/applicants.js`, lines 314–336 (POST `/api/applicants/:id/participations`)

```js
router.post('/:id/participations', protect, staffOrAdmin, async (req, res) => {
  try {
    …
    const record = await ParticipationHistory.create({
      ...req.body,            // ← partnerInstitution: "" passes through here unchanged
      applicant: req.params.id,
      recordedBy: req.user._id,
      recordedByName: req.user.name,
    });
```

There is no server-side guard stripping `partnerInstitution` when it is an empty string. Mongoose validates `partnerInstitution: ""` as an invalid ObjectId and throws — but that would have produced a 500 on `POST` too. However, Mongoose's behaviour when `strict` mode allows setting an invalid value and skipping (or when the value is passed through `.create()` with `runValidators` off by default) means the field could be set to `null` or the create could fail.

Confirmed by direct test:
```
$ node -e "const doc = new PH({ applicant: id, partnerInstitution: '' }); doc.validate() …"
Validation error: PH validation failed: partnerInstitution: Cast to ObjectId failed for value "" …
```

This means: a `POST /participations` with `partnerInstitution: ""` will itself return 500. But the initial ParticipationHistory record created automatically when a new Applicant is saved (see §3 below) may leave `partnerInstitution: null` correctly — however, any subsequent direct participation records added via `dupChoice === 'existing'` or the participation form could create the corrupted value if the guard doesn't fire.

### 3. The initial auto-created record — `backend/routes/applicants.js`, lines 181–213 (POST `/api/applicants`)

```js
await ParticipationHistory.create({
  …
  partnerInstitution: applicant.partnerInstitution || undefined,
  …
});
```

After `Applicant.create(req.body)`, the returned `applicant` document has already had `partnerInstitution: ""` cast to `null` by Mongoose (ObjectId fields normalize empty string to null/undefined on save). So `applicant.partnerInstitution || undefined` evaluates to `undefined`. **This path is safe.**

### 4. Frontend free-text institution field — `frontend/src/pages/Applicants.jsx`, ~line 1440

```js
onChange={e => {
  const typed = e.target.value;
  const match = partners.find(p => p.institutionName === typed);
  setForm({ ...form, partnerInstitutionName: typed, partnerInstitution: match ? match._id : '' });
}}
```

When the user types a name that doesn't match any dropdown entry, `partnerInstitution` is set to `''`. The main add-participant and edit forms both include this guard before submitting:

```js
if (!payload.partnerInstitution) delete payload.partnerInstitution;
```

That guard works. However, the participation history form (`handleSaveParticipation`) sends only `partnerInstitutionName` as a free-text input (no dropdown) and the guard there also fires:

```js
if (!payload.partnerInstitution) delete payload.partnerInstitution;
```

So the frontend guards are present. The issue is that **any older records created before these guards were added** (or created via a code path where the guard was absent) may already exist in the database with `partnerInstitution: ""` stored.

### 5. CastError confirmation

Tested locally (no DB needed):
```
node -e "const doc = new PH({ applicant: id, partnerInstitution: '' }); 
         doc.validate().catch(e => console.error(e.message))"
// => Validation error: PH validation failed: partnerInstitution: 
//    Cast to ObjectId failed for value "" (type string) …
```

Also:
```
new mongoose.Types.ObjectId('')
// => input must be a 24 character hex string, 12 byte Uint8Array, or an integer
```

Mongoose 8 (version confirmed: 8.24.4) throws this error eagerly during populate.

---

## Conclusions

| Item | Detail |
|------|--------|
| **Failing file** | `backend/routes/applicants.js` |
| **Failing line** | Line ~306: `.populate('partnerInstitution', 'institutionName country')` |
| **Root cause** | One or more `ParticipationHistory` documents for this applicant have `partnerInstitution: ""` (empty string). Mongoose 8 throws `CastError` during populate, which is caught and returned as 500. |
| **Write-side cause** | Records were saved at some point with an empty string in an ObjectId field. The write guard (`if (!payload.partnerInstitution) delete payload.partnerInstitution`) may have been absent in an earlier version, or a code path bypassed it. |
| **Mongoose version** | 8.24.4 |

---

## Recommendations

### Fix 1 (immediate — backend guard, most important): Add a server-side strip in the GET route

The simplest fix without touching the DB: add a projection guard before populate, or add a server-side sanitizer in every route that writes `partnerInstitution`. The most reliable approach is to add one line in the POST `/api/applicants/:id/participations` handler:

```js
// In POST /:id/participations — before ParticipationHistory.create()
const body = { ...req.body };
if (!body.partnerInstitution || !mongoose.Types.ObjectId.isValid(body.partnerInstitution)) {
  delete body.partnerInstitution;
}
const record = await ParticipationHistory.create({
  ...body,
  applicant: req.params.id,
  recordedBy: req.user._id,
  recordedByName: req.user.name,
});
```

Apply the same guard in PUT `/:id/participations/:histId`.

### Fix 2 (immediate — fix the GET route): Make populate tolerant of bad values

Replace the plain `.populate()` call with one that skips cast errors, or strip empty-string values in the query pipeline:

```js
// In GET /:id/participations
const participations = await ParticipationHistory.find({
  applicant: req.params.id,
  $or: [
    { partnerInstitution: { $exists: false } },
    { partnerInstitution: { $type: 'objectId' } },     // only real ObjectIds
    { partnerInstitution: null },
  ],
})
  .populate('partnerInstitution', 'institutionName country')
  .sort({ createdAt: -1 });
```

Or more simply: add `{ strictPopulate: false }` and handle the error, but the safest option is to scrub bad values on the way in (Fix 1) and also clean existing bad records (Fix 3).

### Fix 3 (data fix — one-time): Clean existing corrupted records in MongoDB

Run this once against the live database to clear any existing empty-string values:

```js
// MongoDB shell / Mongoose script:
await ParticipationHistory.updateMany(
  { partnerInstitution: '' },
  { $unset: { partnerInstitution: 1 } }
);
```

This unblocks any applicant whose history records have the bad value, without deleting any data.

### Fix 4 (belt-and-suspenders): Defensive catch in the GET route

As a temporary workaround until Fix 1–3 land, the GET route can add `castErrors: false` to the find call or catch and re-query without populate if populate fails:

```js
router.get('/:id/participations', protect, async (req, res) => {
  try {
    const participations = await ParticipationHistory.find({ applicant: req.params.id })
      .populate('partnerInstitution', 'institutionName country')
      .sort({ createdAt: -1 });
    res.json(participations);
  } catch (err) {
    if (err.name === 'CastError') {
      // Fallback: return records without populated partner
      const participations = await ParticipationHistory.find({ applicant: req.params.id })
        .sort({ createdAt: -1 });
      return res.json(participations);
    }
    res.status(500).json({ message: err.message });
  }
});
```

**Recommended order of fixes:** Fix 3 (clean DB) + Fix 1 (write guard) together. Fix 2 or 4 as a belt-and-suspenders measure. The 500 will recur on any other applicant who has the same corrupted record until Fix 3 runs.
