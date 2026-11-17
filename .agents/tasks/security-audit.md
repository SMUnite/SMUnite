# SMUnite Security Audit Report
**Date:** 2025-07-19  
**Scope:** White-box penetration test — backend (Node/Express + MongoDB Atlas), frontend (React/Vite), Vercel deployment  
**Authorized by:** Application owner  

---

## Executive Summary

The application has two **CRITICAL** findings that require immediate attention before this system handles real institutional data at scale:

1. **The JWT secret is a trivial, guessable string** (`smunite_jwt_secret_key`) — any attacker who obtains or guesses it can forge authentication tokens for any user, including admins.
2. **The MongoDB Atlas connection string with credentials is committed to the local `.env` file and displayed in plaintext** — this audit was able to read the full URI with username and password from disk.

Beyond those two, the most significant operational risks are: no login rate limiting (brute-force possible), a broad CORS policy that allows any `*.vercel.app` subdomain, unescaped user-controlled `$regex` queries across all search fields, a known-vulnerable Mongoose version with an unpatched prototype pollution CVE, and an SSRF-capable HTTP proxy function that accepts arbitrary URLs from authenticated users.

---

## Findings

---

### CRITICAL-1 — Weak JWT Secret
**File:** `backend/.env` (line 2), consumed in `backend/routes/auth.js` (line 7)  
**Pattern:**
```
JWT_SECRET=smunite_jwt_secret_key
```
`generateToken` in `auth.js` signs tokens with `process.env.JWT_SECRET`. This secret is a short, human-readable English phrase. An attacker who can try offline HMAC-SHA256 guesses (using a tool like `jwt_tool` or `hashcat`) against any captured JWT can recover the secret in seconds and then mint arbitrary tokens for any user ID, including admins — giving full application access with no credentials.

**Fix:** Replace with a randomly generated 256-bit secret:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Set the output as `JWT_SECRET` in the Vercel environment dashboard and in your local `.env`. Rotate immediately — all existing sessions will be invalidated, which is the correct response when a secret is compromised.

---

### CRITICAL-2 — MongoDB Atlas Credentials Stored in Plaintext `.env` on Disk
**File:** `backend/.env` (line 1)  
**Pattern:**
```
MONGO_URI=mongodb+srv://smunitecaps_db_user:z7WV9TZVfTllcumc@smunite.p9khslt.mongodb.net/...
```
The `.env` file is correctly listed in `.gitignore` and is **not committed to git** (confirmed). However, the full URI including password sits unencrypted on the developer's local machine and in the Vercel environment. If a developer's machine is compromised, or the file is accidentally shared, the attacker gains direct database access.

Additionally, the Supabase service role key is stored in the same file. The service role key bypasses all Supabase Row-Level Security policies and grants full database admin access to the storage bucket.

**Fix:**  
- Treat this credential as potentially exposed. Rotate the MongoDB Atlas user password and the Supabase service role key immediately.  
- Use Vercel's encrypted environment variable dashboard as the authoritative secret store; never keep production secrets in any file on disk outside a secrets manager.  
- The local `.env` should use a separate MongoDB user with minimal permissions (read/write to the specific database only, no admin role).

---

### HIGH-1 — No Login Rate Limiting / Brute-Force Protection
**File:** `backend/routes/auth.js` (line 28, `POST /api/auth/login`)  
**File:** `backend/package.json` — `express-rate-limit` is not listed as a dependency  

The login endpoint has no throttling. An attacker can try unlimited email/password combinations against any account. Given the weak JWT secret (CRITICAL-1), if the JWT is not rotated, this finding compounds: once one valid credential is found, all data is accessible.

**Fix:** Install `express-rate-limit` and apply a strict limiter to the login route only:
```js
const rateLimit = require('express-rate-limit');
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 10,
  message: { message: 'Too many login attempts. Try again later.' },
});
router.post('/login', loginLimiter, async (req, res) => { ... });
```

---

### HIGH-2 — Vulnerable Mongoose Version (Prototype Pollution + sanitizeFilter bypass)
**File:** `backend/package.json` (mongoose `^8.0.3`), installed version: `8.24.4`  
**CVEs:**  
- `GHSA-gg4r-jv3p-qx3c` — Connection-level `sanitizeFilter` not applied to query operations  
- `GHSA-6972-9mcm-vhwj` — Prototype pollution via `Schema.prototype.virtual()`  
- `GHSA-8332-j7wj-wjw4` — Prototype pollution via inherited property hydration  

