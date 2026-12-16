"""
SMUnite User Manual - Word document generator
Run: python generate_manual.py
Output: SMUnite_User_Manual.docx  (same folder)
"""

from docx import Document
from docx.shared import Pt, RGBColor, Inches, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
import copy

# ── colour palette ──────────────────────────────────────────────────────────────
BRAND   = RGBColor(0x29, 0x29, 0x74)   # SMU dark-blue
GOLD    = RGBColor(0xf5, 0x9e, 0x0b)
WHITE   = RGBColor(0xFF, 0xFF, 0xFF)
GREY    = RGBColor(0x6B, 0x72, 0x80)
LIGHT   = RGBColor(0xF3, 0xF4, 0xF6)
BLACK   = RGBColor(0x11, 0x18, 0x27)

# ── helpers ──────────────────────────────────────────────────────────────────────
def shade_cell(cell, hex_color: str):
    """Fill a table cell with a solid background colour (hex without #)."""
    tc   = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd  = OxmlElement('w:shd')
    shd.set(qn('w:val'),   'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'),  hex_color)
    tcPr.append(shd)

def set_cell_border(cell, **kwargs):
    """Add borders to a table cell. kwargs: top/bottom/left/right = hex colour."""
    tc   = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcBorders = OxmlElement('w:tcBorders')
    for edge, color in kwargs.items():
        side = OxmlElement(f'w:{edge}')
        side.set(qn('w:val'),   'single')
        side.set(qn('w:sz'),    '4')
        side.set(qn('w:space'), '0')
        side.set(qn('w:color'), color)
        tcBorders.append(side)
    tcPr.append(tcBorders)

def add_hr(doc, color='292974'):
    """Insert a thin horizontal rule paragraph."""
    p  = doc.add_paragraph()
    pPr = p._p.get_or_add_pPr()
    pb  = OxmlElement('w:pBdr')
    bot = OxmlElement('w:bottom')
    bot.set(qn('w:val'),   'single')
    bot.set(qn('w:sz'),    '4')
    bot.set(qn('w:space'), '1')
    bot.set(qn('w:color'), color)
    pb.append(bot)
    pPr.append(pb)
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after  = Pt(4)
    return p

def heading(doc, text, level, color=BRAND):
    p = doc.add_heading(text, level=level)
    for run in p.runs:
        run.font.color.rgb = color
    p.paragraph_format.space_before = Pt(14 if level == 1 else 8)
    p.paragraph_format.space_after  = Pt(4)
    return p

def body(doc, text, bold=False, indent=0):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent   = Inches(indent)
    p.paragraph_format.space_before  = Pt(2)
    p.paragraph_format.space_after   = Pt(4)
    run = p.add_run(text)
    run.font.size  = Pt(10.5)
    run.font.bold  = bold
    run.font.color.rgb = BLACK
    return p

def step_list(doc, steps):
    for i, step in enumerate(steps, 1):
        p = doc.add_paragraph(style='List Number')
        p.paragraph_format.left_indent  = Inches(0.25)
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after  = Pt(3)
        run = p.add_run(step)
        run.font.size = Pt(10.5)
        run.font.color.rgb = BLACK

def bullet_list(doc, items, indent=0.25):
    for item in items:
        p = doc.add_paragraph(style='List Bullet')
        p.paragraph_format.left_indent  = Inches(indent)
        p.paragraph_format.space_before = Pt(1)
        p.paragraph_format.space_after  = Pt(2)
        run = p.add_run(item)
        run.font.size = Pt(10.5)
        run.font.color.rgb = BLACK

def visual_placeholder(doc, caption: str, height_cm=5.5):
    """Insert a shaded box with a caption where a screenshot should go."""
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.cell(0, 0)
    shade_cell(cell, 'E8ECF8')
    set_cell_border(cell, top='292974', bottom='292974', left='292974', right='292974')
    cell.width = Inches(5.8)

    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(60)
    p.paragraph_format.space_after  = Pt(60)

    run = p.add_run(f'📷  INSERT SCREENSHOT HERE')
    run.font.bold  = True
    run.font.size  = Pt(11)
    run.font.color.rgb = BRAND

    # caption line
    cap_p = doc.add_paragraph()
    cap_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap_p.paragraph_format.space_before = Pt(2)
    cap_p.paragraph_format.space_after  = Pt(10)
    cap_run = cap_p.add_run(f'Figure - {caption}')
    cap_run.font.italic = True
    cap_run.font.size   = Pt(9)
    cap_run.font.color.rgb = GREY

def note_box(doc, text):
    """Shaded note / tip block."""
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.LEFT
    cell = tbl.cell(0, 0)
    shade_cell(cell, 'FEF9C3')
    set_cell_border(cell, left='F59E0B', top='F59E0B', bottom='F59E0B', right='F59E0B')
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after  = Pt(4)
    run = p.add_run(f'💡  {text}')
    run.font.size = Pt(10)
    run.font.color.rgb = RGBColor(0x92, 0x40, 0x0E)
    doc.add_paragraph().paragraph_format.space_after = Pt(6)

def warning_box(doc, text):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.LEFT
    cell = tbl.cell(0, 0)
    shade_cell(cell, 'FEE2E2')
    set_cell_border(cell, left='DC2626', top='DC2626', bottom='DC2626', right='DC2626')
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after  = Pt(4)
    run = p.add_run(f'⚠️  {text}')
    run.font.size = Pt(10)
    run.font.color.rgb = RGBColor(0xDC, 0x26, 0x26)
    doc.add_paragraph().paragraph_format.space_after = Pt(6)

