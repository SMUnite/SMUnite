# Review: fix-search-widget

## Evidence summary

Changes span three commits on `main` (HEAD `ea925514`, `40002891`, `01183504`, `b77f8d30`). All source changes are in `frontend/src/pages/ApplicationFormPage.css` and `frontend/src/pages/ApplicationFormPage.jsx`. `backend/routes/applicationforms.js` was not touched.

Build evidence from commit message: `npm run build` (Vite 5.4.21) exited 0, 1604 modules transformed, no new errors. Only a pre-existing chunk-size warning.

---

## Issue 1 — Widget overlaps the header

| Criterion | Result |
|---|---|
| `.afp-search-widget` `top` is `96px` | ✅ CSS line in current file: `top: 96px;` |
| Media query `@media (max-width: 480px)` also uses `96px` | ✅ Changed from `100px` → `96px` in commit `01183504`; current value confirmed in CSS source |
| `.afp-header` `z-index` > widget `z-index: 1000` | ✅ `.afp-header` carries `z-index: 1100`; widget carries `z-index: 1000` |

---

## Issue 2 — Privacy gate

| Criterion | Result |
|---|---|
| `useEffect` dependency array is `[debouncedQuery, debouncedStudentId]` | ✅ Confirmed in JSX source (commit `40002891`) |
| Fetch fires only when both `debouncedQuery` and `debouncedStudentId` are ≥ 2 chars | ✅ Guard: `if (debouncedQuery.trim().length < 2 \|\| debouncedStudentId.trim().length < 2) { setSearchResults([]); return; }` |
| URL includes `&studentId=<encoded>` | ✅ `&studentId=${encodeURIComponent(debouncedStudentId.trim())}` present in fetch call |
| Student ID `<input>` rendered below name input | ✅ Second `.afp-search-input` with `placeholder="Type your Student ID…"` added in commit `ea925514` |
| Privacy note (`afp-search-privacy` div) below both inputs | ✅ `<div className="afp-search-privacy">` placed after both inputs in JSX |
| "No applications found" requires both inputs ≥ 2 chars | ✅ Condition: `searchQuery.trim().length >= 2 && searchStudentId.trim().length >= 2 && searchResults.length === 0` |
| Backend not changed | ✅ No diff on `backend/routes/applicationforms.js`; route already requires both `name` and `studentId` ≥ 2 chars server-side |

---

## Verdict

All specified criteria are met. No blockers found.
