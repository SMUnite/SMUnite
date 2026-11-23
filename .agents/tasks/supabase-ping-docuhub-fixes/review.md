# Review: Supabase Ping + DocuHub Upload Fixes

## Evidence summary

### 1. Ping is fire-and-forget (`AuthContext.jsx` line 36)
```js
api.get('/ping-supabase').catch(() => {});
```
No `await`. The `.catch(() => {})` swallows all rejections. The call is placed *after* `setUser(data)` and `return data`, meaning the caller receives the resolved login data before the ping even starts dispatching. ✅

### 2. Backend endpoint cannot return 5xx (`server.js` lines 63–74)
The `try/catch` around the Supabase call swallows every error; `res.json({ status: 'ok' })` is outside the try block and executes unconditionally, so the endpoint always returns 200. ✅

### 3. `Content-Type: multipart/form-data` header removed
Grep across all `.jsx` files found zero matches for `Content-Type.*multipart`. The two `api.put` / `api.post` calls in `handleSave` have no `headers` option at all, allowing axios to set the boundary automatically. ✅

### 4. `timeout: 60000` on both upload calls (`DocuHub.jsx` lines ~153–155)
```js
await api.put(`/documents/${editTarget._id}`, fd, { timeout: 60000 });
// else
await api.post('/documents', fd, { timeout: 60000 });
```
Both branches carry `{ timeout: 60000 }`. ✅

### 5. `setSaveError` in catch block (`DocuHub.jsx` catch)
```js
setSaveError(err?.response?.data?.message || 'Upload failed. Please try again.');
```
Uses optional chaining; falls back to a user-friendly string if the server provides no message. ✅

### 6. Login routing and user-facing flow unchanged
`login()` still returns `data`, still writes to `localStorage`/`sessionStorage`, still calls `setUser(data)`. Nothing before those lines was touched; no redirect logic was altered. ✅

### 7. No unrelated functionality broken
- `setSaveError` state was already declared in the component; no new state slot was added.
- `openAdd` and `openEdit` both call `setSaveError('')` to clear stale errors on modal open — that pre-existing guard still works correctly with the new catch-block call.
- The `/api/ping-supabase` route is inserted before the existing `/api/stats` route, well within the router setup section; no route ordering conflict.

## Findings

None.
