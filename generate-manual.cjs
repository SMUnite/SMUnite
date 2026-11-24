// generate-manual.cjs — SMUnite User Manual v2 (updated)
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel,
  Table, TableRow, TableCell, WidthType, BorderStyle,
  AlignmentType, ShadingType, UnderlineType,
  convertInchesToTwip,
} = require('docx');
const fs   = require('fs');
const path = require('path');

// ── Palette ──────────────────────────────────────────────────────────────
const C = {
  BLUE:   '2563EB', LBLUE:  'DBEAFE',
  GREEN:  '16A34A', LGREEN: 'DCFCE7',
  AMBER:  'D97706', LAMBER: 'FEF9C3',
  RED:    'DC2626', LRED:   'FEE2E2',
  PURPLE: '7C3AED', LPURP:  'F3E8FF',
  CYAN:   '0891B2', LCYAN:  'CFFAFE',
  GREY:   'F3F4F6', DGREY:  '374151',
  MGREY:  '6B7280', LGREY:  'F9FAFB',
  WHITE:  'FFFFFF', NAVY:   '111827',
  TEAL:   '0F766E', LTEAL:  'CCFBF1',
};

// ── Base helpers ──────────────────────────────────────────────────────────
const run  = (text, opts = {}) => new TextRun({ text, size: 22, color: C.NAVY, ...opts });
const bold = (text, size = 22, color = C.NAVY) => new TextRun({ text, size, bold: true, color });
const sp   = (after = 80) => ({ spacing: { after } });

const p = (text, opts = {}) => new Paragraph({ children: [run(text)], ...sp(80), ...opts });

// Section header — full-width blue bar
const h1 = (text) => new Paragraph({
  children: [bold(text, 28, C.WHITE)],
  shading:  { type: ShadingType.SOLID, color: C.BLUE, fill: C.BLUE },
  spacing:  { before: 280, after: 160 },
  indent:   { left: convertInchesToTwip(0.12) },
});

// Sub-section heading
const h2 = (text) => new Paragraph({
  children: [bold(text, 24, C.BLUE)],
  border:   { bottom: { style: BorderStyle.SINGLE, size: 4, color: C.LBLUE } },
  spacing:  { before: 200, after: 100 },
});

// Minor heading
const h3 = (text) => new Paragraph({
  children: [bold(text, 22, C.DGREY)],
  spacing:  { before: 140, after: 60 },
});

// Bullet point
const bullet = (text, sub = false) => new Paragraph({
  children: [run(text)],
  bullet:   { level: sub ? 1 : 0 },
  spacing:  { after: 60 },
});

// Callout box helper
const callout = (label, text, bg, border, labelColor = border) => new Paragraph({
  children: [
    new TextRun({ text: `${label}  `, bold: true, size: 22, color: labelColor }),
    new TextRun({ text, size: 22, color: C.DGREY }),
  ],
  shading: { type: ShadingType.SOLID, color: bg, fill: bg },
  indent:  { left: convertInchesToTwip(0.15), right: convertInchesToTwip(0.15) },
  spacing: { before: 80, after: 80 },
  border:  { left: { style: BorderStyle.THICK, size: 8, color: border } },
});

const tip   = (text) => callout('TIP',    text, C.LGREEN, C.GREEN);
const warn  = (text) => callout('NOTE',   text, C.LAMBER, C.AMBER);
const info  = (text) => callout('INFO',   text, C.LBLUE,  C.BLUE);
const visual = (description) => callout(
  '[VISUAL AID]',
  description,
  C.LPURP, C.PURPLE, C.PURPLE
);

// Numbered step
const step = (n, title, desc) => new Paragraph({
  children: [
    new TextRun({ text: `  ${n}  `, bold: true, size: 24, color: C.WHITE,
      shading: { type: ShadingType.SOLID, color: C.BLUE, fill: C.BLUE } }),
    new TextRun({ text: `   ${title}`, bold: true, size: 22, color: C.NAVY }),
    ...(desc ? [new TextRun({ text: `   ${desc}`, size: 22, color: C.MGREY })] : []),
  ],
  shading:  { type: ShadingType.SOLID, color: C.GREY, fill: C.GREY },
  indent:   { left: convertInchesToTwip(0.1) },
  spacing:  { before: 60, after: 60 },
});

const spacer = (after = 100) => new Paragraph({ children: [], spacing: { after } });
const pageBreak = () => new Paragraph({ children: [new TextRun({ break: 1 })] });

// ── Table helpers ─────────────────────────────────────────────────────────
const tc = (text, opts = {}) => new TableCell({
  children: [new Paragraph({
    children: [new TextRun({ text, size: 20, bold: opts.bold, color: opts.color || C.NAVY })],
    spacing: { before: 60, after: 60 },
  })],
  shading: opts.bg ? { type: ShadingType.SOLID, color: opts.bg, fill: opts.bg } : undefined,
  margins: { top: 80, bottom: 80, left: 100, right: 100 },
  ...(opts.w ? { width: { size: opts.w, type: WidthType.PERCENTAGE } } : {}),
});