def section_banner(doc, number: str, title: str):
    """Full-width shaded banner for major section."""
    tbl = doc.add_table(rows=1, cols=2)
    tbl.alignment = WD_TABLE_ALIGNMENT.LEFT
    num_cell   = tbl.cell(0, 0)
    title_cell = tbl.cell(0, 1)
    shade_cell(num_cell,   '292974')
    shade_cell(title_cell, '292974')
    num_cell.width   = Inches(0.55)
    title_cell.width = Inches(5.45)
    np = num_cell.paragraphs[0]
    np.alignment = WD_ALIGN_PARAGRAPH.CENTER
    nr = np.add_run(number)
    nr.font.bold = True; nr.font.size = Pt(13); nr.font.color.rgb = WHITE
    tp = title_cell.paragraphs[0]
    tr = tp.add_run(title)
    tr.font.bold = True; tr.font.size = Pt(13); tr.font.color.rgb = WHITE
    doc.add_paragraph().paragraph_format.space_after = Pt(4)

def quick_ref_table(doc, rows_data, headers):
    """Generic 2-column quick-reference table."""
    tbl = doc.add_table(rows=1, cols=len(headers))
    tbl.style = 'Table Grid'
    hdr_cells = tbl.rows[0].cells
    for i, h in enumerate(headers):
        shade_cell(hdr_cells[i], '292974')
        p = hdr_cells[i].paragraphs[0]
        r = p.add_run(h)
        r.font.bold = True; r.font.size = Pt(10); r.font.color.rgb = WHITE
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER

    for row in rows_data:
        cells = tbl.add_row().cells
        for i, val in enumerate(row):
            p = cells[i].paragraphs[0]
            r = p.add_run(val)
            r.font.size = Pt(10)
    doc.add_paragraph().paragraph_format.space_after = Pt(6)

# ════════════════════════════════════════════════════════════════════════════════
#  DOCUMENT BUILD
# ════════════════════════════════════════════════════════════════════════════════
doc = Document()

# --- page margins ---
for section in doc.sections:
    section.top_margin    = Cm(2.0)
    section.bottom_margin = Cm(2.0)
    section.left_margin   = Cm(2.5)
    section.right_margin  = Cm(2.5)

# ── COVER PAGE ───────────────────────────────────────────────────────────────────
cover = doc.add_paragraph()
cover.alignment = WD_ALIGN_PARAGRAPH.CENTER
cover.paragraph_format.space_before = Pt(72)
cover.paragraph_format.space_after  = Pt(0)
r = cover.add_run('SMUnite')
r.font.size = Pt(40); r.font.bold = True; r.font.color.rgb = BRAND

sub = doc.add_paragraph()
sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
sub.paragraph_format.space_before = Pt(4)
r2 = sub.add_run('International Affairs Management System')
r2.font.size = Pt(14); r2.font.color.rgb = GREY

doc.add_paragraph()

visual_placeholder(doc, 'SMUnite Application - Full-screen overview')

doc.add_paragraph()

manual_title = doc.add_paragraph()
manual_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
rt = manual_title.add_run('USER MANUAL')
rt.font.size = Pt(22); rt.font.bold = True; rt.font.color.rgb = BRAND

ver = doc.add_paragraph()
ver.alignment = WD_ALIGN_PARAGRAPH.CENTER
rv = ver.add_run("Version 1.0  |  Saint Mary's University - Office of International Affairs")
rv.font.size = Pt(10); rv.font.color.rgb = GREY

doc.add_page_break()

# ── TABLE OF CONTENTS (manual) ───────────────────────────────────────────────────
heading(doc, 'Table of Contents', 1)
toc_items = [
    ('1',  'Getting Started'),
    ('2',  'Navigation'),
    ('3',  'Dashboard'),
    ('4',  'Global Map'),
    ('5',  'International Partners'),
    ('6',  'Global Mobility Participants'),
    ('7',  'Global Mobility Activities'),
    ('8',  'International Memberships'),
    ('9',  'CHED Activities'),
    ('10', 'Public Application Form'),
    ('11', 'Data Hub (DocuHub)'),
    ('12', 'IZN Data Analytics'),
    ('13', 'Activity Logs'),
    ('14', 'User Manual & Tutorial'),
    ('15', 'Quick Reference'),
]
tbl = doc.add_table(rows=0, cols=2)
for num, title in toc_items:
    row = tbl.add_row().cells
    r0  = row[0].paragraphs[0].add_run(f'Section {num}')
    r0.font.bold = True; r0.font.size = Pt(10.5); r0.font.color.rgb = BRAND
    r1  = row[1].paragraphs[0].add_run(title)
    r1.font.size = Pt(10.5)
doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 1 - GETTING STARTED
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '1', 'Getting Started')

heading(doc, '1.1  What is SMUnite?', 2)
body(doc,
    'SMUnite is Saint Mary University\'s centralized web application for managing international '
    'partnerships, global mobility activities, memberships, documents, and analytics. '
    'It is designed for use by IO staff and administrators.')

heading(doc, '1.2  Logging In', 2)
body(doc, 'Follow these steps to sign in to SMUnite:')
step_list(doc, [
    'Open your web browser and navigate to the SMUnite URL provided by your administrator.',
    'On the Login page, enter your institutional email address in the Email field.',
    'Enter your password in the Password field.',
    'Click the Log In button.',
    'If your credentials are correct, you will be redirected to the Dashboard.',
])
visual_placeholder(doc,
    'Login page - enter email and password, then click "Log In"')
note_box(doc,
    'If you have forgotten your password, contact your system administrator. '
    'There is no self-service password reset at this time.')

heading(doc, '1.3  User Roles', 2)
body(doc, 'SMUnite has three access levels:')
quick_ref_table(doc, [
    ('Admin',  'Full access: add, edit, delete records, manage users, view audit logs.'),
    ('Staff',  'Can add and edit records but cannot delete or manage users.'),
    ('Viewer', 'Read-only access to all pages. Cannot create or modify records.'),
], ['Role', 'Permissions'])

heading(doc, '1.4  Logging Out', 2)
step_list(doc, [
    'Click the Logout button at the bottom of the left sidebar.',
    'You will be signed out and returned to the Login page.',
])

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 2 - NAVIGATION
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '2', 'Navigation')

heading(doc, '2.1  Application Layout', 2)
body(doc,
    'After logging in you will see three main areas:')
