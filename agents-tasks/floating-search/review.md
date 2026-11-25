# Review: Floating Name-Search Widget

## Evidence Examined
- `backend/routes/applicationforms.js` — full file
- `backend/models/ApplicationForm.js` — full schema
- `frontend/src/pages/ApplicationFormPage.jsx` — full file
- `frontend/src/pages/ApplicationFormPage.css` — full file
- `frontend/src/hooks/useDebounce.js` — full file
- `backend/server.js` — mount point for the router
- `.git/COMMIT_EDITMSG` — build evidence (exit 0, 1604 modules)

---

## Checklist Results

### 1. No `protect` middleware on `/search` ✅
`router.get('/search', async (req, res) => { … })` — no middleware argument. The route is registered before `/:id`, so Express matches `/search` first and never falls through to the parameterised route.

### 2. `escapeRegex` used before building the regex ✅
Helper defined at the top of the file:
```js
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
```
Applied as `const safe = escapeRegex(name.trim()); const regex = new RegExp(safe, 'i');`. No ReDoS risk.

### 3. No sensitive fields returned ✅
`.select('name firstName lastName internalizationActivity dateOfApplication createdAt status')` — excludes `email`, `contactNumber`, `homeAddress`, `passportNumber`, `dateOfBirth`, `passportValidUntil`, `placeOfBirth`, `facebookName`, and all academic/extra-curricular fields. Aligns with the model schema verified above.

### 4. `position: fixed` in CSS ✅
`.afp-search-widget { position: fixed; top: 16px; left: 16px; z-index: 1000; }` — widget stays at viewport top-left and does not scroll with the form.

### 5. Widget collapsed by default ✅
`const [widgetOpen, setWidgetOpen] = useState(false);` — initial state is `false`. The body `{widgetOpen && ( … )}` renders nothing until the toggle is clicked.

### 6. Debounce hook used ✅
`const debouncedQuery = useDebounce(searchQuery, 400);` drives the fetch `useEffect`. The hook itself (`useDebounce.js`) is a standard timer-based debounce. The search fires only after 400 ms of inactivity and requires at least 2 characters.

### 7. Existing form submit flow not broken ✅
The widget state variables (`searchQuery`, `searchResults`, `searchLoading`, `widgetOpen`) are independent of `form` state. `handleSubmit` is unchanged. The widget's `<button type="button">` cannot accidentally trigger form submission.

### 8. Build evidence ✅
Commit message records: `npm run build -- exit 0 (1604 modules, 11.88s)`.

---

## Blockers

None.

---

## Verdict

**APPROVED**