The installed Mongoose (8.24.4) falls in the vulnerable range 8.0.0–8.24.6. The sanitizeFilter bypass is particularly relevant here because several routes pass user-supplied strings directly into Mongoose queries as plain string values (not operator objects), which Mongoose's `sanitizeFilter` is meant to protect — but that protection is not applied at the connection level and is bypassed in the installed version regardless.

**Fix:**
```bash
npm install mongoose@latest
```
(8.25.0+ resolves all four CVEs per the npm advisory).

---

### HIGH-3 — SSRF via Google Maps Link Resolution
**File:** `backend/routes/partners.js` (lines 42–70, `resolveRedirect` / `resolveCoords`)  

When a partner is created or updated, the backend follows HTTP redirects from the user-supplied `googleMapsLink` field:
```js
const resolveRedirect = (url) => new Promise((resolve) => {
  const lib = url.startsWith('https') ? https : http;
  lib.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
    if (res.headers.location) resolve(res.headers.location);
    ...
  });
});
```
There is no allowlist or URL validation before the HTTP request is made. Any authenticated user (staff or viewer role, since only `protect` is required, not `adminOnly`) can supply an internal URL such as `http://169.254.169.254/latest/meta-data/` (AWS metadata service) or `http://localhost:27017/` and cause the Vercel serverless function to make a server-side request to it. While Vercel's sandbox limits some internal access, this is a classic SSRF pattern that should be eliminated.

**Fix:** Validate that the URL is a known Google Maps or OpenStreetMap domain before fetching:
```js
const ALLOWED_MAP_HOSTS = ['maps.google.com','www.google.com','maps.app.goo.gl','goo.gl','www.openstreetmap.org'];
const url = new URL(data.googleMapsLink);
if (!ALLOWED_MAP_HOSTS.includes(url.hostname)) {
  return res.status(400).json({ message: 'Invalid Google Maps link' });
}
```

---

### HIGH-4 — Default Admin Credentials Logged to Console on First Boot
**File:** `backend/seed.js` (line 28)  
```js
console.log('Admin account created: admin@smu.edu / Admin@1234');
```
On first connection to a fresh database, the seeder creates the admin account and prints the plaintext password to `stdout`. On Vercel, this appears in the function logs, which any team member with Vercel dashboard access can read. The password should be treated as known.

**Additional concern:** The default password `Admin@1234` is a predictable pattern. If the production database was ever reset, or the admin user deleted, the seeder would re-create the account with this password.

**Fix:**  
1. Remove the `console.log` line that prints the password.  
2. Change the production admin password to a strong, unique value via the app's user management UI immediately.  
3. Require the seed password to come from an environment variable (`process.env.ADMIN_SEED_PASSWORD`) rather than being hardcoded.

---

### MEDIUM-1 — Overly Broad CORS Policy (Any `*.vercel.app` Subdomain)
**File:** `backend/server.js` (lines 17–32)  
```js
if (/\.vercel\.app$/.test(origin)) return callback(null, true);
```
Any Vercel deployment from any account (not just yours) with a `*.vercel.app` subdomain is allowed to make credentialed cross-origin requests to the API. An attacker who hosts a malicious page at `attacker-site.vercel.app` could call `POST /api/auth/login` or any other endpoint from a victim's browser — the response will include the `Access-Control-Allow-Credentials: true` header.

The `*.ngrok*.app|dev|io` patterns carry the same risk for tunneling tools.

**Fix:** Narrow the allowed list to the specific production deployment URL and your own preview URLs only:
```js
const allowed = [
  'https://smunite.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
];
// Remove the wildcard *.vercel.app and *.ngrok patterns entirely.
```
If you need ngrok for local development, add it manually per session and never commit it.

---