bullet_list(doc, [
    'Sidebar (left) - the primary navigation menu. Click any item to open that module.',
    'Top Bar (top) - shows the current page title and the notification bell.',
    'Main Content (center) - the working area for each module.',
])
visual_placeholder(doc,
    'Application layout - ① Sidebar, ② Top Bar, ③ Main Content area')

heading(doc, '2.2  The Sidebar', 2)
body(doc,
    'The sidebar lists every module. The items in the bottom footer area are:')
bullet_list(doc, [
    'Manual - opens the built-in User Manual.',
    'Tutorial - replays the guided walkthrough.',
    'Logout - signs you out of the application.',
])
visual_placeholder(doc,
    'Sidebar navigation - Manual, Tutorial, and Logout at the bottom')

heading(doc, '2.3  Notifications', 2)
body(doc,
    'The bell icon in the top bar opens the Notification panel. '
    'The Events tab shows upcoming activities with live countdown timers, group labels, and unread badges.')
visual_placeholder(doc,
    'Notification panel - Events tab with live countdown timers and group labels')

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 3 - DASHBOARD
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '3', 'Dashboard')

heading(doc, '3.1  Overview', 2)
body(doc,
    'The Dashboard is the home screen. It gives a real-time snapshot of partnership activity, '
    'participant counts, and recent events.')

heading(doc, '3.2  Stat Cards', 2)
body(doc, 'Eight stat cards appear at the top of the Dashboard:')
quick_ref_table(doc, [
    ('Total Partners',        'Number of partner institutions on record.'),
    ('Total Participants',    'All global-mobility applicants across all activities.'),
    ('Active Collaborations', 'Partners currently in an active MOU/agreement.'),
    ('Pending Renewals',      'Partners with agreements expiring within 90 days.'),
    ('Inbound Faculty',       'Faculty members who traveled to SMU.'),
    ('Inbound Student',       'Students who traveled to SMU.'),
    ('Outbound Faculty',      'SMU faculty who traveled abroad.'),
    ('Outbound Student',      'SMU students who traveled abroad.'),
], ['Card', 'What it shows'])
visual_placeholder(doc,
    'Dashboard stat cards - eight KPI tiles at the top of the page')

heading(doc, '3.3  Global Institution Network Globe', 2)
body(doc,
    'An interactive 3-D globe shows all international active partners as green pins. '
    'Animated arcs connect SMU (Nueva Vizcaya, Philippines) to each partner. '
    'Hover a pin to see the partner name, country, region, and MOU status.')
visual_placeholder(doc,
    'Dashboard globe - active partner pins and animated arcs')

heading(doc, '3.4  Active Partners by Region Pie Chart', 2)
body(doc,
    'A donut chart next to the globe breaks active partners down by region. '
    'Each segment is colour-coded; a legend lists region names and counts.')

heading(doc, '3.5  Recent Activity Feed', 2)
body(doc,
    'The last five system actions appear as a feed with colour-coded dot indicators '
    'and relative timestamps (e.g., "3 mins ago").')

heading(doc, '3.6  Quick Actions', 2)
body(doc, 'Three shortcut buttons let you jump directly to common tasks:')
bullet_list(doc, ['Add Partner → opens the International Partners page.',
                   'Upload MOU → opens the Data Hub.',
                   'View Reports → opens IZN Data Analytics.'])

heading(doc, '3.7  Search Bar', 2)
body(doc,
    'Type a partner name, document, or keyword in the search bar in the header and press Enter. '
    'You will be taken to the International Partners page filtered by that term.')

heading(doc, '3.8  Export Summary', 2)
step_list(doc, [
    'Click the Export Summary button at the top-right of the Dashboard.',
    'A CSV file named partners-summary.csv will download automatically.',
])

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 4 - GLOBAL MAP
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '4', 'Global Map')

heading(doc, '4.1  Overview', 2)
body(doc,
    'The Global Map visualises partner institutions on an interactive globe or Philippines map. '
    'Two scope modes (International / National) and two view modes (Map / Grid) are available.')
visual_placeholder(doc,
    'Global Map - international view with partner pins, animated arcs, continent buttons, and scope/view toggles')

heading(doc, '4.2  Switching Scope', 2)
body(doc, 'Use the scope toggle at the top of the page:')
bullet_list(doc, [
    'International - shows all foreign partner institutions on a globe.',
    'National - switches to a Philippines map (Luzon / Visayas / Mindanao).',
])

heading(doc, '4.3  International View', 2)
step_list(doc, [
    'Ensure the scope is set to International.',
    'Click a continent button (e.g., "Asia") to open the continent sidebar.',
    'The sidebar lists all partners in that region.',
    'Click a partner name to open their info panel on the right.',
])
visual_placeholder(doc,
    'International view - continent panel open, showing partner list for the selected region')

heading(doc, '4.4  National View - Philippines', 2)
step_list(doc, [
    'Click the National scope button.',
    'Three island group sections appear: Luzon, Visayas, Mindanao.',
    'Each section shows the number of national partners and colour-highlights their region.',
    'Click a region name to expand the partner list.',
])
visual_placeholder(doc,
    'National view - island groups with partner counts and colour highlights')

heading(doc, '4.5  Opening a Partner from the Map', 2)
step_list(doc, [
    'Click any pin on the globe or a partner name in the sidebar.',
    'The Partner Info panel opens on the right side.',
    'Three tabs are available: Info, Docs, and People.',
    'Info shows agreement details and contact persons.',
    'Docs lists linked documents.',
    'People lists participants associated with this partner.',
])
visual_placeholder(doc,
    'Partner info panel - three tabs: Info, Docs, People')

heading(doc, '4.6  Grid View', 2)
body(doc,
    'Click the Grid button (top-right of the map toolbar) to switch to a card-based list of partners. '
    'Grid View is useful for browsing or searching without interacting with the globe.')
visual_placeholder(doc,
    'Grid view - card-based list of partners as an alternative to the globe')