const headerRow  = (cols) => new TableRow({
  children: cols.map(c => tc(c.text || c, { bold: true, color: C.WHITE, bg: C.BLUE, w: c.w })),
  tableHeader: true,
});
const dataRow = (cells, shade = false) => new TableRow({
  children: cells.map(c => tc(
    typeof c === 'string' ? c : c.text,
    { bold: c.bold, color: c.color, bg: shade ? C.LGREY : C.WHITE }
  )),
});
const tbl = (headers, rows) => new Table({
  width: { size: 100, type: WidthType.PERCENTAGE },
  rows:  [headerRow(headers), ...rows.map((r, i) => dataRow(r, i % 2 === 1))],
  margins: { top: 80, bottom: 120 },
});

// ── DOCUMENT BUILD ────────────────────────────────────────────────────────
const MARGINS = {
  top: convertInchesToTwip(1), bottom: convertInchesToTwip(1),
  left: convertInchesToTwip(1.1), right: convertInchesToTwip(1.1),
};

const doc = new Document({
  styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } },
  sections: [{
    properties: { page: { margin: MARGINS } },
    children: [

      // ═══════════════════════════════════════════════════════════════════
      // COVER
      // ═══════════════════════════════════════════════════════════════════
      new Paragraph({
        children: [bold('SMUnite', 72, C.BLUE)],
        alignment: AlignmentType.CENTER,
        spacing: { before: convertInchesToTwip(1.2), after: 80 },
      }),
      new Paragraph({
        children: [run('Internationalization Hub', { size: 36, color: C.MGREY })],
        alignment: AlignmentType.CENTER, spacing: { after: 80 },
      }),
      new Paragraph({
        children: [bold('User Manual', 44, C.NAVY)],
        alignment: AlignmentType.CENTER, spacing: { after: 160 },
      }),
      new Paragraph({
        children: [run('─────────────────────────────────────', { size: 22, color: C.LBLUE })],
        alignment: AlignmentType.CENTER, spacing: { after: 200 },
      }),
      new Paragraph({
        children: [run('Office of International Affairs', { size: 24, color: C.MGREY })],
        alignment: AlignmentType.CENTER, spacing: { after: 80 },
      }),
      new Paragraph({
        children: [run("Saint Mary's University", { size: 24, color: C.MGREY })],
        alignment: AlignmentType.CENTER, spacing: { after: 80 },
      }),
      new Paragraph({
        children: [run(new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'long' }), { size: 22, color: C.MGREY })],
        alignment: AlignmentType.CENTER, spacing: { after: 80 },
      }),
      new Paragraph({
        children: [run('Version 2.0', { size: 20, color: C.MGREY, italics: true })],
        alignment: AlignmentType.CENTER, spacing: { after: 400 },
      }),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 1 — GETTING STARTED
      // ═══════════════════════════════════════════════════════════════════
      h1('1   Getting Started'),
      spacer(),

      h2('Logging In'),
      p('Open the system in your browser. The Login page will appear.'),
      spacer(),
      step(1, 'Enter your email and password', 'Use your registered SMU account credentials.'),
      step(2, 'Remember Me (optional)', 'Check this to stay logged in between sessions.'),
      step(3, 'Click Log In', 'You will go directly to the Dashboard.'),
      spacer(),
      tip('Forgot your password? Contact your system administrator for a reset.'),
      spacer(),

      h2('The Interface'),
      p('After logging in, the screen is divided into three areas:'),
      spacer(),
      tbl(
        [{text:'Area',w:25},{text:'Location',w:25},{text:'Purpose',w:50}],
        [
          ['Sidebar',   'Left side',   'Navigate between modules'],
          ['Top Bar',   'Top right',   'Notifications, search, and your user info'],
          ['Main Area', 'Centre',      'Content of the current module'],
        ]
      ),
      spacer(),
      visual('Screenshot of the full application layout — sidebar on the left, top bar across the top, and main content in the centre. Annotate each of the three areas.'),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 2 — NAVIGATION
      // ═══════════════════════════════════════════════════════════════════
      h1('2   Navigation'),
      spacer(),

      h2('The Sidebar'),
      p('Click any item to open that module. The active page is highlighted in blue.'),
      spacer(),
      tbl(
        [{text:'Sidebar Item',w:30},{text:'What It Does',w:70}],
        [
          ['Dashboard',        'Overview of key stats, a live globe, and recent activity'],
          ['Global Map',       'Interactive 3D globe showing all partner locations'],
          ['Partners',         'Manage academic partner institutions'],
          ['Partner History',  'View and log the full agreement renewal history per partner'],
          ['Participants',     'Track students and faculty in mobility programs'],
          ['Events',           'Manage international events with card and calendar views'],
          ['CHED Activities',  'Track CHED submissions, endorsements, and compliance'],
          ['Memberships',      "SMU's memberships in international networks"],
          ['DocuHub',          'Upload and manage partnership documents'],
          ['Activity Logs',    'Audit trail of every action taken in the system'],
          ['Reports',          'Analytics, charts, and CSV data exports'],
        ]
      ),
      spacer(),
      visual('Screenshot of the sidebar with each nav item visible. Annotate labels and the active/highlighted state.'),
      spacer(),

      h2('The Notification Bell'),
      p('Click the bell icon (top right) to open the notification panel. A red badge shows the total number of alerts. The panel has five tabs:'),
      spacer(),
      tbl(
        [{text:'Tab',w:22},{text:'What it Alerts You About',w:42},{text:'Threshold',w:36}],
        [
          [{text:'Events',color:C.BLUE},      'Events starting or ending soon',      'Start within 7 days / End within 3 days'],
          [{text:'Expired',color:C.RED},      'Expired partner agreements',          'Any expired agreement'],
          [{text:'Expiring',color:C.AMBER},   'Partner agreements expiring soon',    'Within 90 days'],
          [{text:'Members',color:C.PURPLE},   'Memberships expiring soon',           'Within 90 days'],
          [{text:'Applications',color:C.CYAN},'Pending public application forms',    'Any unreviewed submission'],
        ]
      ),
      spacer(),
      tip('Notifications refresh automatically every 5 minutes. Clicking any notification navigates directly to the relevant module.'),
      spacer(),
      visual('Screenshot of the notification bell dropdown with the Events tab open, showing a live countdown on an event item. Annotate the tab bar, countdown, and navigation button.'),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 3 — DASHBOARD
      // ═══════════════════════════════════════════════════════════════════
      h1('3   Dashboard'),
      spacer(),
      p("The Dashboard is your starting point. It gives a high-level snapshot of the system and lets you quickly navigate to what matters most."),
      spacer(),

      h2('Stat Cards'),
      tbl(
        [{text:'Card',w:40},{text:'What it shows',w:60}],
        [
          ['Total Partners',        'All registered partner institutions'],
          ['Active Collaborations', 'Partners with Active agreement status'],
          ['Pending Renewals',      'Partners with Pending status'],
          ['Total Participants',    'All mobility participants on record'],
        ]
      ),
      spacer(),

      h2('Global Institution Network (Globe)'),
      p('An interactive 3D globe shows all partners as coloured pins:'),
      bullet('Green pin — Active partner'),
      bullet('Amber pin — Pending partner'),
      bullet('Red pin — Expired partner'),
      bullet('Blue pin — Saint Mary\'s University (SMU home location)'),
      p('Animated arcs connect SMU to each partner, coloured by status. Click a pin or a name in the sidebar list to zoom in and view that partner\'s details.'),
      spacer(),
      visual('Screenshot of the globe on the Dashboard with pins visible across multiple regions. Annotate the pin colours and the arc lines.'),
      spacer(),

      h2('Active Partners by Region'),
      p('A donut chart on the right shows the distribution of active partners by region. Each slice is colour-coded; the legend lists region names and counts.'),
      spacer(),

      h2('Recent Activity'),
      p('Shows the 5 most recent actions logged in the system — who did what and when (e.g. "Partner Added by Admin — 3 mins ago").'),
      spacer(),

      h2('Quick Actions'),
      p('Three shortcut buttons at the bottom right: Add Partner, Upload MOU, and View Reports.'),
      spacer(),

      h2('Dashboard Search'),
      p('The search bar at the top accepts a name and pressing Enter takes you directly to the Partners list filtered by that name.'),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 4 — PARTNERS
      // ═══════════════════════════════════════════════════════════════════
      h1('4   Partners'),
      spacer(),
      p('The Partners module is a registry of all institutions that SMU has formal agreements or collaborations with.'),
      spacer(),

      h2('Filtering and Searching'),
      p('Filters sit in the toolbar at the top of the page:'),
      bullet('Search bar — supports multi-term search (see below).'),
      bullet('Region — Asia, Europe, Americas, Africa, Oceania.'),
      bullet('Status — Active, Pending, Expired, No Agreement, No Activity.'),
      bullet('Sort — by name, date signed, or date added.'),
      spacer(),

      h3('Multi-Term Search'),
      p('You can search for two or more institutions at once:'),
      step(1, 'Type a name in the search bar.', ''),
      step(2, 'Press Enter or comma', '— the text becomes a blue tag (pill).'),
      step(3, 'Type another name and press Enter again', '— add as many terms as needed.'),
      step(4, 'Results show rows that match any of the tags', '(OR logic).'),
      step(5, 'Click × on a tag to remove it', 'or the clear button to reset all.'),
      spacer(),
      info('Searching "Thailand" + "Japan" returns all institutions from either country.'),
      spacer(),
      visual('Screenshot of the Partners search bar with two blue pill tags active (e.g. "Harvard" and "Ateneo"). Annotate the pill tags, the × remove button, and the result count.'),
      spacer(),

      h2('The Partners Table'),
      p('Each row is a partner institution. Expired rows appear at 50% opacity with a grey background.'),
      spacer(),
      tbl(
        [{text:'Column',w:28},{text:'What it shows',w:72}],
        [
          ['Institution Name', 'Clickable — opens the partner detail panel'],
          ['Country / Region', 'Country and regional classification'],
          ['Documents',        'Agreement type tags (MOU, MOA, etc.) — first 2 shown'],
          ['Areas',            'Areas of collaboration — first 2 shown'],
          ['Status',           'Agreement status badge (Active / Pending / Expired / etc.)'],
          ['Expiry Date',      'Date the agreement expires'],
          ['Days to Expiry',   'Turns red when 30 days or fewer remain'],
          ['Participants',     'Count of linked participants — clickable to view them'],
          ['Contact Person',   'Name pills for all contact persons'],
          ['Website',          'Shortened link to partner institution website'],
        ]
      ),
      spacer(),
      visual('Screenshot of the Partners table showing 3–4 rows with colour-coded status badges and a row in Expired state at reduced opacity. Annotate the clickable name column and the status badge colours.'),
      spacer(),

      h2('Opening a Partner Record'),
      p('Click the institution name (shown in blue) to open the details panel. The header contains three action buttons:'),
      spacer(),
      tbl(
        [{text:'Button',w:30},{text:'What it does',w:70}],
        [
          ['History (clock icon)', 'Opens the Partnership History timeline'],
          ['Edit (pencil icon)',   'Opens the edit form'],
          ['Delete (trash icon)',  'Permanently removes the record (with confirmation)'],
        ]
      ),
      spacer(),
      p('The details panel shows Partner Information (status, dates, contacts), Documents / Agreements, and Areas of Collaboration — followed by a tabbed section:'),
      bullet('Participants — all participants linked to this partner.'),
      bullet('Events — all events where this partner is a collaborator.'),
      bullet('CHED Activities — all CHED records linked to this partner.'),
      spacer(),
      visual('Screenshot of the partner detail panel open with the Participants tab active. Annotate the three header action buttons (History, Edit, Delete) and the three tabs.'),
      spacer(),

      h2('Adding a Partner'),
      p('Click Add Partner. A 4-step form opens:'),
      spacer(),
      step(1, 'Basic Information',      'Institution Name*, Website, Country*, Region*, Status, School Year, Date Signed, Expiration Date.'),
      step(2, 'Documents & Agreements', 'Document types (MOU, MOA, etc.), Title of Agreement, Areas of Collaboration, Discipline Covered, Nature of Cooperation.'),
      step(3, 'Contact & Compliance',   'Contact persons (name, email, phone — add multiple), Implementing Unit, CHED IAS Date, Location (Google Maps link or Lat/Lng).'),
      step(4, 'Location & Notes',       'Notes and a "National Partner" checkbox for Philippine institutions.'),
      spacer(),
      warn('Required fields: Institution Name and Country. Everything else is optional.'),
      spacer(),

      h2('Partnership History'),
      p('Click the History icon in the partner detail panel header to open the renewal timeline. This tracks all past agreement cycles.'),
      spacer(),
      p('Click Partnership History to open the log form. Fill in:'),
      bullet('Title of Agreement — the name of the document.'),
      bullet('Status — Active, Pending, Expired, No Agreement, or No Activity.'),
      bullet('Date Signed and Expiration Date.'),
      bullet('Record Date — use this to log past history under its original date.'),
      bullet('Notes — any additional context.'),
      spacer(),
      tip('Saving a renewal automatically updates the partner\'s live Status, Date Signed, and Expiration Date in the main table.'),
      spacer(),
      p('Use the year filter to view entries from a specific year. Click the trash icon on any entry to delete it.'),
      spacer(),
      visual('Screenshot of the Partnership History modal with the timeline visible — two or three renewal entries as vertical timeline cards with coloured dots. Annotate the blue dot (Active), red dot (Expired), and the year filter dropdown.'),
      spacer(),

      h2('Status Colour Reference'),
      tbl(
        [{text:'Status',w:30},{text:'Colour',w:20},{text:'Meaning',w:50}],
        [
          [{text:'Active',  color:C.GREEN},  'Green',  'Agreement is current and valid'],
          [{text:'Pending', color:C.AMBER},  'Amber',  'Agreement is being processed'],
          [{text:'Expired', color:C.RED},    'Red',    'Agreement has passed its expiry date'],
          ['No Agreement',                  'Red',    'No formal agreement exists'],
          ['No Activity',                   'Amber',  'Agreement on hold or inactive'],
        ]
      ),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 5 — PARTICIPANTS
      // ═══════════════════════════════════════════════════════════════════
      h1('5   Participants'),
      spacer(),
      p('Tracks all students and faculty involved in international mobility activities.'),
      spacer(),

      h2('The Table'),
      p('Names are displayed in formal format:'),
      new Paragraph({
        children: [run('     Last Name, First Name Middle Name   (e.g.  Santos, Maria Clara Jr.)',
          { size: 22, italics: true, color: C.MGREY })],
        shading: { type: ShadingType.SOLID, color: C.GREY, fill: C.GREY },
        indent: { left: convertInchesToTwip(0.15) },
        spacing: { before: 60, after: 100 },
      }),
      spacer(),
      p('The Compliance column shows small green badges for each submitted document:'),
      tbl(
        [{text:'Badge',w:15},{text:'Document',w:85}],
        [
          ['NR',  'Narrative Report'],
          ['Eval','Evaluation'],
          ['SM',  'Social Media Post/Checklist'],
          ['IAS', 'CHED IAS Registration'],
          ['R02', 'CHED R02 Submission'],
          ['End', 'CHED Endorsement'],
        ]
      ),
      spacer(),

      h2('Mobility Type Badges'),
      tbl(
        [{text:'Badge',w:20},{text:'Full Label',w:80}],
        [
          [{text:'Outbound',color:C.AMBER},  'Outbound Filipino Students'],
          [{text:'Inbound', color:C.GREEN},  'Inbound Foreign Students'],
          [{text:'Faculty', color:C.BLUE},   'IZN Involvement of Faculty'],
          [{text:'Visitor', color:C.PURPLE}, 'Foreign Visitors'],
        ]
      ),
      spacer(),

      h2('Multi-Term Search'),
      p('Works the same way as in Partners — press Enter or comma to add a search tag. Searches across name, school, program, and partner institution simultaneously.'),
      spacer(),

      h2('Viewing a Participant'),
      p('Click a participant\'s name to open their detail panel. It has four tabs:'),
      bullet('Info — full identity, activity and partner details, awards, compliance status, and notes.'),
      bullet('Events — list of events this participant is linked to.'),
      bullet('CHED Activities — CHED records linked to this participant.'),
      bullet('Documents — files uploaded for this participant.'),
      spacer(),
      visual('Screenshot of the participant detail panel with the Info tab active, showing the compliance section with green (checked) and grey (unchecked) compliance badges. Annotate the four tabs and the compliance badges.'),
      spacer(),

      h2('Adding a Participant'),
      p('Click Add Participant. Fill in the 4-step form:'),
      spacer(),
      step(1, 'Participant Identity', 'First Name*, Middle Name, Last Name*, Suffix (Jr./Sr./II/III/IV), course, school, school year, leadership involvement.'),
      step(2, 'Activity & Partner',   'Mobility type, program name*, activity type, platform, activity status, dates, and partner institution.'),
      step(3, 'Awards & Status',      'Awards received, IZN Award, Global Mobility Qualifier checkbox, application status, and notes.'),
      step(4, 'Compliance',           'Tick off all submitted documents (Narrative Report, Evaluation, Social Media, CHED IAS, R02, Endorsement).'),
      spacer(),
      tip('A live Full Name Preview shows how the name will be formatted as you type.'),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 6 — EVENTS
      // ═══════════════════════════════════════════════════════════════════
      h1('6   Events'),
      spacer(),
      p('Manages international events, visits, seminars, and collaborative activities.'),
      spacer(),

      h2('Card View and Calendar View'),
      p('Toggle between views using the buttons in the top right of the header:'),
      spacer(),
      tbl(
        [{text:'View',w:20},{text:'Best for',w:80}],
        [
          ['Cards',    'Browsing all events with details, status, and countdown timers'],
          ['Calendar', 'Seeing which events fall on specific dates in a monthly grid'],
        ]
      ),
      spacer(),
      visual('Side-by-side screenshots of the Cards view and Calendar view. In the Cards view, annotate the countdown timer and status colour strip. In the Calendar view, annotate the coloured event bars and the Today button.'),
      spacer(),

      h2('Using the Calendar'),
      bullet('Click ◀ / ▶ to navigate months.'),
      bullet('Click Today to return to the current month.'),
      bullet('Events show as coloured bars across all days in their date range.'),
      bullet('Click any date cell to open a pop-up listing events on that day.'),
      bullet('Click an event bar or pop-up item to open the full detail panel.'),
      spacer(),
      tbl(
        [{text:'Bar Colour',w:20},{text:'Event Status',w:80}],
        [
          [{text:'Blue',  color:C.BLUE},  'Upcoming'],
          [{text:'Green', color:C.GREEN}, 'Ongoing'],
          [{text:'Grey',  color:C.MGREY}, 'Completed'],
          [{text:'Red',   color:C.RED},   'Cancelled'],
        ]
      ),
      spacer(),

      h2('Live Countdown Timers'),
      p('Every Upcoming and Ongoing event displays a real-time countdown:'),
      bullet('Blue countdown on cards and in the detail panel — time until the event starts.'),
      bullet('Green countdown — time until the event ends.'),
      bullet('The timer updates every second automatically.'),
      bullet('Upcoming events starting within 7 days and Ongoing events ending within 3 days also appear in the notification bell.'),
      spacer(),

      h2('Event Detail Panel'),
      p('Click a card to open the detail panel. It shows: Status, Start/End Date, Venue, Description, Collaborators list, Participants list, Notes, and a Pending Applications section.'),
      spacer(),

      h3('Pending Applications'),
      p('If someone submitted a public application for this event, it appears here. You can:'),
      bullet('Click the green check icon to Accept an application.'),
      bullet('Click the red X icon to Reject it.'),
      bullet('Click the trash icon to delete the application record.'),
      spacer(),
      info('Accepted applications automatically add the person to the event\'s participant list.'),
      spacer(),

      h2('Adding an Event'),
      step(1, 'Click Add Event.', ''),
      step(2, 'Fill in Basic Information', '— Event Name*, Description, Venue, Start Date*, End Date, Status.'),
      step(3, 'Add Collaborators (optional)', '— Select partner institutions and assign each a role (e.g. Co-organiser).'),
      step(4, 'Add Participants (optional)', '— Select participants from the list and assign roles (e.g. Delegate).'),
      step(5, 'Add Notes (optional)', ''),
      step(6, 'Click Create Event.', ''),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 7 — MEMBERSHIPS
      // ═══════════════════════════════════════════════════════════════════
      h1('7   Memberships'),
      spacer(),
      p('Tracks all international networks and organisations that SMU is a member of — such as AUN, SEAMEO, and CHED consortia.'),
      spacer(),

      h2('The Card Grid'),
      p('Each card shows the organisation name, acronym badge, type, membership type, status, dates, and the SMU focal person. A left-side coloured bar indicates status:'),
      tbl(
        [{text:'Bar Colour',w:25},{text:'Status',w:75}],
        [
          [{text:'Green',  color:C.GREEN},  'Active'],
          [{text:'Grey',   color:C.MGREY},  'Inactive'],
          [{text:'Amber',  color:C.AMBER},  'Pending'],
          [{text:'Red',    color:C.RED},    'Expired'],
        ]
      ),
      spacer(),
      p('Expiry dates within 90 days are highlighted in amber. Click any card to view full details.'),
      spacer(),

      h2('Adding a Membership'),
      p('Click Add Membership. The form has four sections:'),
      bullet('Organization — name, acronym, type, and website.'),
      bullet('Membership Details — membership type, status, date joined, expiry date, annual fee.'),
      bullet('SMU Focal Person — name, email, phone, and social/messenger link.'),
      bullet('Benefits & Notes — what SMU receives from the membership and any notes.'),
      spacer(),
      warn('Memberships expiring within 90 days appear automatically in the notification bell under the Members tab.'),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 8 — CHED ACTIVITIES
      // ═══════════════════════════════════════════════════════════════════
      h1('8   CHED Activities'),
      spacer(),
      p('Tracks all submissions and compliance activities related to the Commission on Higher Education (CHED).'),
      spacer(),

      h2('Activity Types'),
      tbl(
        [{text:'Type',w:40},{text:'Description',w:60}],
        [
          ['IAS Registration',     "Registration with CHED's International Affairs Service"],
          ['R02 Submission',        'Submission to CHED Regional Office 02'],
          ['CHED Endorsement',      'Formal endorsement from CHED'],
          ['Narrative Report',      'Written narrative report submission'],
          ['Evaluation Submission', 'Evaluation form submission'],
          ['Other',                 'Any other CHED-related activity'],
        ]
      ),
      spacer(),

      h2('Status Badges'),
      tbl(
        [{text:'Badge',w:25},{text:'Meaning',w:75}],
        [
          [{text:'Pending',      color:C.AMBER},  'Not yet submitted'],
          [{text:'Submitted',    color:C.BLUE},   'Sent to CHED, awaiting action'],
          [{text:'Approved',     color:C.GREEN},  'Cleared by CHED'],
          [{text:'For Revision', color:C.PURPLE}, 'Returned for corrections'],
          [{text:'Rejected',     color:C.RED},    'Not accepted by CHED'],
        ]
      ),
      spacer(),
      warn('Deadlines within 14 days are highlighted in red on the card. Check this regularly.'),
      spacer(),

      h2('Adding a CHED Activity'),
      step(1, 'Click Add Activity.', ''),
      step(2, 'Fill in Activity Information', '— Name*, Type, Status, School Year, Implementing Unit, Reference Number, Deadline, Dates.'),
      step(3, 'Add Related Partners (optional)', '— Select partner institutions involved.'),
      step(4, 'Add Related Participants (optional)', '— Select participants involved.'),
      step(5, 'Add Remarks and click Save.', ''),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 9 — DOCUHUB
      // ═══════════════════════════════════════════════════════════════════
      h1('9   DocuHub'),
      spacer(),
      p('DocuHub is the document management centre. Upload, organise, download, and track all files related to partners and participants.'),
      spacer(),

      h2('Left Sidebar — Directories'),
      p('Documents are grouped into 9 folders:'),
      tbl(
        [{text:'Directory',w:40},{text:'Document Types Included',w:60}],
        [
          ['All Documents',          'Everything in the system'],
          ['MOUs & Agreements',      'MOU, MOA, Affiliation Agreement, Framework of Cooperation, etc.'],
          ['Narrative Reports',      'Narrative Report files'],
          ['Evaluations',            'Evaluation forms'],
          ['CHED Documents',         'CHED IAS Registration, R02 Report, IAS Linkage Registry'],
          ['Social Media Posts',     'Social Media Post evidence'],
          ['Evidence',               'Supporting evidence files'],
          ['Accomplishment Reports', 'Accomplishment Report documents'],
          ['Templates',              'Reusable template files'],
        ]
      ),
      spacer(),
      p('A Cloud Storage widget at the bottom shows how much of the 50 GB storage limit is used.'),
      spacer(),

      h2('The Document Table'),
      p('Key columns to know:'),
      bullet('Chain — shows whether a document is linked to a Partner only (blue), Participant only (amber), Both (green "Linked"), or neither.'),
      bullet('Link — a "View ↗" link opens the external file (e.g. from Google Drive).'),
      bullet('Actions — View, Edit, Download, and Delete buttons per row.'),
      spacer(),
      visual('Screenshot of the DocuHub table showing 3–4 rows with different Chain badge types (Linked, Partner, Participant). Annotate the Chain column badges and the directory sidebar.'),
      spacer(),

      h2('Uploading a Document'),
      step(1, 'Click Upload Document.', ''),
      step(2, 'Enter a Document Name*.', ''),
      step(3, 'Link to a Partner and/or Participant (optional)', '— use the searchable dropdowns.'),
      step(4, 'Select Type* and Status.', ''),
      step(5, 'Fill in School Year and Mobility.', ''),
      step(6, 'Paste an External Link', '(e.g. Google Drive URL) or drag and drop a file.'),
      step(7, 'Click Upload.', ''),
      spacer(),
      tip('If you link a document to both a Partner and a Participant, the Chain column will show the green "Linked" badge, making it easy to track cross-references.'),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 10 — REPORTS
      // ═══════════════════════════════════════════════════════════════════
      h1('10   Reports & Analytics'),
      spacer(),
      p('The Reports module provides live data analytics across every module. Click a tab to explore that module\'s statistics.'),
      spacer(),

      h2('Report Tabs'),
      tbl(
        [{text:'Tab',w:28},{text:'What it shows',w:72}],
        [
          ['Participation Trend', 'Line charts of participants per school year with year-over-year % change'],
          ['Partners',         'Region and status breakdown, expired partnerships list'],
          ['Participants',     'Mobility type breakdown, top programs, award qualifier count'],
          ['Events',           'Events by status, events per school year (filterable), event list table'],
          ['Memberships',      'Organisation type breakdown, expiring memberships alert table'],
          ['CHED',             'CHED activities by type and by status'],
        ]
      ),
      spacer(),

      h2('Participation Trend Tab'),
      p('This is the most important tab for monitoring participation over time. It shows:'),
      bullet('Year-over-year change cards — each shows total participants and the % increase/decrease vs the previous year (green ▲ or red ▼).'),
      bullet('Line chart — one line per mobility type (Outbound, Inbound, Faculty, Visitors) across school years.'),
      bullet('Total participation line chart — a single line where each dot is coloured green (increase) or red (decrease).'),
      bullet('Summary data table — all school years with full breakdown and YoY % column.'),
      spacer(),
      tip('Make sure participants have a School Year value entered for this chart to populate correctly.'),
      spacer(),
      visual('Screenshot of the Participation Trend tab showing the YoY change cards at the top and the multi-line chart below. Annotate the green and red change cards, the four lines on the chart, and the colour-coded dots on the total participation line.'),
      spacer(),

      h2('Events Tab'),
      p('The Events tab has an extra school year filter dropdown. Select a specific school year to see only events from that period, a filtered event list, and a stacked bar chart comparing completed/ongoing/upcoming/cancelled counts per year.'),
      spacer(),

      h2('Exporting Data'),
      p('Every tab (except Participation Trend) has an Export CSV button. Click it to download that module\'s data as a spreadsheet compatible with Excel and Google Sheets.'),
      spacer(),
      h2('Printing / Saving as PDF'),
      p('Click Print / Save PDF in the top right. Your browser\'s print dialog opens — choose "Save as PDF" to export a document copy.'),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 11 — GLOBAL MAP
      // ═══════════════════════════════════════════════════════════════════
      h1('11   Global Map'),
      spacer(),
      p('An interactive map for exploring partner institutions geographically.'),
      spacer(),

      h2('View Modes'),
      tbl(
        [{text:'View',w:20},{text:'Description',w:80}],
        [
          ['Globe', 'Full 3D interactive globe with animated arcs from SMU to each partner'],
          ['Grid',  'Card grid view of partners — same filter and search controls'],
        ]
      ),
      spacer(),

      h2('Scope Toggle'),
      p('Switch between International and National (Philippine partners only). National view zooms to the Philippines and shows island group filters (Luzon, Visayas, Mindanao).'),
      spacer(),

      h2('Globe Controls'),
      bullet('Click a partner pin or sidebar name to fly to that location and open the partner info panel.'),
      bullet('Click a continent button at the bottom to filter and highlight that continent\'s partners.'),
      bullet('The globe auto-rotates when idle and pauses when you hover.'),
      spacer(),

      h2('Partner Info Panel (Globe)'),
      p('Clicking a partner opens a 3-tab panel:'),
      bullet('Info — Contact details, agreement type tags, and areas of collaboration.'),
      bullet('Docs — All documents linked to this partner.'),
      bullet('People — All participants linked to this partner.'),
      spacer(),
      visual('Screenshot of the globe in international view with several partner pins visible and an arc line connecting to SMU. Annotate the pin colours (green/amber/red/blue), the animated arcs, and the continent buttons at the bottom.'),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 12 — ACTIVITY LOGS
      // ═══════════════════════════════════════════════════════════════════
      h1('12   Activity Logs'),
      spacer(),
      p('The Activity Logs page is a read-only audit trail. Every action in the system is logged here automatically — additions, edits, and deletions.'),
      spacer(),

      h2('Stat Cards'),
      tbl(
        [{text:'Card',w:40},{text:'What it shows',w:60}],
        [
          ['Actions Today',       'Total actions performed since midnight'],
          ['Partner / Doc Actions','Add/update actions on partners and documents'],
          ['Application Decisions','Approvals and rejections logged today'],
        ]
      ),
      spacer(),

      h2('The Feed'),
      p('Each log entry shows:'),
      bullet('A coloured icon indicating the category (e.g. green for approvals, red for rejections, blue for additions).'),
      bullet('The action and who performed it (e.g. "Partner Added by Admin").'),
      bullet('A description of the change.'),
      bullet('The related record name and how long ago it happened.'),
      spacer(),
      p('Filter the feed by category or search by keyword. Export all logs as CSV using the Export Audit Logs button.'),
      spacer(),
      warn('Activity Logs are read-only. They cannot be edited or deleted. They exist for accountability and record-keeping only.'),
      spacer(),

      pageBreak(),

      // ═══════════════════════════════════════════════════════════════════
      // SECTION 13 — QUICK REFERENCE
      // ═══════════════════════════════════════════════════════════════════
      h1('13   Quick Reference'),
      spacer(),

      h2('Search Keyboard Shortcuts'),
      tbl(
        [{text:'Key',w:35},{text:'Action',w:65}],
        [
          ['Enter  or  ,  (comma)', 'Commit the typed text as a search tag (pill)'],
          ['Backspace',             'Remove the last tag when the input is empty'],
          ['Click × on a tag',     'Remove just that search term'],
          ['Click × at the right', 'Clear all terms and reset the search'],
        ]
      ),
      spacer(),

      h2('Common Tasks at a Glance'),
      tbl(
        [{text:'I want to…',w:52},{text:'Go to…',w:48}],
        [
          ['Add a new partner institution',          'Partners → Add Partner'],
          ['Record a mobility participant',          'Participants → Add Participant'],
          ['Log a partnership renewal',              'Partners → click name → History icon → Partnership History'],
          ['Create an event',                        'Events → Add Event'],
          ['See events on a specific date',          'Events → Calendar view → click the date cell'],
          ['Add a membership to a network',          'Memberships → Add Membership'],
          ['Track a CHED submission',                'CHED Activities → Add Activity'],
          ['Upload a document',                      'DocuHub → Upload Document'],
          ['Review a pending application',          'Events or CHED Activities → click the record → Pending Applications section'],
          ['Export all participants as a CSV',       'Reports → Participants tab → Export CSV'],
          ['Check which agreements are expiring',   'Notification bell → Expiring tab'],
          ['See who made a specific change',        'Activity Logs → search by record name or person'],
        ]
      ),
      spacer(),

    ],
  }],
});

Packer.toBuffer(doc).then(buf => {
  const out = path.join(__dirname, 'SMUnite_User_Manual.docx');
  fs.writeFileSync(out, buf);
  console.log('SUCCESS:', out, `(${Math.round(buf.length/1024)} KB)`);
}).catch(err => { console.error('ERROR:', err.message); process.exit(1); });
