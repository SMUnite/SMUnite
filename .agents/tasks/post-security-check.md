# SMUnite Post-Security Operational Check
**Date:** 2026-11-18  
**Scope:** Full code review of backend routes, middleware, server config, and frontend after recent security hardening  

---

## Summary (Read First)

**The app is functionally correct in the current HEAD commit.** All security changes — helmet, rate-limiting, CORS restriction, body limit, escapeRegex, adminOnly, SSRF fix, and the new JWT_SECRET — are present and syntactically correct. There are **no broken routes, no missing imports, and no syntax errors** in any route file. The accidentally committed `.env` has been removed from the git index; `backend/.gitignore` covers it going forward. However, **five issues require attention**:

| # | Severity | Issue |
|---|----------|-------|
| 1 | 🔴 CRITICAL | `.env` with real credentials in public git history (commit `b910220b`) — secrets must be rotated |
| 2 | 🟡 WARNING | `backend/.env` still exists on disk and is untracked but present — could be accidentally re-committed |
| 3 | 🟡 WARNING | `SUPABASE_ANON_KEY` was in the leaked `.env`; only `SUPABASE_SERVICE_KEY` is used by the backend — confirm Vercel env has the right key set as `SUPABASE_SERVICE_KEY` |
| 4 | 🟡 WARNING | The `repair-accepted` route sits after the `GET /` and `POST /` routes in registration order; Express matches `POST /repair-accepted` before the `PUT /:id` route, so this is fine — but see note below |
| 5 | 🟢 INFO | `backend/.env` on disk still contains the now-public JWT_SECRET, MongoDB URI, and Supabase keys |

---

## Detailed Findings

### 1. AUTH — `backend/routes/auth.js`

**PASS.** Code is clean.

- `generateToken` at line 7: `jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' })` — reads `JWT_SECRET` from environment correctly.
- `loginLimiter` is defined before the route with correct `express-rate-limit` v8 syntax: `windowMs`, `max`, `standardHeaders: true`, `legacyHeaders: false`, and a JSON `message` object. Applied as `router.post('/login', loginLimiter, ...)`. No syntax errors.
- `/register` is protected by `protect` + `adminOnly` — no public account creation.
- `/me` is protected by `protect`.
- `module.exports = router` is present.

**Git history note:** Commit `5f9f121f` (the revert) briefly removed `express-rate-limit` from auth.js. Commit `86f8305f` added it back. The current HEAD has it. The rate limiter is active.

---

### 2. CORS — `backend/server.js`

**PASS with note.**

The `origin` callback in `server.js` (lines 17–28) allows exactly:
```
http://localhost:3000
http://127.0.0.1:3000
http://localhost:5173
http://127.0.0.1:5173
https://smunite.vercel.app
```

The deployed frontend origin is `https://smunite.vercel.app`, which is on the allowlist. No wildcard; strict matching. `credentials: true` is set.

The `vercel.json` routing sends all `/api/*` calls to `backend/server.js`, and the frontend is served from `frontend/dist/**` at the same `smunite.vercel.app` domain. Because both frontend and API share the same domain on Vercel, most requests arrive as same-origin (no `Origin` header), so they bypass CORS entirely and are allowed by the `if (!origin) return callback(null, true)` branch. The explicit allowlist covers local dev.

No fetch call in the frontend explicitly sets a cross-origin domain — `frontend/src/api/axios.js` uses a relative `/api` base URL in production, which is same-origin.

**No CORS breakage.**

---

### 3. HELMET — `backend/server.js`

**PASS.**

`app.use(helmet({ contentSecurityPolicy: false }))` — CSP is intentionally disabled because static files are served by Vercel's CDN separately. All other helmet defaults apply (X-Frame-Options, X-Content-Type-Options, HSTS, etc.). These do not conflict with Vercel's static serving because Vercel's static routes in `vercel.json` serve files directly without going through `server.js` — helmet only runs on routes handled by the Node function.

The middleware order is correct: `helmet` → `cors` → `express.json` → routes.

**No conflict.**

---

### 4. BODY LIMIT — `backend/server.js`

**PASS.**

`express.json({ limit: '1mb' })` and `express.urlencoded({ extended: true, limit: '1mb' })` cover JSON and form-encoded bodies.

The only route accepting file uploads is `backend/routes/documents.js`, which uses `multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } })`. Multer handles multipart/form-data before `express.json` sees it — the 1 MB JSON limit does not apply to file uploads. All other routes only receive small JSON payloads (login credentials, form fields, partner data). No route is at risk of hitting the 1 MB cap.

**No breakage.**

---

### 5. SEARCH ROUTES — escapeRegex

**PASS in all 7 files.**

Each file defines `const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');` and applies it at the query construction site:

| File | Applied to field |
|------|-----------------|
| `activitylogs.js` | `action`, `description`, `relatedTo` (via `$or`) |
| `applicants.js` | `studentName` |
| `documents.js` | `documentName` |
| `events.js` | `eventName` |
| `chedactivities.js` | `activityName` |
| `memberships.js` | `organizationName` |
| `partners.js` | `institutionName` |

All 7 use `$options: 'i'` for case-insensitive search. The regex is correct — it escapes all special regex characters. No syntax errors found in any file.

---

### 6. PARTNERS SSRF FIX — `backend/routes/partners.js`

**PASS.**

`isAllowedMapUrl` uses `new URL(url).hostname` and checks against a hard-coded `ALLOWED_MAP_HOSTS` array:
```
maps.google.com, www.google.com, google.com,
maps.app.goo.gl, goo.gl,
www.openstreetmap.org, openstreetmap.org
```

`resolveRedirect` calls `isAllowedMapUrl` before making any HTTP request. If the URL is not on the allowlist, it returns the original URL immediately without fetching. This correctly blocks arbitrary SSRF.

`resolveCoords` calls `resolveRedirect` only for `goo.gl`, `maps.app`, or `/maps/place/` URLs — the common short/redirect cases. For plain `maps.google.com` URLs it parses directly without any HTTP call.

`parseGoogleMapsLink` covers 7 URL patterns including `@lat,lng`, `?q=`, `!3d!4d`, `ll=`, OpenStreetMap `#map=`, `mlat/mlon`, and bare `lat,lng` pairs. This is comprehensive for real-world Google Maps links.

**SSRF fix is correct and doesn't break map link resolution.**

---

### 7. MONGOOSE UPDATE — `backend/package.json`

**PASS with minor note.**

`"mongoose": "^8.0.3"` — Mongoose 8.x is the current major version. The breaking changes from Mongoose 7→8 are:

- `Model.findByIdAndUpdate()` / `findOneAndUpdate()` now return the updated document by default (`returnDocument: 'after'`). The codebase already passes `{ new: true }` on all such calls, which is compatible.
- Callback-style APIs were removed in Mongoose 7; the codebase uses async/await throughout — no impact.
- The `strictQuery` default changed; the codebase does not set it explicitly, so Mongoose 8's default (`true`) applies, which is the safer setting.

No query patterns in the codebase use deprecated Mongoose 7 APIs.

**No breaking change from the Mongoose update.**

---

### 8. JWT — `backend/middleware/auth.js`

**PASS.**

```js
const decoded = jwt.verify(token, process.env.JWT_SECRET);
req.user = await User.findById(decoded.id).select('-password');
```

Reads `JWT_SECRET` from `process.env` correctly. The token payload uses `{ id }` (set in `generateToken` in `auth.js`), and the middleware reads `decoded.id` — the field name matches.

The `User` model has `password: { type: String, required: true, select: false }` — `.select('-password')` is redundant but harmless. `req.user` will correctly exclude the password hash.

If `JWT_SECRET` in Vercel's environment differs from the one used to sign existing tokens (the old secret), every existing session will get a 401 on the next request. The login page then redirects to `/login` (via the axios response interceptor), so users are forced to log in fresh — this is correct behavior after a secret rotation. Users just need to log in once.

**JWT middleware is correct. Any "not authorized" errors after the secret change are expected and self-resolving on next login.**

---

### 9. GITIGNORE — `.env` safety

**MIXED — leaked to history, now covered.**

**Current state:**
- Root `.gitignore` lists `backend/.env` on a dedicated line (line 7). It also lists `.env` generically (line 6).
- `git ls-files backend/.env` returns empty — the file is not tracked in the current index. ✅
- `Test-Path backend/.env` returns `True` — the file exists on disk, untracked. ⚠️

**History problem:**
Commit `b910220b` ("revert: restore backend + rebuild dist") re-added `backend/.env` to the repository with real credentials. Commit `c8faeccf` removed it from tracking. But the commit `b910220b` is permanently in public git history and contains:

```
MONGO_URI=mongodb+srv://smunitecaps_db_user:z7WV9TZVfTllcumc@smunite.p9khslt.mongodb.net/...
JWT_SECRET=02603b17397b6af43e5737e0b203019334735ab9f293cb09bc33ed4f81aed1c3
SUPABASE_URL=https://dezrfyygmuwaqpircduk.supabase.co
SUPABASE_ANON_KEY=eyJhbGci...
SUPABASE_SERVICE_KEY=eyJhbGci...
```

These credentials are **publicly visible** in the git history of a pushed repository. They must be treated as compromised regardless of whether they appear in the working tree.