heading(doc, '4.7  Nixie Journey', 2)
body(doc,
    'On your first visit each session, an animated guide called Nixie Journey plays automatically. '
    'It introduces the Global Map features with a step-by-step narration. '
    'You can skip it at any time by clicking the Skip button.')
visual_placeholder(doc,
    'Nixie Journey - animated guided introduction that plays on first visit per session')

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 5 - INTERNATIONAL PARTNERS
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '5', 'International Partners')

heading(doc, '5.1  Overview', 2)
body(doc,
    'The International Partners page lists all partner institutions in a sortable, '
    'searchable table. Each row shows the institution name, country, region, MOU status, '
    'agreement type, and expiration date. Expired partners are displayed in a faded style.')
visual_placeholder(doc,
    'International Partners table - institution names, colour-coded status badges, multi-term search pills, faded expired rows')

heading(doc, '5.2  Searching and Filtering', 2)
body(doc, 'Four controls appear in the toolbar:')
bullet_list(doc, [
    'Search bar - type a name and press Enter to add it as a search pill. Add more pills to search multiple institutions at once.',
    'Region filter - filter by region (e.g., Asia, Europe, Americas).',
    'Status filter - filter by MOU status (Active, Expiring Soon, Pending, Expired, etc.).',
    'Sort - change the sort order (A-Z, Z-A, newest, oldest).',
])

heading(doc, '5.3  Multi-Term Search', 2)
step_list(doc, [
    'Type a term in the search bar.',
    'Press Enter or click the + button to add it as a pill tag.',
    'Repeat to add more terms. The table shows rows matching any pill.',
    'Click the × on a pill to remove that search term.',
])
visual_placeholder(doc,
    'Multi-term search - pill tags allowing simultaneous search of two or more institutions')

heading(doc, '5.4  Adding a Partner', 2)
body(doc, 'Staff and Admin only.')
step_list(doc, [
    'Click the + Add Partner button at the top-right.',
    'A multi-step modal opens. Step 1 - Institution Info:',
    '  Enter the Institution Name (required).',
    '  Select the Country and Region.',
    '  Enter the Google Maps link, latitude, and longitude (optional but recommended for the globe).',
    '  Enter the institution Website.',
    'Click Next.',
    'Step 2 - Agreement Details:',
    '  Select the Document Type(s) (MOU, MOA, etc.).',
    '  Select Areas of Collaboration.',
    '  Enter Title of Agreement.',
    '  Set MOU Status (Active, Pending, Expired, etc.).',
    '  Enter Date Signed and Expiration Date.',
    '  Set Implementing Unit, CHED IAS Date Registered, and School Year.',
    '  Tick "With Evidence" if supporting documents are attached.',
    'Click Next.',
    'Step 3 - Contact Persons:',
    '  Fill in the Name, Email, and Phone for at least one contact person.',
    '  Click + Add Contact to add more contacts.',
    '  Tick the preferred contact checkbox for the primary contact.',
    'Click Save to create the partner record.',
])
visual_placeholder(doc,
    'Add Partner modal - Step 1 Institution Info, showing name, country, and location fields')
visual_placeholder(doc,
    'Add Partner modal - Step 2 Agreement Details, showing document type and date fields')
visual_placeholder(doc,
    'Add Partner modal - Step 3 Contact Persons, showing contact name, email, and phone fields')

heading(doc, '5.5  Viewing a Partner Record', 2)
step_list(doc, [
    'Click the eye icon (👁) in the Actions column, or click the institution name.',
    'The Partner Detail panel opens on the right.',
    'Three tabs appear at the bottom: Info, Docs, and People.',
    'Use the History button at the top of the panel to view the full partnership history.',
])
visual_placeholder(doc,
    'Partner detail panel - History, Edit, Delete buttons in header; three content tabs')

heading(doc, '5.6  Editing a Partner', 2)
body(doc, 'Staff and Admin only.')
step_list(doc, [
    'Open the Partner Detail panel (see 5.5).',
    'Click the Edit (pencil) button in the panel header.',
    'The same multi-step modal opens, pre-filled with existing data.',
    'Make your changes across the steps.',
    'Click Save to apply.',
])
warning_box(doc, 'Changing the Expiration Date will update the MOU status automatically.')

heading(doc, '5.7  Deleting a Partner', 2)
body(doc, 'Admin only.')
step_list(doc, [
    'Open the Partner Detail panel.',
    'Click the Delete (bin) button.',
    'A confirmation dialog will appear. Click Confirm to permanently delete the record.',
])
warning_box(doc, 'Deletion is permanent. All associated documents and history entries will be removed.')

heading(doc, '5.8  Partnership History', 2)
step_list(doc, [
    'Open the Partner Detail panel.',
    'Click the History button.',
    'A timeline shows all past agreements for this partner.',
    'Blue dot = Active agreement. Red dot = Expired agreement.',
    'Use the year filter (top-right) to narrow the timeline.',
])
visual_placeholder(doc,
    'Partnership History - blue dot = Active, red dot = Expired; year filter top-right')

heading(doc, '5.9  Exporting the Partner List', 2)
step_list(doc, [
    'Click the Export (download) icon in the toolbar.',
    'A CSV file will download with all partners currently shown.',
])

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 6 - GLOBAL MOBILITY PARTICIPANTS
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '6', 'Global Mobility Participants')

heading(doc, '6.1  Overview', 2)
body(doc,
    'The Global Mobility Participants page tracks every person who has taken part in '
    'a mobility activity. Names appear in formal order (Last, First Middle). '
    'Each row shows the mobility type badge and a compliance summary.')
visual_placeholder(doc,
    'Global Mobility Participants table - formal names, mobility badges, compliance indicators')

heading(doc, '6.2  Compliance Column', 2)
body(doc,
    'The Compliance column shows small green badges for each requirement a participant has completed:')