### MEDIUM-2 — Unescaped User-Controlled `$regex` in MongoDB Queries (ReDoS Risk)
**Files / Lines:**  
- `backend/routes/activitylogs.js` L14–16 (`action`, `description`, `relatedTo`)  
- `backend/routes/applicants.js` L19 (`studentName`)  
- `backend/routes/documents.js` L51 (`documentName`)  
- `backend/routes/events.js` L30 (`eventName`)  
- `backend/routes/chedactivities.js` L20 (`activityName`)  
- `backend/routes/memberships.js` L14 (`organizationName`)  
- `backend/routes/partners.js` L98 (`institutionName`)  

All search fields pass the raw query string value directly into a MongoDB `$regex` operator without escaping special regex characters. A specially crafted search string (e.g., `(a+)+$`) can cause catastrophic backtracking in the MongoDB regex engine, consuming CPU and causing the query to run for a very long time (ReDoS). Since all these endpoints require `protect`, exploitation requires a valid login — but staff and viewer roles have access to all of them.

Additionally, in `applicationforms.js` line 97, a user-supplied display name is interpolated into a `new RegExp(...)` constructor:
```js
studentName: { $regex: new RegExp(`^${displayName.trim()}$`, 'i') },
```
If `displayName` contains characters like `(`, `)`, `.`, `*`, this creates an invalid or unintended regex.

**Fix:** Escape user input before using it in a regex. Add a helper:
```js
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Usage:
filter.institutionName = { $regex: escapeRegex(search), $options: 'i' };
```
For the `applicationforms.js` lookup, use an exact string match instead of regex:
```js
const applicantDoc = await Applicant.findOne({ studentName: displayName });
```
(The comment on line 171 already says this — the regex on line 97 is inconsistent with that intent.)

---

### MEDIUM-3 — No HTTP Security Headers (Missing Helmet)
**File:** `backend/server.js`  
No `helmet` middleware is used. The API and the served frontend do not set:
- `X-Frame-Options` (clickjacking protection)
- `X-Content-Type-Options: nosniff`
- `Content-Security-Policy`
- `Strict-Transport-Security` (HSTS)
- `Referrer-Policy`

**Fix:**
```bash
npm install helmet
```
```js
const helmet = require('helmet');
app.use(helmet()); // Add before all routes in server.js
```

---

### MEDIUM-4 — `POST /api/applicationforms/repair-accepted` Available to All Authenticated Users
**File:** `backend/routes/applicationforms.js` (line 87)  
```js
router.post('/repair-accepted', protect, async (req, res) => {
```
This endpoint iterates over all accepted application forms and creates Applicant records. It is protected by `protect` but not `adminOnly`. A staff or viewer role user can trigger it, potentially creating duplicate applicant records or modifying event participant lists.

**Fix:** Add `adminOnly` middleware:
```js
router.post('/repair-accepted', protect, adminOnly, async (req, res) => {
```

---

### MEDIUM-5 — Express Body Size Limit Not Set
**File:** `backend/server.js` (line 36)  
```js
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
```
No body size limit is specified for JSON or URL-encoded bodies. Express defaults to no limit for `express.json()` (or the body-parser default of 100kb depending on the version). A malicious authenticated user could POST a very large JSON body to any write endpoint, increasing memory pressure on the serverless function.

**Fix:**
```js
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
```

---

### MEDIUM-6 — Vulnerable Dependencies (Backend)
**File:** `backend/package.json` — `npm audit` output  

| Package | Severity | CVE / Advisory | Issue |
|---|---|---|---|
| `proxy-addr` | **Critical** | GHSA-jqcg-44mw-7w3h | IP spoofing via IPv4-mapped IPv6 |
| `body-parser` | High | GHSA-27r3-jxmh-p828 | DoS via trailing bytes after compressed body |
| `mongoose` | High | GHSA-gg4r-jv3p-qx3c etc. | See HIGH-2 |
| `qs` | Moderate | GHSA-x5fp-wj9c-mxmx | Array-limit bypass |
| `brace-expansion` | High | GHSA-q2hr-2g5m-vwhr | ReDoS in glob patterns |

**Fix:** Run `npm audit fix` in `backend/`. For Mongoose, see HIGH-2.

---

### MEDIUM-7 — Vulnerable Dependencies (Frontend)
**File:** `frontend/package.json` — `npm audit` output  

