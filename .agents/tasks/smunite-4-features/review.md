# Code Review – smunite-4-features

**Commit:** c88af71e  
**Files changed:** `backend/routes/reports.js`, `frontend/src/pages/Reports.jsx`, `frontend/src/pages/ActivityLogs.jsx`, `frontend/src/pages/ActivityLogs.css`, `frontend/src/pages/Events.jsx`, `frontend/src/pages/Events.css`, `frontend/src/pages/Reports.css`, plus compiled `dist/` artefacts.

---

## Verification evidence

### Build
Commit message records: `cd frontend && npm run build -> SUCCESS (1627 modules, 0 errors)`. No rerun required.

---

## Feature-by-feature findings

### 1 – Partners tab: school year dropdown + filtered tiles/charts/expired table

**Requirement met.**

- `partnersTabYear` state drives a `rpt-year-select` dropdown in the Partners Overview panel header (`Reports.jsx` ~line 548–563).
- `useEffect([tab, partnersTabYear])` calls `fetchPartnersTab` which hits `GET /reports/summary?partnersYear=<sy>` (`Reports.jsx` ~line 307–309).
- Backend (`reports.js` lines 23–45) filters `allPartners` into `partnersForStats` using a date-overlap calculation against the school-year window (June 1 → May 31).
- `pData = partnersTabData || data` feeds all four tiles (Total/Active/Pending/Expired), both charts, and the expired-partnerships table.
- `partnerSchoolYears` is built from all partners regardless of filter and returned to populate the dropdown.
- The Partners by School Year tab uses its own independent state (`partnersYear`, `partnersByYear`, `/reports/partners-by-year`) and is not touched.

### 2 – Participants tab: school year dropdown + filtered tiles/charts

**Requirement met.**

- `participantsYear` state drives a `rpt-year-select` in the Participants panel header (`Reports.jsx` ~line 740–754).
- `useEffect([tab, participantsYear])` calls both `fetchParticipantsTab` and `fetchInstData` together, keeping tile data and the per-institution table in sync.
- Backend filters `allParticipations` by `schoolYear` string match; `participantSchoolYears` is derived from all participations (unfiltered) and returned to populate the dropdown.
- `partData = participantsData || data` feeds all five mobility tiles, the award qualifier banner, and the two charts (mobility and program bars).

### 3 – Per-institution table (Institution / Students / Faculty / Visitors / Total, sorted by Total desc, No-data row, respects filter)

**Requirement met.**

- New `GET /reports/participants-by-institution` endpoint (`reports.js` lines 528–569) groups filtered participations by `partnerInstitutionName`, counts each mobility bucket, sorts by `total` descending.
- Frontend renders the table inside the Participants panel with all five columns; a `colSpan={5}` "No data" row appears when `instData` is empty or null.
- `fetchInstData(participantsYear)` is called alongside `fetchParticipantsTab` so both respect the same year filter.

### 4 – Per-institution Export CSV button

**Requirement met.**

- An inline CSV-serialisation closure in `Reports.jsx` (~line 820–832) builds a header row plus data rows, escapes double-quotes, creates a Blob URL, and triggers a download named `participants-by-institution.csv`.

### 5 – Activity log expandable Changes section (previousValue / newValue)

**Requirement met.**

- `ChangesDiff` component (`ActivityLogs.jsx` lines 44–81) renders nothing when `hasChanges` returns false (both values null or empty string).
- When at least one value is non-empty the toggle button appears; clicking it shows Before/After rows in `<code className="actlogs-changes-value">` which inherits `font-family: ui-monospace, monospace` from `ActivityLogs.css`.
- The backend `GET /api/activitylogs` (`activityLogs.js`) issues `ActivityLog.find(filter).sort().limit(100)` with no `.select()`, so `previousValue` and `newValue` (both `Mixed` type in `ActivityLog.js` lines 26–27) are returned in full.

### 6 – Calendar bars: status label prefix (UP/ON/DONE/OFF), same colours, white text, no wrap, ellipsis

**Requirement met.**

- `STATUS_ABBR` map (`Events.jsx` lines 177–182) maps all four status keys.
- Each `.ev-cal-event-bar` div now starts with `<span className="ev-cal-bar-label">` before the event name text.
- The span has `white-space: nowrap` and a semi-transparent white pill background (`rgba(255,255,255,0.22)`).
- The bar itself (`Events.css` lines 712–724) already had `white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #fff` and bar `background` is still taken from `STATUS_DOT` — colours unchanged.

---

## No blockers found

All six checklist items are verifiably satisfied by the diff and source. The build succeeded. No unrelated functionality is modified in this commit.