quick_ref_table(doc, [
    ('NR',   'Narrative Report submitted.'),
    ('Eval', 'Evaluation form submitted.'),
    ('SM',   'Social Media checklist completed.'),
    ('IAS',  'CHED IAS Registration filed.'),
    ('R02',  'CHED R02 Submission made.'),
    ('End',  'CHED Endorsement received.'),
], ['Badge', 'Meaning'])
visual_placeholder(doc,
    'Compliance badges - NR, Eval, SM, IAS, R02, End on the participant row')

heading(doc, '6.3  Adding a Participant', 2)
body(doc, 'Staff and Admin only.')
step_list(doc, [
    'Click + Add Participant.',
    'Fill in the participant\'s full name (Last, First Middle format).',
    'Select the Mobility Type: Outbound Filipino Students, Inbound Foreign Students, IZN Involvement of Faculty, or Foreign Visitors.',
    'Select the Activity Type and Activity Status.',
    'Link to a Partner institution using the searchable drop-down.',
    'Set the program, school year, and date range.',
    'Tick compliance checkboxes as requirements are met.',
    'Click Save.',
])

heading(doc, '6.4  Editing a Participant', 2)
step_list(doc, [
    'Click the Edit (pencil) icon in the participant\'s row.',
    'Modify fields as needed in the edit modal.',
    'Click Save.',
])

heading(doc, '6.5  Exporting the Participant List', 2)
step_list(doc, [
    'Click the Export icon in the toolbar.',
    'A CSV file downloads with all currently shown participant records.',
])

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 7 - GLOBAL MOBILITY ACTIVITIES (EVENTS)
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '7', 'Global Mobility Activities')

heading(doc, '7.1  Overview', 2)
body(doc,
    'Global Mobility Activities (also called Events) represent student and faculty exchange programs, '
    'joint research events, conferences, and similar international activities. '
    'The page shows a toolbar with summary chips and two view modes: Card and Calendar.')
visual_placeholder(doc,
    'Global Mobility Activities page - summary chips and card grid toolbar')

heading(doc, '7.2  Card View', 2)
body(doc,
    'Each activity is shown as a card. Cards display the event title, partner institution, '
    'date range, participant count, and a live countdown strip:')
bullet_list(doc, [
    'Brand-colour (navy) strip - activity is Upcoming; strip counts down to the start date.',
    'Green strip - activity is Ongoing; strip counts down to the end date.',
    'Grey strip - activity is Completed or Cancelled.',
])
visual_placeholder(doc,
    'Activity cards - brand-colour countdown (Upcoming) vs green (Ongoing), updates every second')

heading(doc, '7.3  Calendar View', 2)
step_list(doc, [
    'Click the Calendar icon in the toolbar.',
    'A monthly calendar appears. Coloured bars span the date range of each activity.',
    'Click any date cell to open a pop-up listing all activities that fall on that day.',
    'Click an activity in the pop-up to open its detail panel.',
])
visual_placeholder(doc,
    'Calendar view - coloured bars spanning date ranges; click a date cell to open the day pop-up')

heading(doc, '7.4  Adding an Activity', 2)
body(doc, 'Staff and Admin only.')
step_list(doc, [
    'Click + Add Activity.',
    'In the Activity Details section:',
    '  Enter the Activity Title.',
    '  Select the Activity Type (Student Exchange, Faculty Exchange, Research, etc.).',
    '  Enter the Start Date and End Date.',
    '  Enter the Venue / Location.',
    '  Set the Activity Status (Upcoming, Ongoing, Completed, Cancelled).',
    '  Add a description if needed.',
    'In the Collaborating Partners section:',
    '  Search for and select one or more partner institutions.',
    'In the Participants section:',
    '  Search for and select participants.',
    '  Enter the participant count for Inbound and Outbound if not linking individual records.',
    'Click Save.',
])
visual_placeholder(doc,
    'Add Activity form - activity details, collaborating partners, and participants sections')

heading(doc, '7.5  Editing an Activity', 2)
step_list(doc, [
    'Click the Edit icon on an activity card, or open the activity detail panel and click Edit.',
    'Modify fields as needed.',
    'Click Save.',
])

heading(doc, '7.6  Deleting an Activity', 2)
body(doc, 'Admin only.')
step_list(doc, [
    'Open the activity detail panel.',
    'Click the Delete button.',
    'Confirm the action in the dialog.',
])

heading(doc, '7.7  Managing Pending Applications', 2)
body(doc,
    'When a participant submits a public application form, it appears as a pending application '
    'on the activity detail panel.')
step_list(doc, [
    'Open the activity detail panel.',
    'Scroll to the Pending Applications section.',
    'Click Approve to accept the applicant, or Reject to decline.',
    'An activity log entry is created automatically.',
])
visual_placeholder(doc,
    'Application Forms - Approve / Reject buttons in the activity detail panel')

heading(doc, '7.8  Public Form Link', 2)
step_list(doc, [
    'Click the Public Form button in the Events toolbar.',
    'A shareable URL is copied to your clipboard or opened in a new tab.',
    'Send this link to prospective applicants.',
])

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 8 - INTERNATIONAL MEMBERSHIPS
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '8', 'International Memberships')

heading(doc, '8.1  Overview', 2)
body(doc,
    'The Memberships page tracks SMU\'s membership in international organizations '
    '(e.g., regional networks, consortia). '
    'Cards use a left accent bar colour to indicate status at a glance; '
    'an amber warning bar appears when the expiry date is near.')
visual_placeholder(doc,
    'Membership cards - left accent bar colour indicates status; amber expiry warning near end date')

heading(doc, '8.2  Summary Stat Cards', 2)
body(doc, 'Four stat chips appear at the top:')
bullet_list(doc, ['Total', 'Active', 'Inactive', 'Expiring Soon'])

