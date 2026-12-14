# Cross-module deep-link navigation — URL param fix pass

This pass addresses the single blocking issue from the prior review: the `?open=`/`?partner=` effect in Partners.jsx, Applicants.jsx, and GlobalMap.jsx would fire repeatedly whenever the data array reference changed after a filter, sort, or debounce re-fetch, re-opening the detail panel as long as the URL carried the param. The fix calls `navigate(window.location.pathname, { replace: true })` immediately after `openDetails(match)` / `openPartner(match)`, stripping the query string from history on first successful match. The build committed at HEAD records 0 errors, 2010 modules transformed.

**Watch for:** The same re-open loop bug is still present in Events.jsx — confirmed. Its `?open=` effect was already in the codebase before the cross-module nav work landed, but the fix was not applied there.

**Verdict**: NEEDS_CHANGES

---

## High-level view

Partners.jsx, Applicants.jsx, and GlobalMap.jsx now clear the URL param immediately after the deep-link panel opens. The re-open loop is closed for these three files.

Events.jsx was noted in the prior review as pre-existing (`?open=` support pre-dates this feature). The fix commit was not applied there. Its effect has the same `[loading, events, location.search]` dependency array and no URL-clearing call, so a sort or filter change after a deep-link arrival will re-open the event panel.

All 8 navigation targets from the task spec remain intact and accounted for in the current source, confirmed by reading the live files. The visual styles (cursor pointer, underline on hover) are present in both CSS files and in inline handlers for Events.jsx and GlobalMap.jsx.

---

<details>
<summary>Issues (1)</summary>

1. **Re-open loop in Events.jsx** — The `?open=` effect at line 483 (`useEffect(() => { ... }, [loading, events, location.search])`) does not call `navigate(pathname, { replace: true })` after opening the panel. Any re-fetch that produces a new `events` array reference — triggered by a filter or debounce change while the URL still carries `?open=` — will re-open the event panel. Apply the same fix used in Partners.jsx/Applicants.jsx/GlobalMap.jsx: add `navigate(window.location.pathname, { replace: true })` after `openViewEvent(match)`.

</details>

<details>
<summary>Details</summary>

## Re-open loop still open in Events.jsx

Events.jsx lines 480–488:

```js
useEffect(() => {
  if (loading || events.length === 0) return;
  const params = new URLSearchParams(location.search);
  const openId = params.get('open');
  if (!openId) return;
  const match = events.find(e => e._id === openId);
  if (match) openViewEvent(match);
}, [loading, events, location.search]);
```

There is no `navigate(window.location.pathname, { replace: true })` after `openViewEvent(match)`. Events.jsx fetches its own `partners` and `applicants` lists on mount, but `events` itself is re-fetched on filter changes too — every new array reference re-triggers this effect. The prior review noted this file "pre-dates this feature," but the fix commit explicitly addressed all three affected files; Events.jsx was not included. The fix is a two-line addition identical to the ones applied in the other three files.

</details>

---

<details>
<summary>Files changed in this pass</summary>

| File | What changed |
|---|---|
| `frontend/src/pages/Partners.jsx` | Added `navigate(window.location.pathname, { replace: true })` after `openDetails(match)` in the `?open=` effect |
| `frontend/src/pages/Applicants.jsx` | Same URL-clearing fix after `openDetails(match)` |
| `frontend/src/pages/GlobalMap.jsx` | Same URL-clearing fix after `openPartner(match)` |

[Full diff: `git show fdb4b46b -- frontend/src/pages/Partners.jsx frontend/src/pages/Applicants.jsx frontend/src/pages/GlobalMap.jsx`]

</details>
