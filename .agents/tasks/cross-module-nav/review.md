# Cross-module deep-link navigation

This change wires every linked name and reference across the five main modules (Partners, Applicants, Events, GlobalMap) into a navigable surface. Clicking a participant in a partner's detail panel now navigates to `/applicants?open=[id]`; clicking a partner in an event navigates to `/partners?open=[id]`; and so on across all eight named targets. Each receiving page reads its `?open=` (or `?partner=` for GlobalMap) param on mount, waits for its record list to load, then opens the matching detail panel automatically. The build committed at HEAD records 0 errors, 2010 modules transformed.

**Watch for:** The `?open=` effect has no one-shot guard — confirmed. It fires every time the `partners` or `applicants` array reference changes (e.g., after a sort, filter, or debounce re-fetch), which will re-open the panel repeatedly as long as the URL param remains in the address bar.

**Verdict**: NEEDS_CHANGES

---

## High-level view

All eight navigation targets from the task spec are implemented and present in the diff. The receiving-side `?open=` and `?partner=` param handlers are in all four named files. The GlobalMap "View Full Record →" button, the partner "View on Global Map" icon, the participant and event name links in every detail panel — all accounted for.

The URL param effect pattern used in all four files — `useEffect(() => { ... }, [loading, partners, locationSearch])` — will fire on every re-render that changes the `partners` or `applicants` state reference, not just on first mount. Because the URL is never cleared after the panel opens, any background re-fetch (triggered by filter or debounce change) will silently re-open the panel. This is a confirmed behavioral bug that could disrupt normal browsing after a deep-link arrival.

Events.jsx and GlobalMap.jsx use inline `onMouseEnter`/`onMouseLeave` handlers to apply the hover underline, while Partners.jsx and Applicants.jsx use CSS classes. The visual result is the same but the approach is inconsistent.

---

<details>
<summary>Issues (1)</summary>

1. **Re-open loop on filter/sort change** — The `?open=` effect in Partners.jsx, Applicants.jsx, and GlobalMap.jsx depends on `[loading, partners, locationSearch]` (or `[loading, applicants, location.search]`). The URL param is never cleared after the panel opens. Any re-fetch that produces a new array reference — a debounce firing, a sort change, any filter change — will re-trigger the effect and re-open the panel. Fix by either replacing `replace` navigation to strip the param after opening, or adding a `useRef` fired flag that short-circuits after the first successful match.

</details>

<details>
<summary>Details</summary>

## Re-open loop on filter/sort change

Partners.jsx lines 181–189 (also the equivalent blocks in Applicants.jsx lines 248–255 and GlobalMap.jsx lines 163–171):

```js
useEffect(() => {
  if (loading || partners.length === 0) return;
  const openId = new URLSearchParams(locationSearch).get('open');
  if (!openId) return;
  const match = partners.find(p => p._id === openId);
  if (match) openDetails(match);
}, [loading, partners, locationSearch]); // eslint-disable-line react-hooks/exhaustive-deps
```

`partners` is set by `setPartners(res.data)` inside `fetchPartners`, which runs on every `[region, status, debouncedSearch, sort]` change. Each call produces a new array reference, so the deep-link effect fires again even though `locationSearch` hasn't changed. The panel closes on clicking away, but while the URL still carries `?open=`, the next filter or sort keystroke will reopen it. The fix is straightforward: either call `navigate(location.pathname, { replace: true })` immediately after the `openDetails` call to strip the query string, or gate the effect with a `useRef` boolean that is set to `true` after the first successful open.

Events.jsx is not affected by this — its `?open=` support pre-dates this feature and was already present before the cross-module nav work landed.

</details>

---

<details>
<summary>Files changed</summary>

| File | What changed |
|---|---|
| `frontend/src/pages/Partners.jsx` | Added `useLocation`/`useNavigate`; `?open=` auto-open effect; "View on Map" icon button in detail header; participant names and event names converted to `td-name-link` buttons with `navigate()` |
| `frontend/src/pages/Applicants.jsx` | Added `useLocation`; `?open=` auto-open effect; partner institution link in table row changed from `?highlight=` to `?open=`; partner institution in detail panel made clickable |
| `frontend/src/pages/Events.jsx` | Added `useNavigate`; collaborator partner names and participant names in detail panel made conditionally clickable |
| `frontend/src/pages/GlobalMap.jsx` | Added `useNavigate`/`useLocation`; `?partner=` auto-open effect; "View Full Record →" button in partner info panel header; people tab names made clickable |
| `frontend/src/pages/Partners.css` | Added `.td-name-link` and `.td-name-link:hover` styles |
| `frontend/src/pages/Applicants.css` | Added `.partner-link` and `.td-name-link` styles |

[Full diff: `git diff 94c4538a..HEAD -- frontend/src/pages/Partners.jsx frontend/src/pages/Applicants.jsx frontend/src/pages/Events.jsx frontend/src/pages/GlobalMap.jsx`]

</details>