heading(doc, '8.3  Adding a Membership', 2)
body(doc, 'Staff and Admin only.')
step_list(doc, [
    'Click + Add Membership.',
    'In Organization Info:',
    '  Enter Organization Name and Acronym.',
    '  Select Organization Type (Regional Network, Global Network, Association, etc.).',
    '  Enter the Website.',
    '  Add a Description.',
    'In Membership Details:',
    '  Select Membership Type (Full Member, Associate Member, etc.).',
    '  Set Membership Status (Active, Inactive, Expiring Soon).',
    '  Enter Date Joined and Expiry Date.',
    'In Focal Person:',
    '  Enter the Focal Person\'s name, email, phone number, and social media handle.',
    'In Benefits & Notes:',
    '  Describe the benefits.',
    '  Enter annual fee currency and amount.',
    '  Add any notes.',
    'Click Save.',
])
visual_placeholder(doc,
    'Add Membership form - Organization Info, Membership Details, Focal Person, Benefits & Notes sections')

heading(doc, '8.4  Viewing a Membership', 2)
step_list(doc, [
    'Click the eye icon on a membership card.',
    'The Membership Detail modal opens with all information across four sections.',
])
visual_placeholder(doc,
    'Membership Detail modal - all membership information across four sections')

heading(doc, '8.5  Editing a Membership', 2)
step_list(doc, [
    'Click the Edit (pencil) icon on the membership card.',
    'The edit form opens pre-filled.',
    'Make changes and click Save.',
])

heading(doc, '8.6  Deleting a Membership', 2)
body(doc, 'Admin only.')
step_list(doc, [
    'Click the Delete (bin) icon on the membership card.',
    'Confirm in the dialog to permanently remove the record.',
])

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 9 - CHED ACTIVITIES
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '9', 'CHED Activities')

heading(doc, '9.1  Overview', 2)
body(doc,
    'The CHED Activities page manages activities coordinated with the Commission on Higher Education (CHED). '
    'It has the same layout as Global Mobility Activities: five stat cards, toolbar filters, and a card grid.')
visual_placeholder(doc,
    'CHED Activities page - five stat cards, toolbar filters, card grid')

heading(doc, '9.2  Adding a CHED Activity', 2)
body(doc, 'Staff and Admin only.')
step_list(doc, [
    'Click + Add CHED Activity.',
    'Fill in Activity Details: title, type, start/end dates, venue, and status.',
    'In Related Partners: search and select partner institutions.',
    'In Related Participants: search and select participants.',
    'Click Save.',
])
visual_placeholder(doc,
    'Add CHED Activity form - activity details, dates, related partners, related participants')

heading(doc, '9.3  Viewing an Activity Detail', 2)
step_list(doc, [
    'Click an activity card to open the CHED Activity Detail modal.',
    'The modal shows activity details, related records, and pending applications.',
])
visual_placeholder(doc,
    'CHED Activity Detail modal - activity details, related records, and pending applications')

heading(doc, '9.4  Processing Applications', 2)
step_list(doc, [
    'Inside the detail modal, scroll to Pending Applications.',
    'Click Approve or Reject next to each applicant.',
])
visual_placeholder(doc,
    'Application Forms - Approve / Reject from the CHED activity detail panel')

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 10 - PUBLIC APPLICATION FORM
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '10', 'Public Application Form')

heading(doc, '10.1  Overview', 2)
body(doc,
    'The Public Application Form is a shareable web form that external applicants '
    '(students, faculty, visitors) can fill out to apply for a Global Mobility or CHED activity. '
    'No login is required to submit the form.')

heading(doc, '10.2  Accessing the Form Link', 2)
step_list(doc, [
    'Go to the Global Mobility Activities or CHED Activities page.',
    'Click the Public Form button in the toolbar.',
    'The URL opens in a new browser tab.',
    'Copy the URL and share it with applicants.',
])
visual_placeholder(doc,
    'Public Form button in the Events and CHED Activities toolbar')

heading(doc, '10.3  Form Sections (Applicant View)', 2)
body(doc, 'The form has five sections:')
quick_ref_table(doc, [
    ('1 - Personal Info',   'Full name, nationality, date of birth, gender, contact details.'),
    ('2 - Academic Info',   'Institution, program, year level, school ID.'),
    ('3 - Activity',        'Select the target activity from the drop-down list.'),
    ('4 - Documents',       'Upload supporting files (optional).'),
    ('5 - Confirmation',    'Review summary and click Submit.'),
], ['Section', 'What to fill in'])
visual_placeholder(doc,
    'Public Application Form - five sections as seen by the applicant')

heading(doc, '10.4  Submission Confirmation', 2)
body(doc,
    'After clicking Submit, a success screen confirms the submission. '
    'The application appears as Pending in the relevant activity detail panel.')
visual_placeholder(doc,
    'Public Form success screen - confirmation message shown after submission')

heading(doc, '10.5  Processing Applications (IO Staff)', 2)
step_list(doc, [
    'Open the activity from the Events or CHED Activities page.',
    'Scroll to Pending Applications in the detail panel.',
    'Click Approve to accept or Reject to decline each application.',
    'The applicant\'s record is added to the Global Mobility Participants list upon approval.',
])
visual_placeholder(doc,
    'Application Forms - Approve / Reject performed by IO staff in the activity detail panel')

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 11 - DATA HUB (DOCUHUB)
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '11', 'Data Hub (DocuHub)')

heading(doc, '11.1  Overview', 2)
body(doc,
    'The Data Hub (DocuHub) is the central document repository for SMUnite. '
    'It organises files into folder categories and provides upload, download, '
    'archive, and export functions.')
visual_placeholder(doc,
    'Data Hub - full page layout with folder sidebar and document table')

heading(doc, '11.2  Folder Sidebar', 2)
body(doc, 'The left sidebar lists document categories:')
bullet_list(doc, [
    'All Documents', 'MOUs & Agreements', 'Narrative Reports',
    'Evaluations', 'CHED Documents', 'Social Media Posts',
    'Evidence', 'Accomplishment Reports', 'Templates',
])
body(doc,
    'Click a folder name to filter the document table to that category.')

heading(doc, '11.3  Cloud Storage Widget', 2)
body(doc,
    'A widget above the table shows total storage used (GB), percentage of quota used, '
    'and a usage bar.')