| Package | Severity | Advisory | Issue |
|---|---|---|---|
| `follow-redirects` | High | GHSA-q3jh-wrc6-jgq8 | Credential header bypass across redirects |
| `source-map-js` | High | GHSA-68fv-2mgg-jv7q | Event-loop DoS via source maps |
| `react-router` | Moderate | GHSA-wrjc-x8rr-h8h6 | Open redirect via backslash in `<Link>` |
| `esbuild`/`vite` | Moderate | GHSA-67mh-4wv8-2f99 | Dev server CORS bypass |

The `esbuild`/`vite` issue only affects the development server, not production. The `react-router` open redirect is relevant in production.

**Fix:** Run `npm audit fix` in `frontend/`. The React Router fix (`npm audit fix --force`) installs react-router-dom v7, which is a breaking API change — test before deploying.

---

### LOW-1 — JWT Token Expiry Is 7 Days
**File:** `backend/routes/auth.js` (line 7)  
```js
jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });
```
Tokens are valid for 7 days with no refresh mechanism. There is no token revocation (no token blacklist or database-side invalidation). If a token is stolen, it remains valid for up to 7 days even after a password change. For an internal staff tool, this is an acceptable risk, but the window is long for a system holding institutional partnership data.

**Fix (optional):** Reduce to `'1d'` or implement a refresh token pattern. At minimum, invalidate sessions on password change by storing the password change timestamp and comparing it against the token's `iat` claim.

---

### LOW-2 — `/api/health` and `/api/stats` Return Data Without Authentication
**File:** `backend/server.js` (lines 51–68)  

`GET /api/health` returns `{ status: 'OK', message: 'SMUnite API is running' }`.  
`GET /api/stats` returns `{ partners: N, applicants: N, documents: N }` — the exact counts of institutional partner records, applicant records, and documents in the database — without requiring a login.

The login page intentionally calls `/api/stats` to show live counts to unauthenticated visitors. This is a design choice, but it leaks aggregate data about the institution to the public internet.

**Recommendation:** If the stats are intentionally public (for the login page marquee), keep them as-is but be aware they are publicly readable. If they should be private, add `protect` middleware.

---

### LOW-3 — JWT Stored in `localStorage` When "Keep Me Signed In" Is Checked
**File:** `frontend/src/context/AuthContext.jsx` (lines 25–29)  
**File:** `frontend/src/api/axios.js` (line 10)  

When the user checks "Keep me signed in," the JWT is written to `localStorage`. If any third-party script (e.g., from a compromised CDN) runs in the application's origin, it can read `localStorage` and steal the token. `sessionStorage` (used when the checkbox is unchecked) is marginally safer but has the same XSS exposure.

No `dangerouslySetInnerHTML` usage was found in the frontend source, so the XSS attack surface is currently low. The risk here is primarily from supply-chain attacks against npm dependencies.

**Recommendation:** For the highest assurance, use `HttpOnly` cookies for token storage (requires a minor backend change to set a cookie on login and read it in the middleware). If localStorage is retained, add a `Content-Security-Policy` header (see MEDIUM-3) to reduce script injection risk.

---

### LOW-4 — Personal Contact Information Hardcoded in Frontend
**File:** `frontend/src/pages/LoginPage.jsx` (lines 215–226)  

The "Forgot Password" modal hardcodes a developer's personal name, phone number, and email address:
```
Vhince Gabrielle Pascua / 09628827346 / hed-vgpascua@smu.edu.ph
```
This is not a vulnerability per se, but this information is embedded in the publicly accessible JavaScript bundle served to any visitor of the login page (the bundle is committed to git at `frontend/dist/assets/index-D45Ql541.js`). It is PII exposed to the public internet.

**Recommendation:** Move this contact information to an environment variable or a backend-served configuration endpoint so it can be changed without a code deployment.

---

### INFO-1 — `frontend/dist` Is Committed to Git
**Finding:** `git ls-files frontend/dist` returns 73 files, including the production JS bundle.  
**Implication:** Every deployment artifact, including the full minified application, is in source control history. If a secret ever leaked into a build (e.g., a `VITE_` env variable accidentally included), it would persist in git history. Currently, the bundle was inspected and **no secrets were found embedded in the build output** — the Supabase keys and Mongo URI are not present in the bundle.  
**Recommendation:** Add `frontend/dist` to `.gitignore` and configure Vercel to build from source, not from committed artifacts.

