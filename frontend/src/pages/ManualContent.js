// All 12 parts of the SMUnite User Manual v5.
// Each part has an id, title, and pages array.
// Each page has an id, title, and content (array of blocks).
// Block types: 'heading', 'paragraph', 'tip', 'note', 'info', 'warning',
//              'table', 'steps', 'figure', 'list'

export const MANUAL_PARTS = [
  {
    id: 'p1',
    title: '1  Getting Started',
    pages: [
      {
        id: 'p1-1',
        title: 'Logging In',
        content: [
          { type: 'paragraph', text: 'Open the system in your browser. Enter your credentials on the Login page.' },
          { type: 'figure', caption: 'Login Screen — enter your email and password, then click Sign In', src: '/SMUnite_User_Manual/p1page1.jpg' },
          {
            type: 'steps',
            items: [
              { step: 1, text: 'Enter your email address — use your registered SMU account credentials.' },
              { step: 2, text: 'Enter your password.' },
              { step: 3, text: 'Click Sign In to Dashboard — you go directly to the Dashboard.' },
            ],
          },
          { type: 'tip', text: 'Forgot your password? Contact your system administrator for a reset.' },
        ],
      },
      {
        id: 'p1-2',
        title: 'The Interface',
        content: [
          { type: 'paragraph', text: 'The screen has three main areas:' },
          { type: 'figure', caption: 'Application Layout — ① Sidebar (left), ② Top Bar (top), ③ Main Content (centre)', src: '/SMUnite_User_Manual/p1page2.jpg' },
          {
            type: 'table',
            headers: ['Area', 'Location', 'Purpose'],
            rows: [
              ['① Sidebar', 'Left', 'Navigate between all modules'],
              ['② Top Bar', 'Top', 'Notifications, page title, and your user info'],
              ['③ Main Area', 'Centre', 'Content of whichever module is currently active'],
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'p2',
    title: '2  Navigation',
    pages: [
      {
        id: 'p2-1',
        title: 'The Sidebar',
        content: [
          { type: 'figure', caption: 'Sidebar navigation — click any item to open that module', src: '/SMUnite_User_Manual/p2page1.jpg' },
          { type: 'paragraph', text: 'Click any item to open that module. The active page turns to the brand colour.' },
          {
            type: 'table',
            headers: ['Sidebar Item', 'What It Does'],
            rows: [
              ['Dashboard', 'Stats overview, live globe, and recent activity'],
              ['Global Map', '3D interactive globe showing all partner locations worldwide'],
              ['Partners', 'Manage all academic partner institutions'],
              ['Partner History', 'View and log partnership renewal timelines per partner'],
              ['Participants', 'Track students and faculty in mobility programs'],
              ['Events', 'Manage events with card view and calendar view'],
              ['CHED Activities', 'Track CHED submissions and compliance activities'],
              ['Memberships', "SMU's memberships in international networks"],
              ['DocuHub', 'Upload, organise, and manage documents'],
              ['Activity Logs', 'Read-only audit trail of every system action'],
              ['Reports', 'Live analytics, charts, and CSV data exports'],
            ],
          },
        ],
      },
      {
        id: 'p2-2',
        title: 'The Notification Bell',
        content: [
          { type: 'paragraph', text: 'Click the bell icon (top right) to open the panel. A red number badge shows total alerts.' },
          { type: 'figure', caption: 'Notification Panel — Events tab with live countdown timers, group labels, and tab badges', src: '/SMUnite_User_Manual/p2page2.jpg' },
          {
            type: 'table',
            headers: ['Tab', 'What It Alerts You About', 'Threshold'],
            rows: [
              ['Events', 'Events starting or ending soon', 'Start ≤7 days / End ≤3 days'],
              ['Expired', 'Partner agreements past expiry', 'Any expired agreement'],
              ['Expiring', 'Partner agreements expiring soon', 'Within 90 days'],
              ['Members', 'Memberships expiring soon', 'Within 90 days'],
              ['Applications', 'Pending public application forms', 'Any unreviewed submission'],
            ],
          },
          { type: 'tip', text: 'Notifications refresh every 5 minutes automatically. Clicking any item navigates directly to the relevant module.' },
        ],
      },
    ],
  },
  {
    id: 'p3',
    title: '3  Global Map',
    pages: [
      {
        id: 'p3-1',
        title: 'Main Controls',
        content: [
          { type: 'paragraph', text: 'The Global Map displays all partner institutions on an interactive 3D globe. Use it to explore SMU\'s geographic partnerships and access partner information directly from the map.' },
          { type: 'figure', caption: 'Global Map — International view with partner pins, animated arcs from SMU, continent buttons, and scope/view toggles', src: '/SMUnite_User_Manual/p3page1.jpg' },
          {
            type: 'table',
            headers: ['Control', 'What it does'],
            rows: [
              ['International / National toggle', 'Switch between worldwide partners and Philippine-only partners'],
              ['Globe / Grid toggle', 'Switch between the 3D globe and a flat card grid view'],
              ['Region filter', 'Filter by Asia, Europe, Americas, Africa, or Oceania'],
              ['Status filter', 'Show only Active, Pending, or Expired partners'],
              ['Sidebar list', 'Click any institution name to fly the globe to that location'],
              ['Continent buttons (bottom)', 'Click to highlight all countries in that continent and see partners there'],
            ],
          },
        ],
      },
      {
        id: 'p3-2',
        title: 'Reading the Globe',
        content: [
          {
            type: 'list',
            items: [
              'Green pin — Active agreement',
              'Amber pin — Pending agreement',
              'Red pin — Expired agreement',
              'Blue pin (larger) — Saint Mary\'s University (SMU home location)',
            ],
          },
          { type: 'paragraph', text: 'Animated arcs connect SMU to every partner, colour-coded by status. The globe auto-rotates when idle.' },
          { type: 'tip', text: 'Partners without coordinates will not appear as pins. Add a Google Maps link when creating or editing a partner record.' },
        ],
      },
      {
        id: 'p3-3',
        title: 'Opening a Partner from the Map',
        content: [
          { type: 'figure', caption: 'Partner info panel — 3 tabs: Info, Docs, People; opens when you click a pin or sidebar name', src: '/SMUnite_User_Manual/p3page3.jpg' },
          {
            type: 'steps',
            items: [
              { step: 1, text: 'Click a partner pin or name in the sidebar — the globe flies to that location and the info panel opens.' },
              { step: 2, text: 'Read the Info tab — contact details, agreement types, and collaboration areas.' },
              { step: 3, text: 'Click Docs — all documents linked to this partner.' },
              { step: 4, text: 'Click People — all participants linked to this partner.' },
              { step: 5, text: 'Click × to close — the globe returns to its default position.' },
            ],
          },
        ],
      },
      {
        id: 'p3-4',
        title: 'National View & Grid View',
        content: [
          { type: 'heading', text: 'Continent Buttons' },
          { type: 'paragraph', text: 'The buttons at the bottom (Asia, Europe, Americas, Africa, Oceania) filter by continent. Click once to highlight and show a panel of partners in that region. Click again to remove the highlight.' },
          { type: 'heading', text: 'National View — Philippines' },
          { type: 'figure', caption: 'National View — island groups (Luzon/Visayas/Mindanao) with partner counts and colour highlights', src: '/SMUnite_User_Manual/p3page2.jpg' },
          {
            type: 'list',
            items: [
              'Toggle to National to zoom into the Philippines and see only Philippine partner institutions.',
              'Luzon (blue-purple), Visayas (green), Mindanao (amber) — click an island group to highlight it.',
              "SMU's location (Bayombong, Nueva Vizcaya, Luzon) is always shown as the blue pin.",
            ],
          },
          { type: 'heading', text: 'Grid View' },
          { type: 'paragraph', text: 'Click the Grid button to switch to a card layout showing institution name, status, country, region, agreement types, expiry, and participant count. Clicking a card opens the same 3-tab info panel.' },
        ],
      },
    ],
  },
  {
    id: 'p4',
    title: '4  Partners',
    pages: [
      {
        id: 'p4-1',
        title: 'The Partners Table',
        content: [
          { type: 'paragraph', text: "The Partners module is the central registry of all institutions with whom SMU has agreements or collaborations." },
          { type: 'figure', caption: 'Partners Table — clickable institution names, colour-coded status badges, multi-term search pills, expired rows faded', src: '/SMUnite_User_Manual/p4page1.jpg' },
          {
            type: 'table',
            headers: ['Column', 'What it shows'],
            rows: [
              ['Institution Name', 'Clickable — opens the full detail panel'],
              ['Country / Region', 'Country name and regional classification'],
              ['Documents', 'Agreement type tags — first visible, "+N more" for overflow'],
              ['Areas', 'Areas of collaboration — first visible'],
              ['Status', 'Badge: Active / Pending / Expired / No Agreement / No Activity'],
              ['Expiry Date', 'Date the current agreement expires'],
              ['Expiry', 'Turns red when 30 days or fewer remain'],
              ['People', 'Linked participant count — click to view them directly'],
              ['Contact Person', 'All contact person name pills'],
              ['Website', 'Shortened link to the institution website'],
            ],
          },
        ],
      },
      {
        id: 'p4-2',
        title: 'Multi-Term Search',
        content: [
          { type: 'figure', caption: 'Multi-term search — pill tags, OR logic, clear button', src: '/SMUnite_User_Manual/p4page2.jpg' },
          { type: 'paragraph', text: 'The search bar lets you find two or more institutions simultaneously:' },
          {
            type: 'steps',
            items: [
              { step: 1, text: 'Type a name in the search bar.' },
              { step: 2, text: 'Press Enter or comma — the text becomes a pill tag.' },
              { step: 3, text: 'Type another name and press Enter — add as many terms as needed.' },
              { step: 4, text: 'Results show any row matching at least one tag (OR logic).' },
              { step: 5, text: 'Click × on a tag to remove it, or the clear button to reset all.' },
            ],
          },
          { type: 'info', text: 'Example: searching "Thailand" + "Philippines" returns institutions from either country.' },
        ],
      },
      {
        id: 'p4-3',
        title: 'Opening a Partner Record',
        content: [
          { type: 'figure', caption: 'Partner Detail Panel — History, Edit, Delete buttons in header; three content tabs at the bottom', src: '/SMUnite_User_Manual/p4page3.jpg' },
          {
            type: 'list',
            items: [
              'History icon — opens the Partnership History renewal timeline.',
              'Edit icon — opens the edit form.',
              'Delete icon — permanently removes the record after confirmation.',
            ],
          },
          { type: 'paragraph', text: 'The tabbed section at the bottom shows: Participants, Events, and CHED Activities linked to this partner.' },
        ],
      },
      {
        id: 'p4-4',
        title: 'Adding a Partner',
        content: [
          {
            type: 'steps',
            items: [
              { step: 1, text: 'Basic Information — Institution Name*, Website, Country*, Region*, Status, School Year, agreement dates.' },
              { step: 2, text: 'Documents & Agreements — Document types, title, areas of collaboration, discipline, nature of cooperation.' },
              { step: 3, text: 'Contact & Compliance — Contact persons (add multiple), CHED IAS date, and location.' },
              { step: 4, text: 'Location & Notes — Notes and a National Partner checkbox for Philippine institutions.' },
            ],
          },
          { type: 'note', text: 'Required: Institution Name and Country. Everything else is optional.' },
        ],
      },
      {
        id: 'p4-5',
        title: 'Partnership History',
        content: [
          { type: 'figure', caption: 'Partnership History — blue dot = Active, red dot = Expired; year filter top-right', src: '/SMUnite_User_Manual/p4page4.jpg' },
          { type: 'paragraph', text: 'Click the History icon in the partner detail panel. Click Partnership History to log a new entry:' },
          {
            type: 'list',
            items: [
              'Title of Agreement — name of the document being renewed.',
              'Status — Active, Pending, Expired, No Agreement, or No Activity.',
              'Date Signed and Expiration Date.',
              'Record Date — use this to log past history under its original date.',
              'Notes — any additional context.',
            ],
          },
          { type: 'tip', text: "Saving a renewal automatically updates the partner's live Status and Expiration Date in the main table." },
        ],
      },
    ],
  },
  {
    id: 'p5',
    title: '5  Participants',
    pages: [
      {
        id: 'p5-1',
        title: 'Overview & Name Format',
        content: [
          { type: 'paragraph', text: 'Tracks all students and faculty involved in international mobility activities.' },
          { type: 'figure', caption: 'Participants Table — formal names (Last, First Middle), mobility badges, green compliance indicators', src: '/SMUnite_User_Manual/p5page1.jpg' },
          { type: 'heading', text: 'Name Format' },
          { type: 'paragraph', text: 'Names are displayed formally: Santos, Maria Clara Jr. (Last Name, First Name Middle Name Suffix)' },
          { type: 'heading', text: 'Mobility Type Badges' },
          {
            type: 'table',
            headers: ['Badge', 'Full Label'],
            rows: [
              ['Outbound', 'Outbound Filipino Students'],
              ['Inbound', 'Inbound Foreign Students'],
              ['Faculty', 'IZN Involvement of Faculty'],
              ['Visitor', 'Foreign Visitors'],
            ],
          },
        ],
      },
      {
        id: 'p5-2',
        title: 'Compliance Column',
        content: [
          { type: 'figure', caption: 'Compliance badges — green = submitted, grey = pending', src: '/SMUnite_User_Manual/p5page2.jpg' },
          { type: 'paragraph', text: 'Green badge = document submitted. Grey = not yet submitted.' },
          {
            type: 'table',
            headers: ['Badge', 'Document'],
            rows: [
              ['NR', 'Narrative Report'],
              ['Eval', 'Evaluation'],
              ['SM', 'Social Media Post/Checklist'],
              ['IAS', 'CHED IAS Registration'],
              ['R02', 'CHED R02 Submission'],
              ['End', 'CHED Endorsement'],
            ],
          },
        ],
      },
      {
        id: 'p5-3',
        title: 'Adding a Participant',
        content: [
          { type: 'paragraph', text: 'Click a participant\'s name to open their 4-tab detail panel: Info, Events, CHED Activities, Documents.' },
          { type: 'heading', text: 'Adding a Participant' },
          {
            type: 'steps',
            items: [
              { step: 1, text: 'Participant Identity — First Name*, Middle Name, Last Name*, Suffix (Jr./Sr./II/III/IV), course, school, year.' },
              { step: 2, text: 'Activity & Partner — Mobility type, program name*, activity details, partner institution, dates.' },
              { step: 3, text: 'Awards & Status — Awards, IZN award, Global Mobility Qualifier checkbox, application status, notes.' },
              { step: 4, text: 'Compliance — Tick all submitted documents.' },
            ],
          },
          { type: 'tip', text: 'A Full Name Preview updates live as you type.' },
        ],
      },
    ],
  },
  {
    id: 'p6',
    title: '6  Events',
    pages: [
      {
        id: 'p6-1',
        title: 'Card View & Live Countdown',
        content: [
          { type: 'figure', caption: 'Event Cards — brand-colour countdown strip (Upcoming) vs green strip (Ongoing); updates every second', src: '/SMUnite_User_Manual/p6page1.jpg' },
          {
            type: 'list',
            items: [
              'Brand-colour countdown — time remaining until the event starts (Upcoming events).',
              'Green countdown — time remaining until the event ends (Ongoing events).',
              'The timer updates every second automatically.',
            ],
          },
        ],
      },
      {
        id: 'p6-2',
        title: 'Calendar View',
        content: [
          { type: 'figure', caption: 'Calendar View — coloured bars span date ranges; click a date cell to open a day pop-up listing events', src: '/SMUnite_User_Manual/p6page2.jpg' },
          {
            type: 'list',
            items: [
              'Brand-colour bar — Upcoming.  Green — Ongoing.  Grey — Completed.  Red — Cancelled.',
              'Click any date cell to open a pop-up listing events on that day.',
              'Click an event bar or pop-up item to open the full event details.',
            ],
          },
          { type: 'tip', text: 'Use the Today button to jump back to the current month.' },
        ],
      },
      {
        id: 'p6-3',
        title: 'Adding an Event',
        content: [
          { type: 'figure', caption: 'Add Event form — 4 steps: Basic Info, Collaborators, Participants, Notes', src: '/SMUnite_User_Manual/p6page3.jpg' },
          {
            type: 'steps',
            items: [
              { step: 1, text: 'Click Add Event.' },
              { step: 2, text: 'Basic Information — Event Name*, Description, Venue, Start Date*, End Date, Status.' },
              { step: 3, text: 'Collaborators (optional) — Select partner institutions and assign roles (e.g. Co-organiser).' },
              { step: 4, text: 'Participants (optional) — Select participants and assign roles (e.g. Delegate).' },
              { step: 5, text: 'Notes then Create Event.' },
            ],
          },
        ],
      },
      {
        id: 'p6-4',
        title: 'Pending Applications',
        content: [
          { type: 'paragraph', text: 'If someone submits a public application for an event, it appears in the Pending Applications section of the detail panel. Accept (green check), Reject (red X), or Delete each submission.' },
          { type: 'info', text: 'Accepting an application automatically adds the person to the event\'s participant list.' },
        ],
      },
    ],
  },
  {
    id: 'p7',
    title: '7  Memberships',
    pages: [
      {
        id: 'p7-1',
        title: 'Overview',
        content: [
          { type: 'paragraph', text: "Tracks all international networks and organisations SMU is a member of — such as AUN, SEAMEO, and CHED consortia." },
          { type: 'figure', caption: 'Membership Cards — left accent bar colour = status; amber expiry warning near end date', src: '/SMUnite_User_Manual/p7page1.jpg' },
          {
            type: 'table',
            headers: ['Left Bar', 'Status'],
            rows: [
              ['Green', 'Active'],
              ['Grey', 'Inactive'],
              ['Amber', 'Pending'],
              ['Red', 'Expired'],
            ],
          },
        ],
      },
      {
        id: 'p7-2',
        title: 'Adding a Membership',
        content: [
          {
            type: 'steps',
            items: [
              { step: 1, text: 'Organization — name, acronym, type, website.' },
              { step: 2, text: 'Membership Details — type, status, date joined, expiry, annual fee.' },
              { step: 3, text: 'SMU Focal Person — name, email, phone, social/messenger link.' },
              { step: 4, text: 'Benefits & Notes — what SMU gains and any additional notes.' },
            ],
          },
          { type: 'note', text: 'Memberships expiring within 90 days appear in the notification bell (Members tab).' },
        ],
      },
    ],
  },
  {
    id: 'p8',
    title: '8  CHED Activities',
    pages: [
      {
        id: 'p8-1',
        title: 'Overview',
        content: [
          { type: 'paragraph', text: 'Tracks all submissions and compliance activities related to the Commission on Higher Education (CHED).' },
          { type: 'figure', caption: 'CHED Cards — coloured top strip = status; red deadline warning when within 14 days', src: '/SMUnite_User_Manual/p8page1.jpg' },
          {
            type: 'table',
            headers: ['Status', 'Meaning'],
            rows: [
              ['Pending', 'Not yet submitted'],
              ['Submitted', 'Sent to CHED, awaiting response'],
              ['Approved', 'Cleared by CHED'],
              ['For Revision', 'Returned for corrections'],
              ['Rejected', 'Not accepted by CHED'],
            ],
          },
          { type: 'note', text: 'Deadlines within 14 days are highlighted in red. Review Pending cards regularly.' },
        ],
      },
      {
        id: 'p8-2',
        title: 'Adding a CHED Activity',
        content: [
          { type: 'figure', caption: 'Add CHED Activity form — activity info, related partners and participants', src: '/SMUnite_User_Manual/p8page2.jpg' },
          {
            type: 'steps',
            items: [
              { step: 1, text: 'Click Add Activity.' },
              { step: 2, text: 'Activity Information — Name*, Type, Status, School Year, Implementing Unit, Reference Number, dates.' },
              { step: 3, text: 'Related Partners (optional) — Select linked partner institutions.' },
              { step: 4, text: 'Related Participants (optional) — Select linked participants.' },
              { step: 5, text: 'Remarks then Save.' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'p9',
    title: '9  DocuHub',
    pages: [
      {
        id: 'p9-1',
        title: 'Overview & Directory',
        content: [
          { type: 'paragraph', text: 'DocuHub is the document management centre — upload, organise, view, and download all files.' },
          { type: 'figure', caption: 'DocuHub — 9-folder directory sidebar, Chain badge column, Cloud Storage widget', src: '/SMUnite_User_Manual/p9page1.jpg' },
          { type: 'heading', text: 'Directory Sidebar' },
          { type: 'paragraph', text: 'Nine folders organise documents by type. A Cloud Storage widget at the bottom shows usage (out of 50 GB).' },
          { type: 'heading', text: 'The Chain Column' },
          {
            type: 'table',
            headers: ['Badge', 'Meaning'],
            rows: [
              ['Linked', 'Linked to both a Partner and a Participant'],
              ['Partner', 'Linked to a Partner only'],
              ['Participant', 'Linked to a Participant only'],
              ['—', 'Not linked to any record'],
            ],
          },
        ],
      },
      {
        id: 'p9-2',
        title: 'Uploading a Document',
        content: [
          { type: 'figure', caption: 'Upload Document form — name, links, type, file or URL', src: '/SMUnite_User_Manual/p9page2.jpg' },
          {
            type: 'steps',
            items: [
              { step: 1, text: 'Click Upload Document.' },
              { step: 2, text: 'Enter Document Name*.' },
              { step: 3, text: 'Link a Partner and/or Participant (optional) — use the searchable dropdowns.' },
              { step: 4, text: 'Select Type* and Status.' },
              { step: 5, text: 'Fill in School Year and Mobility.' },
              { step: 6, text: 'Paste an external link or drag-and-drop a file (e.g. a Google Drive URL).' },
              { step: 7, text: 'Click Upload.' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'p10',
    title: '10  Reports & Analytics',
    pages: [
      {
        id: 'p10-1',
        title: 'Overview',
        content: [
          { type: 'paragraph', text: 'Live data analytics across every module — click a tab to explore that area.' },
          { type: 'figure', caption: 'Reports — Enrollment Trend tab: YoY change cards (green up, red down) and multi-line chart', src: '/SMUnite_User_Manual/p10page1.jpg' },
          {
            type: 'table',
            headers: ['Tab', 'What it shows'],
            rows: [
              ['Enrollment Trend', 'YoY change cards + line chart by mobility type + total enrollment line'],
              ['Partners', 'Region and status breakdown; expired partnerships list'],
              ['Participants', 'Mobility type breakdown; top programs; award qualifier count'],
              ['Events', 'Events by status; per-school-year stacked bar; filterable event list'],
              ['Memberships', 'Organisation type breakdown; expiring memberships table'],
              ['CHED', 'Activity type and status breakdowns'],
            ],
          },
        ],
      },
      {
        id: 'p10-2',
        title: 'Enrollment Trend',
        content: [
          { type: 'figure', caption: 'Enrollment Trend — YoY change cards and multi-line mobility chart', src: '/SMUnite_User_Manual/p10page2.jpg' },
          {
            type: 'list',
            items: [
              'Change cards — green ▲ = increase, red ▼ = decrease vs the previous year.',
              'Multi-line chart — one line per mobility type (Outbound, Inbound, Faculty, Visitors).',
              'Total enrollment line — each dot coloured green (up) or red (down) by YoY direction.',
            ],
          },
          { type: 'tip', text: 'Participants must have a School Year value entered for this chart to populate.' },
        ],
      },
      {
        id: 'p10-3',
        title: 'Exporting & Printing',
        content: [
          {
            type: 'list',
            items: [
              "Export CSV — downloads the active tab's data as a spreadsheet (Excel / Google Sheets compatible).",
              'Print / Save PDF — opens the browser print dialog; choose "Save as PDF" for a document copy.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'p11',
    title: '11  Activity Logs',
    pages: [
      {
        id: 'p11-1',
        title: 'Overview',
        content: [
          { type: 'paragraph', text: 'A read-only audit trail. Every addition, edit, and deletion is logged here automatically.' },
          { type: 'figure', caption: 'Activity Logs Feed — brand-colour icon = add, green = approve, red = expire; relative timestamps', src: '/SMUnite_User_Manual/p11page1.jpg' },
          {
            type: 'table',
            headers: ['Icon Colour', 'Category'],
            rows: [
              ['Brand colour', 'Partner Added, Document Upload'],
              ['Green', 'Application Approved, MOU Signed'],
              ['Red', 'Application Rejected, MOU Expired'],
              ['Amber', 'Renewal Pending'],
              ['Grey', 'Partner Updated, User Action'],
            ],
          },
          { type: 'paragraph', text: 'Filter by category or search by keyword. Export all logs using the Export Audit Logs button.' },
          { type: 'note', text: 'Activity Logs are read-only and cannot be deleted. They exist for accountability only.' },
        ],
      },
    ],
  },
  {
    id: 'p12',
    title: '12  Quick Reference',
    pages: [
      {
        id: 'p12-1',
        title: 'Search Keyboard Shortcuts',
        content: [
          { type: 'figure', caption: 'Search bar with pill tags and keyboard shortcuts', src: '/SMUnite_User_Manual/p12page1.jpg' },
          {
            type: 'table',
            headers: ['Key', 'Action'],
            rows: [
              ['Enter  or  , (comma)', 'Commit typed text as a search tag (pill)'],
              ['Backspace', 'Remove the last tag when input is empty'],
              ['Click × on a tag', 'Remove that specific search term'],
              ['Click × (far right)', 'Clear all terms and reset the search'],
            ],
          },
        ],
      },
      {
        id: 'p12-2',
        title: 'Common Tasks at a Glance',
        content: [
          { type: 'figure', caption: 'Quick reference — common tasks and where to find them', src: '/SMUnite_User_Manual/p12page2.jpg' },
          {
            type: 'table',
            headers: ['I want to…', 'Go to…'],
            rows: [
              ['Add a new partner', 'Partners → Add Partner'],
              ['Record a mobility participant', 'Participants → Add Participant'],
              ['Log a partnership renewal', 'Partners → click name → History icon → Partnership History'],
              ['See all partners on a map', 'Global Map → International scope'],
              ['Find Philippine partners', 'Global Map → National scope'],
              ['Create an event', 'Events → Add Event'],
              ['View events on a specific date', 'Events → Calendar view → click the date cell'],
              ['Add a membership', 'Memberships → Add Membership'],
              ['Track a CHED submission', 'CHED Activities → Add Activity'],
              ['Upload a document', 'DocuHub → Upload Document'],
              ['Review a pending application', 'Events or CHED Activities → click record → Pending Applications'],
              ['Export data as CSV', 'Reports → select tab → Export CSV'],
              ['Check expiring agreements', 'Notification bell → Expiring tab'],
              ['See who changed a record', 'Activity Logs → search by record or person name'],
            ],
          },
        ],
      },
    ],
  },
];
