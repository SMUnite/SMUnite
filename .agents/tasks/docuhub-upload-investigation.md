# DocuHub Upload Investigation Report

## Summary

The upload fails silently when a file is attached because of **two compounding issues**:

1. **The axios instance has a 10-second timeout** (`timeout: 10000` in `frontend/src/api/axios.js` line 9), which is far too short for a file upload to Supabase Storage. The backend receives the file, uploads it to Supabase (a network round-trip that can easily take 10–30+ seconds for even a modest file), and the frontend axios call times out before the response arrives — causing the promise to reject and the upload to appear failed.

2. **The `catch` block in `handleSave` swallows the error** (`frontend/src/pages/DocuHub.jsx` lines ~160–169). It calls `console.error(err)` but never sets `saveError` state, so the user sees no error message. The save button just re-enables and nothing happens. The `saveError` state exists and there is a `<div className="form-save-error">` in the JSX (line ~348), but `setSaveError` is never called on failure.

These two issues together produce the symptom: upload with no file succeeds quickly (no Supabase call), upload with a file times out and fails invisibly.

---

## Evidence

### Issue 1: Axios timeout too short for file uploads

**File:** `frontend/src/api/axios.js`, line 9

```js
const api = axios.create({ baseURL, timeout: 10000 }); // 10s timeout
```

The backend route for `POST /api/documents` does the following on a file upload:
- Receives the multipart body via multer (memory storage)
- Calls `uploadToSupabase()` which does a `supabase.storage.from('documents').upload(...)` — an outbound HTTP request to Supabase's servers

This Supabase upload is a synchronous `await` before the backend sends its `201` response. On a typical connection, uploading a PDF or DOCX of a few hundred KB to Supabase can take anywhere from 2 to 30+ seconds depending on file size and network. The 10-second axios timeout fires before the response arrives, causing axios to abort the request from the frontend side — but the backend may actually complete successfully after the connection is dropped.

**File:** `backend/routes/documents.js`, lines 95–125 (the `POST /` handler)

```js
router.post('/', protect, upload.single('file'), async (req, res) => {
  try {
    // ...
    if (req.file) {
      const uploaded = await uploadToSupabase(req.file);  // ← blocks until Supabase responds
      filePath = uploaded.path;
      fileUrl  = uploaded.url;
      fileSize = `${(req.file.size / (1024 * 1024)).toFixed(1)} MB`;
    }
    const doc = await Document.create({ ... });
    // ...
    res.status(201).json(doc);  // ← only sent after Supabase upload completes
  }
});
```

The `uploadToSupabase` helper itself:

```js
const uploadToSupabase = async (file) => {
  const filename = `${Date.now()}-${file.originalname.replace(...)}`;
  const { data, error } = await supabase.storage
    .from('documents')
    .upload(filename, file.buffer, { contentType: file.mimetype, upsert: false });
  if (error) throw new Error(`Supabase upload failed: ${error.message}`);
  const { data: urlData } = supabase.storage.from('documents').getPublicUrl(filename);
  return { path: filename, url: urlData.publicUrl };
};
```

The entire backend response is blocked until `supabase.storage.upload` completes (lines 24–33 of `documents.js`). The frontend's 10-second timeout does not give enough headroom.

### Issue 2: Error is swallowed silently

**File:** `frontend/src/pages/DocuHub.jsx`, `handleSave` function (~lines 148–171)

```js
const handleSave = async (e) => {
  e.preventDefault();
  setSaving(true);
  try {
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => {
      if ((k === 'partner' || k === 'applicant') && !v) return;
      fd.append(k, v);
    });
    if (file) fd.append('file', file);

    if (editTarget) {
      await api.put(`/documents/${editTarget._id}`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    } else {
      await api.post('/documents', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }
    setShowModal(false);
    setForm(EMPTY_FORM);
    setFile(null);
    setEditTarget(null);
    fetchDocs();
  } catch (err) {
    console.error(err);         // ← error logged to browser console only
    // setSaveError is NEVER called here
  } finally {
    setSaving(false);
  }
};
```

The `saveError` state is declared (`const [saveError, setSaveError] = useState('')`) and even rendered in the modal:

```jsx
{saveError && <div className="form-save-error">{saveError}</div>}
```

But `setSaveError` is never called when the catch block runs. The user sees no feedback — the modal stays open, the spinner stops, and nothing appears to have happened.

### Issue 3: No `Content-Type` override needed (not a bug, confirmed correct)

The frontend explicitly sets `'Content-Type': 'multipart/form-data'` on uploads. For axios with FormData, this header override is **counterproductive** — axios should be allowed to set the Content-Type with the multipart boundary automatically. When you manually set `'Content-Type': 'multipart/form-data'` without a boundary string, the backend's multer cannot parse the request correctly because the boundary is missing from the header value.

**Example of what axios sends when you override:**
```
Content-Type: multipart/form-data
```
**What multer needs:**
```
Content-Type: multipart/form-data; boundary=----WebKitFormBoundary...
```

This is a third contributing bug: even if the timeout were longer, multer may fail to parse the body if the boundary is stripped by the manual Content-Type header. The fix is to **delete the `headers` object from both axios calls** so axios sets the boundary automatically.

This is the same problem in both places:
- `api.put(...)` with `headers: { 'Content-Type': 'multipart/form-data' }` — line ~161
- `api.post(...)` with `headers: { 'Content-Type': 'multipart/form-data' }` — line ~165

---

## Conclusions

There are **three bugs**, all in DocuHub's frontend code:

| # | Bug | File | Approx. Lines | Severity |
|---|-----|------|---------------|----------|
| 1 | Axios timeout (10s) too short for Supabase file uploads | `frontend/src/api/axios.js` | 9 | High |
| 2 | `catch` block never calls `setSaveError`, error is invisible | `frontend/src/pages/DocuHub.jsx` | ~163–169 | High |
| 3 | Manual `Content-Type: multipart/form-data` strips the boundary, breaking multer parsing | `frontend/src/pages/DocuHub.jsx` | ~160–165 | High |

Bug 3 is likely the primary cause of the actual upload failure (multer cannot parse the body without a boundary). Bug 1 would cause intermittent failures on larger files. Bug 2 makes all failures invisible.

---

## Recommendations

### Fix 1 — Remove the manual `Content-Type` header on FormData calls

**File:** `frontend/src/pages/DocuHub.jsx`, `handleSave` function

Change both axios calls from:
```js
await api.put(`/documents/${editTarget._id}`, fd, {
  headers: { 'Content-Type': 'multipart/form-data' },
});
// and
await api.post('/documents', fd, {
  headers: { 'Content-Type': 'multipart/form-data' },
});
```
To:
```js
await api.put(`/documents/${editTarget._id}`, fd);
// and
await api.post('/documents', fd);
```
Let axios set the `Content-Type` with the correct multipart boundary automatically when it detects a FormData body.

### Fix 2 — Show the error in the modal

**File:** `frontend/src/pages/DocuHub.jsx`, `handleSave` catch block

Change:
```js
} catch (err) {
  console.error(err);
}
```
To:
```js
} catch (err) {
  console.error(err);
  setSaveError(err?.response?.data?.message || 'Upload failed. Please try again.');
}
```
This surfaces the error message in the already-wired `<div className="form-save-error">` element.

### Fix 3 — Increase the axios timeout for file operations

**File:** `frontend/src/api/axios.js`, line 9

Option A (simplest): Increase the global timeout to accommodate large uploads:
```js
const api = axios.create({ baseURL, timeout: 60000 }); // 60s
```

Option B (better): Keep the 10s default and override per-call in `handleSave`:
```js
await api.post('/documents', fd, { timeout: 60000 });
await api.put(`/documents/${editTarget._id}`, fd, { timeout: 60000 });
```
Option B is preferable because it does not slow down timeout detection on quick API calls.

---

## Summary of changes required

| File | Change |
|------|--------|
| `frontend/src/pages/DocuHub.jsx` | Remove `headers` from both axios FormData calls; add `setSaveError(...)` in the catch block |
| `frontend/src/api/axios.js` | Either increase global timeout or pass per-call timeout on file upload calls |