visual_placeholder(doc,
    'Cloud Storage Widget - usage bar, GB used, and percentage of quota')

heading(doc, '11.4  Document Table', 2)
body(doc, 'Each row in the table shows:')
bullet_list(doc, [
    'Document Name - click to preview or download.',
    'Chain badge - indicates whether the document is linked to a partner or participant.',
    'Type - the document category (MOU, Narrative Report, etc.).',
    'Status badge - Signed, Draft, Under Review, Expired, Submitted, or Pending.',
    'School Year / Year.',
    'Action buttons - Edit, Download, Archive/Unarchive, Delete.',
])
visual_placeholder(doc,
    'Document table - all columns including Chain badge, Type, Status badge, and action buttons')

heading(doc, '11.5  Uploading a Document', 2)
body(doc, 'Staff and Admin only.')
step_list(doc, [
    'Click the Upload icon (or + Upload button) in the toolbar.',
    'The Upload Document form opens.',
    'Drag and drop a file into the dropzone, or click it to browse.',
    'Fill in Document Name.',
    'Select Document Type from the drop-down.',
    'Set the Status (Draft, Signed, Under Review, etc.).',
    'Enter the School Year and Year.',
    'Optionally link to a Partner using the searchable drop-down.',
    'Optionally link to a Participant using the searchable drop-down.',
    'Paste an External Link if the file is hosted elsewhere.',
    'Click Upload to save.',
])
visual_placeholder(doc,
    'Upload Document form - file dropzone, metadata fields, partner and participant selectors')

heading(doc, '11.6  Editing a Document Record', 2)
step_list(doc, [
    'Click the Edit button in the document row.',
    'Modify the metadata fields (file cannot be replaced; re-upload if needed).',
    'Click Save.',
])

heading(doc, '11.7  Downloading a Document', 2)
step_list(doc, [
    'Click the Download button in the document row.',
    'The file saves to your browser\'s default download folder.',
])

heading(doc, '11.8  Archiving and Unarchiving', 2)
body(doc,
    'Archived documents are hidden from the main view but not deleted. '
    'This keeps the table clean without losing records.')
step_list(doc, [
    'Click the Archive icon to archive a document.',
    'To view archived documents, enable the "Show Archived" toggle in the toolbar.',
    'Click the Unarchive icon to restore a document to the active list.',
])

heading(doc, '11.9  Exporting the Document List', 2)
step_list(doc, [
    'Click the Export List button in the toolbar.',
    'A CSV file downloads with all columns for the currently shown documents.',
])
visual_placeholder(doc,
    'Export List button - downloads a CSV of all currently shown documents')

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 12 - IZN DATA ANALYTICS
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '12', 'IZN Data Analytics')

heading(doc, '12.1  Overview', 2)
body(doc,
    'The IZN Data Analytics module (also called Reports) provides charts, tables, '
    'and AI-driven insights across seven tabs.')
visual_placeholder(doc,
    'IZN Data Analytics - seven tabs overview')

heading(doc, '12.2  Navigating Tabs', 2)
bullet_list(doc, [
    'Participation Trend - year-over-year participation change cards and a multi-line trend chart.',
    'Partners - summary tiles, region pie chart, and status bar chart.',
    'Participants - mobility type bar chart and top programs bar chart.',
    'Events - school year filter, status bar chart, and stacked bar chart by year.',
    'Memberships - summary tiles, organization type pie chart, and "expiring soon" table.',
    'CHED - summary tiles, activity type bar chart, and status pie chart.',
    'Insights - rule-based decision cards with severity badges and recommended actions.',
])

heading(doc, '12.3  Participation Trend Tab', 2)
body(doc,
    'Shows year-on-year change cards for inbound/outbound faculty and students, '
    'a multi-line chart, and a summary table.')
visual_placeholder(doc,
    'Participation Trend - YoY change cards and multi-line chart')

heading(doc, '12.4  Partners Tab', 2)
visual_placeholder(doc,
    'Partners tab - summary tiles, region pie chart, and status bar chart')

heading(doc, '12.5  Participants Tab', 2)
visual_placeholder(doc,
    'Participants tab - mobility type bar chart and top programs bar chart')

heading(doc, '12.6  Events Tab', 2)
step_list(doc, [
    'Use the School Year filter at the top to narrow results.',
    'Read the status bar chart to see how many events are Upcoming, Ongoing, or Completed.',
    'The stacked bar chart shows events per year broken down by status.',
    'Scroll down for the filterable event list table.',
])
visual_placeholder(doc,
    'Events tab - school year filter, status bar chart, stacked per-year bar chart')
visual_placeholder(doc,
    'Events tab - filterable event list table')

heading(doc, '12.7  Memberships Tab', 2)
visual_placeholder(doc,
    'Memberships tab - summary tiles, organization type pie chart, expiring soon table')

heading(doc, '12.8  CHED Tab', 2)
visual_placeholder(doc,
    'CHED tab - summary tiles, activity type bar chart, and status pie chart')

heading(doc, '12.9  Insights Tab', 2)
body(doc,
    'The Insights tab displays rule-based decision cards. Each card carries a severity badge:')
quick_ref_table(doc, [
    ('Action Required', 'Red  - immediate attention needed.'),
    ('Attention Needed','Amber - monitor and plan a response.'),
    ('Note',           'Blue  - informational; no action required.'),
    ('On Track',       'Green - everything is as expected.'),
], ['Severity', 'Meaning'])
body(doc, 'Each card also shows a recommended action.')
visual_placeholder(doc,
    'Insights tab - rule-based decision cards with severity badges and recommended actions')
visual_placeholder(doc,
    'Insights severity guide - Action Required, Attention Needed, Note, On Track')

heading(doc, '12.10  Exporting and Printing', 2)
step_list(doc, [
    'On any tab, click Export CSV to download the data as a spreadsheet.',
    'Click Print / Save PDF to open a print-friendly view you can save as a PDF.',
])
visual_placeholder(doc,
    'Reports - Export CSV and Print / Save PDF buttons on each tab')

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 13 - ACTIVITY LOGS
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '13', 'Activity Logs')

