# Code Review – smunite-6-fixes (commit 0200751)

## Verdict: CHANGES_REQUESTED

---

## Requirement 1 — `mouStatus` enum includes `'Expiring Soon'`

**PASS.**

- `RenewalHistory.js` line 24: enum updated to `['Active', 'Expiring Soon', 'Pending', 'Expired', 'No Agreement', 'No Activity']`. All existing values retained.
- `Partner.js` line 51: enum already contains `'Expiring Soon'` (confirmed via source read; not in this diff, present in the working tree).
- `Partners.jsx` lines 471 and 1164: filter dropdown and form status dropdown both include `'Expiring Soon'` without removing any existing option.

---

## Requirement 2 — `preferredCommunication`/`preferredContact` multi-checkbox

**PASS.**

- `Partner.js`: `preferredContact` changed from `{ type: String, enum: [...], default: '' }` to `{ type: [String], default: [] }`. Enum constraint removed to allow any string value from the checkboxes.
- `Partners.jsx` `EMPTY_FORM` initializes `preferredContact` as `[]`.
- Edit/open handler (lines 326–328) normalizes legacy single-string values to an array: `Array.isArray(p.preferredContact) ? p.preferredContact : (p.preferredContact ? [p.preferredContact] : [])`.
- Checkbox group renders options `['Email', 'Phone Call', 'Video Conference', 'In-Person Meeting', 'Other']` — all five required options present.
- Save payload (line 357) normalizes to array before submit.
- Detail view (lines 680–682) joins array for display or falls back to legacy string.
- No other JSX files reference `preferredContact`.

---

## Requirement 3 — Phone number input sanitization

**PASS.**

- `Partners.jsx` line 1281: contact-person phone input uses `.replace(/[^0-9+\-() ]/g, '')`. The `+` is an allowed extra character (international prefix) beyond the stated minimum; it does not remove any required character and does not introduce incorrect data.
- `ApplicationFormPage.jsx` line 463: `contactNumber` input uses `.replace(/[^0-9\-() ]/g, '')` — exactly digits, hyphens, parentheses, and spaces.
- `Memberships.jsx` line 572: `focalPhone` input uses `.replace(/[^0-9\-() ]/g, '')` — same character set.

---

## Requirement 4 — Memberships annual fee split into currency dropdown + numeric amount

**PASS.**

- `Membership.js`: `annualFee` (String) retained for legacy read; `feeCurrency` (String, default `''`) and `feeAmount` (Number, default `null`) added. Schema change is additive and non-destructive.
- `Memberships.jsx` form: currency `<select>` with 11 options (PHP through Other) + `type="number"` input replacing the free-text field.
- Detail view (lines 338–340): shows `feeCurrency + feeAmount` when `feeAmount` is populated; falls back to legacy `annualFee` string when it is not. Graceful for existing records.
- Card view does not display the fee field directly; no change needed there.

---

## Requirement 5 — `/apply` selector page; `/apply/student` and `/apply/faculty` routes

**PASS.**

- `App.jsx`: `/apply` route now renders `ApplyLandingPage` (a new inline component with links to both sub-routes). `/apply/student` renders `<ApplicationFormPage formType="student" />` and `/apply/faculty` renders `<ApplicationFormPage formType="faculty" />`.
- `ApplicationFormPage.jsx`: accepts `formType` prop; pre-sets `applicantType` from prop; hides the applicant-type selector when `formType` is provided; shows the correct form title for faculty vs. student.
- `Events.jsx`: the single "Public Form" button replaced by two buttons — "Student Form" opening `/apply/student` and "Faculty/Staff Form" opening `/apply/faculty`, both in new tabs.

---

## Requirement 6 — GlobalMap national toggle and related code removed; globe still renders internationally

**FAIL — two runtime errors introduced.**

The diff correctly removes `scope` state, `scopeRef`, `phGeo` state, `phRegionRef`, `setPhRegion`, `PH_VIEW`, `PH_ISLAND_GROUPS`, `PH_ISLAND_COLORS`, `phIslandGroupByLat`, `inPhGroup`, `phGroupBounds`, `handlePhRegionClick`, the island group panel JSX, and the national footer. The `isNational` field in `Partner.js` is untouched (line 99).

**However, three stale references were not removed:**

### Blocker A — `scopeRef` is undeclared (GlobalMap.jsx line 115)

```js
// line 112–115
useEffect(() => {
  if (!globeReady) return;
  if (scopeRef.current !== 'international') return;   // ← scopeRef is undefined
```

`scopeRef` was declared as `const scopeRef = useRef('international')` in the previous version and was deleted in this change. It is not re-declared anywhere in the file. When `globeReady` becomes true (i.e., the globe finishes initializing), this line executes and throws `TypeError: Cannot read properties of undefined (reading 'current')`. The error fires outside the try block, so it is not caught. React swallows useEffect errors silently, but **the Nixie auto-journey never starts** because the `setNixiePlaying(true)` call is never reached.

**Fix:** Remove the guard entirely or replace it with the constant `true`:
```js
if (scopeRef.current !== 'international') return;
```
→ delete this line (since there is no longer a scope toggle, the check is always true).

### Blocker B — `phRegionRef` and `setPhRegion` are undeclared (GlobalMap.jsx lines 183–184)

```js
// inside openPartner()
phRegionRef.current = null;   // line 183 — phRegionRef is undefined → TypeError
setPhRegion(null);            // line 184 — setPhRegion is undefined → TypeError
```

`phRegionRef` and `setPhRegion` were part of the removed island-group state. Neither is declared anywhere in the current file. When a user clicks any partner pin on the GlobalMap, `openPartner()` runs, hits line 183, and throws a `TypeError`. **The partner detail dialog never opens.**

**Fix:** Delete lines 183–184.

---

## Requirement 7 — Build completed with no errors

The commit message states: `Build: cd frontend && npm run build -> SUCCESS (1625 modules, no errors)`. This is accepted as recorded evidence per the review instructions. The build succeeded because Vite/esbuild does not perform reference-resolution static analysis on JSX; the two undeclared-variable bugs are runtime errors that do not surface at build time.

---

## Summary of blockers

| # | File | Lines | Error | User-visible consequence |
|---|------|-------|-------|--------------------------|
| A | `GlobalMap.jsx` | 115 | `scopeRef` undeclared; TypeError on globe ready | Nixie auto-journey never starts |
| B | `GlobalMap.jsx` | 183–184 | `phRegionRef`, `setPhRegion` undeclared; TypeError in `openPartner` | Partner detail dialog never opens from map |