---

### INFO-2 — `seed.js` Creates a Default Admin Account on Fresh Database
**File:** `backend/seed.js`  
If the `admin@smu.edu` user does not exist, the seeder creates it with password `Admin@1234`. This is acceptable for initial setup, but see HIGH-4 for the console.log risk. Ensure the production password is changed after first deployment and that this is part of the deployment checklist.

---

### INFO-3 — Multer File Upload: Type Validation Not Enforced Server-Side
**File:** `backend/routes/documents.js` (line 14)  
```js
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });
```
Multer enforces a 50 MB size cap (reasonable) but does not restrict file MIME type. Any file type can be uploaded and stored in Supabase Storage. Since files are stored with their original MIME type (`contentType: file.mimetype`) but the MIME type comes from the client's `Content-Type` header (untrusted), a user could upload an HTML file with `Content-Type: text/plain` and then access it via the Supabase public URL — which would serve it as `text/plain`, preventing XSS execution. This is low risk given Supabase serves from a separate origin, but server-side type checking is best practice.

**Recommendation:** Add a MIME type allowlist in Multer:
```js
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['application/pdf','image/jpeg','image/png','image/gif',
                     'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                     'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
    cb(null, allowed.includes(file.mimetype));
  },
});
```

---

## Summary Table

| ID | Severity | Area | Finding |
|---|---|---|---|
| CRITICAL-1 | 🔴 CRITICAL | Auth | Trivially guessable JWT secret |
| CRITICAL-2 | 🔴 CRITICAL | Secrets | MongoDB + Supabase service key in plaintext `.env` |
| HIGH-1 | 🟠 HIGH | Auth | No login rate limiting |
| HIGH-2 | 🟠 HIGH | Dependencies | Mongoose 8.24.4 — prototype pollution + sanitizeFilter bypass CVEs |
| HIGH-3 | 🟠 HIGH | Injection | SSRF via unvalidated Google Maps URL fetch |
| HIGH-4 | 🟠 HIGH | Secrets | Default admin password printed to logs |
| MEDIUM-1 | 🟡 MEDIUM | CORS | Any `*.vercel.app` subdomain allowed with credentials |
| MEDIUM-2 | 🟡 MEDIUM | Injection | Unescaped `$regex` on 7 search fields — ReDoS risk |
| MEDIUM-3 | 🟡 MEDIUM | Headers | No HTTP security headers (no Helmet) |
| MEDIUM-4 | 🟡 MEDIUM | AuthZ | `repair-accepted` endpoint missing `adminOnly` check |
| MEDIUM-5 | 🟡 MEDIUM | DoS | No body size limit on `express.json()` |
| MEDIUM-6 | 🟡 MEDIUM | Dependencies | Backend: 1 critical + 3 high + 3 moderate in npm audit |
| MEDIUM-7 | 🟡 MEDIUM | Dependencies | Frontend: 2 high + 2 moderate in npm audit |
| LOW-1 | 🔵 LOW | Auth | 7-day JWT expiry, no token revocation |
| LOW-2 | 🔵 LOW | Info Leakage | `/api/stats` exposes record counts without auth |
| LOW-3 | 🔵 LOW | Auth | JWT in localStorage (XSS exposure) |
| LOW-4 | 🔵 LOW | Privacy | Developer PII hardcoded in public JS bundle |
| INFO-1 | ℹ️ INFO | Config | `frontend/dist` committed to git |
| INFO-2 | ℹ️ INFO | Config | Default admin seed credentials |
| INFO-3 | ℹ️ INFO | Upload | No server-side file type validation |

---

## Immediate Action Priority

1. **Rotate the JWT secret** — takes 2 minutes, eliminates token forgery risk.  
2. **Rotate MongoDB Atlas password and Supabase service role key** — do this via each platform's dashboard; the current values in `.env` should be treated as exposed.  
3. **Add login rate limiting** — prevents brute force on the fixed login page.  
4. **Update Mongoose** (`npm install mongoose@latest`) — resolves a critical query-safety CVE with a one-line fix.  
5. **Narrow the CORS allowlist** — remove the `*.vercel.app` and `*.ngrok` wildcards.