**Recommendation (do not implement, just note):**
1. Rotate the MongoDB Atlas password immediately.
2. Rotate the Supabase service role key.
3. The JWT_SECRET in Vercel environment was already changed (per the original user messages) — confirm the Vercel env value is different from `02603b17...` above.
4. Optionally, use `git filter-repo` or BFG Repo Cleaner to purge the secret from history and force-push, then invalidate all existing clones.

---

### 10. SERVER.JS — middleware order and duplicates

**PASS.**

Commit `aa2419fd` removed a duplicate `const express = require('express');` line that had been introduced. Current `server.js` has one `require('express')` at line 1. No duplicate requires anywhere.

Middleware order:
1. `helmet` (line 13) — security headers first ✅
2. `cors` (line 16) — before body parsing ✅
3. `express.json` (line 31) — body parsing ✅
4. `express.urlencoded` (line 32) ✅
5. Static middleware (lines 35, 38) ✅
6. Routes (lines 41–50) ✅
7. Health/stats endpoints ✅
8. Catch-all SPA fallback ✅

MongoDB connect + `seedAdmin()` is called after all middleware is registered — correct.

---

### FRONTEND — `axios.js` base URL

**PASS.**

```js
const baseURL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL + '/api'
  : (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:5000/api'
    : '/api';
```

On Vercel: `VITE_API_URL` is not set (no frontend env vars visible), `hostname` is `smunite.vercel.app`, so `baseURL` becomes `/api`. Vercel routes `/api/(.*)` to `backend/server.js`. All API calls are correct.

On local dev: hostname matches `localhost`, so `baseURL` is `http://localhost:5000/api`. Vite's proxy in `vite.config.js` also proxies `/api` to `localhost:5000`, so either path works locally.

---

### FRONTEND — `LoginPage.jsx` data preview (live stats)

**PASS.**

```js
const base = import.meta.env.VITE_API_URL || '';
fetch(`${base}/api/stats`)
```

This calls `GET /api/stats` (unauthenticated). That route in `server.js` (lines 60–75) queries `Partner.countDocuments()`, `Applicant.countDocuments()`, and `Document.countDocuments()`. No `protect` middleware — intentionally public. If `MONGO_URI` is set correctly in Vercel and the database is reachable, the stats will load. If this was showing `—` dashes, the cause was either the MongoDB URI being wrong/rotated, or the previous duplicate-`require` crash (commit `aa2419fd` fixed that).

---

### FRONTEND — `AuthContext.jsx` login flow

**PASS.**

`login()` calls `api.post('/auth/login', { email, password })`. On success, stores the returned `{ token, _id, name, email, role, title }` in localStorage or sessionStorage. The axios request interceptor attaches `Authorization: Bearer <token>` to every subsequent call. The 401 interceptor redirects to `/login` on expired/invalid tokens — this handles the JWT rotation correctly.

---

### `applicationforms.js` — route ordering

**PASS.**

The file registers routes in this order:
1. `GET /public-events` (no auth)
2. `POST /` (no auth — public submission)
3. `GET /` (protected)
4. `POST /repair-accepted` (protected + adminOnly)
5. `PUT /:id` (protected)
6. `DELETE /:id` (protected)

Express matches `/repair-accepted` before `/:id` because literal segments take precedence over params when registered first. This ordering is correct — `POST /repair-accepted` will not be accidentally swallowed by `PUT /:id`.

---

### `seed.js`

**PASS.**

Uses `db.collection('users').insertOne()` directly (bypassing the Mongoose pre-save hook) with a manually bcrypt-hashed password. This avoids double-hashing. The seed checks for the existing admin before inserting — idempotent. No issues.

---

## Conclusions

The backend security changes are all in place and correct in the current codebase. The JWT middleware, rate limiter, CORS allowlist, helmet config, body limit, escapeRegex on all 7 search routes, adminOnly on repair-accepted, and the SSRF fix are all syntactically and logically correct.

**The only active risk is the credential exposure in git history (commit `b910220b`).**

### Recommended Actions (in priority order)

1. **Rotate MongoDB Atlas password** for user `smunitecaps_db_user` immediately — it is in public git history.
2. **Rotate Supabase service role key** — also in public git history.
3. **Confirm Vercel JWT_SECRET** differs from `02603b17397b6af43e5737e0b203019334735ab9f293cb09bc33ed4f81aed1c3` (the leaked value). If it was updated per the original user workflow, this is already done.
4. **Delete `backend/.env` from the local disk** — it is not tracked but its presence risks re-commitment.
5. Consider running `git filter-repo` to rewrite history and remove the leaked `.env` from commit `b910220b`, then notify any collaborators to re-clone.
6. **No code changes are needed** — all routes are functionally correct.