heading(doc, '13.1  Overview', 2)
body(doc,
    'The Activity Logs page is an immutable audit trail. '
    'Every create, edit, delete, approve, and reject action is recorded automatically. '
    'Only Admins can view this page.')

heading(doc, '13.2  Summary Stat Cards', 2)
body(doc,
    'Three stat cards at the top show totals for all logs, today\'s logs, and logs in the last 7 days.')
visual_placeholder(doc,
    'Activity Logs page - three stat cards at the top')

heading(doc, '13.3  Chronological Feed', 2)
body(doc,
    'Each log entry shows: a colour-coded icon badge, the action name, a description, '
    'the user who performed it (Performed By), the related entity (Related), and a timestamp.')
visual_placeholder(doc,
    'Chronological feed - colour-coded icon, action, description, performed-by, related entity, timestamp')

heading(doc, '13.4  Category Icons', 2)
quick_ref_table(doc, [
    ('Document Upload',      'Navy - a document was uploaded.'),
    ('Partner Added',        'Navy - a new partner was created.'),
    ('Renewal Pending',      'Amber - a partnership is nearing expiry.'),
    ('Application Approved', 'Green - an application was approved.'),
    ('Application Rejected', 'Red   - an application was rejected.'),
    ('MOU Expired',          'Red   - an MOU passed its expiration date.'),
    ('MOU Signed',           'Green - a new MOU was recorded as signed.'),
    ('Partner Updated',      'Grey  - a partner record was edited.'),
    ('User Action',          'Grey  - a miscellaneous user action.'),
], ['Category', 'Colour / Meaning'])
visual_placeholder(doc,
    'Activity Log category icon badge reference')

heading(doc, '13.5  Filtering and Searching', 2)
step_list(doc, [
    'Type in the search bar to filter by action name or description.',
    'Use the Category filter drop-down to show only one category of logs.',
    'Use the date range pickers to narrow by date.',
])
visual_placeholder(doc,
    'Activity Logs - search bar, Category filter dropdown, date pickers, and Export Audit Logs button')

heading(doc, '13.6  Exporting Audit Logs', 2)
step_list(doc, [
    'Click the Export Audit Logs button.',
    'A CSV of all currently visible log entries downloads to your machine.',
])

heading(doc, '13.7  Viewing Change Details', 2)
step_list(doc, [
    'Click the expand arrow (▾) on a Partner Updated or similar log entry.',
    'The Previous Value and New Value fields appear, showing exactly what changed.',
])

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 14 - USER MANUAL & TUTORIAL
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '14', 'User Manual & Tutorial')

heading(doc, '14.1  Accessing the Built-In Manual', 2)
step_list(doc, [
    'Click Manual at the bottom of the left sidebar.',
    'The Manual page opens with a navigation sidebar on the left and a content area on the right.',
    'Click any section in the left sidebar to jump to it.',
    'Click Download PDF at the top of the page to save the manual as a PDF.',
])
visual_placeholder(doc,
    'User Manual page - Manual button in sidebar footer')
visual_placeholder(doc,
    'User Manual page layout - left navigation sidebar, content area, Download PDF button')

heading(doc, '14.2  Tutorial Feature', 2)
body(doc,
    'The Tutorial is a spotlight walkthrough that starts automatically on your first login. '
    'It highlights each part of the interface and explains what it does.')
step_list(doc, [
    'On first login, the tutorial starts automatically.',
    'Click Next to advance to the next step.',
    'Click Skip to exit the tutorial at any time.',
    'To replay the tutorial manually, click Tutorial in the sidebar footer.',
])
visual_placeholder(doc,
    'Tutorial spotlight walkthrough - runs automatically on first login, can be replayed from the sidebar')

doc.add_page_break()

# ════════════════════════════════════════════════════════════════════════════════
# SECTION 15 - QUICK REFERENCE
# ════════════════════════════════════════════════════════════════════════════════
section_banner(doc, '15', 'Quick Reference')

heading(doc, '15.1  Keyboard Shortcuts', 2)
quick_ref_table(doc, [
    ('Enter (in search bar)',    'Add current text as a search pill.'),
    ('Escape',                   'Close the active modal or detail panel.'),
    ('↑ / ↓ (in drop-downs)',   'Navigate drop-down options.'),
    ('Tab',                      'Move focus to the next form field.'),
], ['Shortcut', 'Action'])
visual_placeholder(doc,
    'Search keyboard shortcuts reference')

heading(doc, '15.2  Common Tasks at a Glance', 2)
quick_ref_table(doc, [
    ('Add a partner',            'International Partners → + Add Partner'),
    ('Edit a partner',           'International Partners → 👁 View → Edit'),
    ('Upload a document',        'Data Hub → Upload icon'),
    ('Add an activity',          'Global Mobility Activities → + Add Activity'),
    ('Approve an application',   'Activity detail panel → Pending Applications → Approve'),
    ('View audit trail',         'Activity Logs (Admin only)'),
    ('Export partner CSV',       'International Partners → Export icon'),
    ('View analytics',           'IZN Data Analytics → choose a tab'),
    ('Replay tutorial',          'Sidebar footer → Tutorial'),
    ('Download manual as PDF',   'Sidebar footer → Manual → Download PDF'),
], ['Task', 'Where to go'])
visual_placeholder(doc,
    'Common Tasks quick reference table')

add_hr(doc)
footer_p = doc.add_paragraph()
footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
fr = footer_p.add_run(
    'SMUnite User Manual  |  Saint Mary\'s University - Office of International Affairs  |  Version 1.0')
fr.font.size = Pt(9)
fr.font.color.rgb = GREY
fr.font.italic = True

# ── SAVE ────────────────────────────────────────────────────────────────────────
out = r'c:\Users\Liatris\Documents\SMUnite\SMUnite_User_Manual.docx'
doc.save(out)
print(f'Saved → {out}')
