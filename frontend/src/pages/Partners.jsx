import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { ViewBtn, EditBtn, DeleteBtn } from '../components/TableActions';
import MultiSelect from '../components/MultiSelect';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CloseIcon from '@mui/icons-material/Close';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import useDebounce from '../hooks/useDebounce';
import MultiSearchInput from '../components/MultiSearchInput';
import './Partners.css';
import '../components/MultiStepModal.css';
import './PartnerHistory.css';

// ── Constants ──────────────────────────────────────────────────────────────
const DOCUMENT_OPTIONS = [
  'Memorandum of Understanding (MOU)',
  'Memorandum of Agreement (MOA)',
  'Affiliation Agreement',
  'Framework of Cooperation',
  'Cooperation Agreement',
  'Student Exchange Agreement',
  'Other',
];

const COLLAB_OPTIONS = [
  'Student Exchange',
  'Research',
  'Faculty Exchange',
  'Dual Degree',
  'Internship / Practicum',
  'Joint Programs',
  'Other',
];

const ACTIVITY_STATUS_COLORS = {
  Planned:   { bg: '#dbeafe', color: '#1d4ed8' },
  Ongoing:   { bg: '#dcfce7', color: '#16a34a' },
  Completed: { bg: '#f3f4f6', color: '#6b7280' },
};

const EMPTY_CONTACT = { name: '', email: '', phone: '' };

const EMPTY_FORM = {
  institutionName: '', country: '', region: 'Asia',
  documents: [], documentsOther: '',
  areasOfCollaboration: [], areasOther: '',
  titleOfAgreement: '',
  mouStatus: 'Active', dateSigned: '', expirationDate: '',
  contactPersons: [{ ...EMPTY_CONTACT }],
  disciplineCovered: '',
  natureOfCooperation: '',
  implementingUnit: '', withEvidence: false,
  chedIASDateRegistered: '',
  schoolYear: '', googleMapsLink: '', notes: '', website: '',
};

// ── Helpers ────────────────────────────────────────────────────────────────
const statusBadge = (s) => {
  const map = {
    Active:          'badge-active',
    Pending:         'badge-pending',
    Expired:         'badge-expired',
    'No Agreement':  'badge-expired',
    'No Activity':   'badge-pending',
  };
  return <span className={`badge ${map[s] || ''}`}>{s}</span>;
};

const actStatusBadge = (s) => {
  const c = ACTIVITY_STATUS_COLORS[s] || { bg: '#f3f4f6', color: '#6b7280' };
  return (
    <span style={{
      background: c.bg, color: c.color,
      padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 600,
    }}>{s || '—'}</span>
  );
};

// ── Authenticated CSV download (mirrors Reports.jsx helper) ───────────────
const downloadCSV = async (endpoint, filename) => {
  try {
    const stored = localStorage.getItem('smunite_user') || sessionStorage.getItem('smunite_user');
    const token  = JSON.parse(stored || 'null')?.token;
    const base   = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    const res    = await fetch(`${base}/api/${endpoint}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error(err);
    alert('Export failed. Please try again.');
  }
};

// ── Component ──────────────────────────────────────────────────────────────
export default function Partners() {
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [searchTerms, setSearchTerms] = useState([]);
  const debouncedSearch = useDebounce(search, 400);
  const [region, setRegion] = useState('All');
  const [status, setStatus] = useState('All');
  const [sort,   setSort]   = useState('name-asc');
  const [page, setPage] = useState(1);
  const PER_PAGE = 10;

  // Add / Edit modal
  const [showModal, setShowModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState(1);
  const [stepErrors, setStepErrors] = useState({});

  // Partner Details view modal
  const [showDetails, setShowDetails] = useState(false);
  const [detailPartner, setDetailPartner] = useState(null);
  const [detailApplicants, setDetailApplicants] = useState([]);
  const [detailEvents, setDetailEvents] = useState([]);
  const [detailChed, setDetailChed] = useState([]);
  const [detailTab, setDetailTab] = useState('participants'); // 'participants' | 'events' | 'ched'
  const [detailLoading, setDetailLoading] = useState(false);

  // ── Renewal History ──
  const [showHistory,    setShowHistory]    = useState(false);
  const [historyPartner, setHistoryPartner] = useState(null);
  const [renewals,       setRenewals]       = useState([]);
  const [renewalLoading, setRenewalLoading] = useState(false);
  const [yearFilter,     setYearFilter]     = useState('All');
  const [showRenewalForm,  setShowRenewalForm]  = useState(false);
  const [renewalForm,      setRenewalForm]      = useState({
    entryType: 'Renewal',
    // Renewal fields
    titleOfAgreement: '', mouStatus: 'Active', dateSigned: '', expirationDate: '', recordedDate: '',
    // Event fields
    activityName: '', activityType: '', dateConducted: '', participantsInvolved: '', description: '',
    // Shared
    notes: '',
  });
  const [renewalSaving,    setRenewalSaving]    = useState(false);
  const [renewalFormError, setRenewalFormError] = useState('');

  // ── Fetch ──
  const fetchPartners = async () => {
    setLoading(true);
    try {
      const params = {};
      if (region !== 'All') params.region = region;
      if (status !== 'All') params.mouStatus = status;
      if (debouncedSearch) params.search = debouncedSearch;
      params.sort = sort;
      const res = await api.get('/partners', { params });
      setPartners(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPartners(); }, [region, status, debouncedSearch, sort]);

  const handleSearch = (e) => { e.preventDefault(); };

  // ── Open Details ──
  const openDetails = async (p) => {
    setDetailPartner(p);
    setShowDetails(true);
    setDetailTab('participants');
    setDetailApplicants([]);
    setDetailEvents([]);
    setDetailChed([]);
    setDetailLoading(true);
    try {
      const [appRes, evRes, chedRes] = await Promise.all([
        api.get(`/partners/${p._id}/applicants`),
        api.get(`/partners/${p._id}/events`),
        api.get(`/partners/${p._id}/chedactivities`),
      ]);
      setDetailApplicants(appRes.data);
      setDetailEvents(evRes.data);
      setDetailChed(chedRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setDetailLoading(false);
    }
  };

  const EMPTY_RENEWAL_FORM = {
    entryType: 'Renewal',
    titleOfAgreement: '', mouStatus: 'Active', dateSigned: '', expirationDate: '', recordedDate: '',
    activityName: '', activityType: '', dateConducted: '', participantsInvolved: '', description: '',
    notes: '',
  };

  // ── Open History ──
  const openHistory = async (p) => {
    setHistoryPartner(p);
    setShowHistory(true);
    setShowDetails(false);
    setRenewals([]);
    setShowRenewalForm(false);
    setRenewalForm(EMPTY_RENEWAL_FORM);
    setRenewalFormError('');
    setYearFilter('All');
    setRenewalLoading(true);
    try {
      const [renewalRes, partnerRes] = await Promise.all([
        api.get(`/partners/${p._id}/renewals`),
        api.get(`/partners/${p._id}`),
      ]);
      setRenewals(renewalRes.data);
      setHistoryPartner(partnerRes.data);
    } catch (err) { console.error(err); }
    finally { setRenewalLoading(false); }
  };

  const closeHistory = () => {
    setShowHistory(false);
    setHistoryPartner(null);
    setRenewals([]);
    setShowRenewalForm(false);
    setRenewalForm(EMPTY_RENEWAL_FORM);
    setRenewalFormError('');
    setYearFilter('All');
  };

  const handleOpenRenewalForm = () => {
    setRenewalForm({
      ...EMPTY_RENEWAL_FORM,
      // Pre-fill renewal fields from current partner data
      titleOfAgreement: historyPartner.titleOfAgreement || '',
      mouStatus:        historyPartner.mouStatus        || 'Active',
      dateSigned:       historyPartner.dateSigned       ? historyPartner.dateSigned.slice(0, 10) : '',
      expirationDate:   historyPartner.expirationDate   ? historyPartner.expirationDate.slice(0, 10) : '',
    });
    setRenewalFormError('');
    setShowRenewalForm(true);
  };

  const handleSaveRenewal = async () => {
    const isEvent = renewalForm.entryType === 'Event/Activity';
    if (isEvent) {
      if (!renewalForm.activityName.trim()) {
        setRenewalFormError('Activity Name is required.');
        return;
      }
      if (!renewalForm.dateConducted) {
        setRenewalFormError('Date Conducted is required.');
        return;
      }
    } else {
      if (!renewalForm.dateSigned && !renewalForm.expirationDate && !renewalForm.recordedDate) {
        setRenewalFormError('Please enter at least a Date Signed, Expiration Date, or Record Date.');
        return;
      }
    }
    setRenewalSaving(true);
    try {
      const res = await api.post(`/partners/${historyPartner._id}/renewals`, renewalForm);
      setRenewals(prev => [res.data, ...prev]);
      if (!isEvent) {
        const partnerRes = await api.get(`/partners/${historyPartner._id}`);
        setHistoryPartner(partnerRes.data);
      }
      setShowRenewalForm(false);
      setRenewalForm(EMPTY_RENEWAL_FORM);
      setRenewalFormError('');
    } catch (err) { console.error(err); }
    finally { setRenewalSaving(false); }
  };

  const handleDeleteRenewal = async (renewalId) => {
    if (!window.confirm('Delete this record?')) return;
    try {
      await api.delete(`/partners/${historyPartner._id}/renewals/${renewalId}`);
      setRenewals(renewals.filter(r => r._id !== renewalId));
    } catch (err) { console.error(err); }
  };

  // ── Open Add / Edit ──
  const openAdd = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setStep(1);
    setStepErrors({});
    setShowModal(true);
  };

  const openEdit = (p) => {
    setEditTarget(p);
    // Migrate legacy single-contact fields → array if no contactPersons saved yet
    let contactPersons = Array.isArray(p.contactPersons) && p.contactPersons.length
      ? p.contactPersons.map(c => ({ name: c.name || '', email: c.email || '', phone: c.phone || '' }))
      : [{ name: p.contactPerson || '', email: p.contactEmail || '', phone: p.contactPhone || '' }];
    setForm({
      ...EMPTY_FORM,
      ...p,
      dateSigned:            p.dateSigned            ? p.dateSigned.slice(0, 10)            : '',
      expirationDate:        p.expirationDate        ? p.expirationDate.slice(0, 10)        : '',
      chedIASDateRegistered: p.chedIASDateRegistered ? p.chedIASDateRegistered.slice(0, 10) : '',
      documents:             Array.isArray(p.documents)            ? p.documents            : [],
      areasOfCollaboration:  Array.isArray(p.areasOfCollaboration) ? p.areasOfCollaboration : [],
      disciplineCovered:     Array.isArray(p.disciplineCovered)
        ? p.disciplineCovered.join(', ')
        : p.disciplineCovered || '',
      contactPersons,
    });
    setStep(1);
    setStepErrors({});
    setShowModal(true);
  };

  // ── Save ──
  const handleSave = async () => {
    setSaving(true);
    try {
      // Filter out completely empty contact rows before saving
      const contactPersons = form.contactPersons.filter(
        c => c.name.trim() || c.email.trim() || c.phone.trim()
      );
      const payload = {
        ...form,
        contactPersons,
        // Keep legacy fields in sync with the first contact for backwards compat
        contactPerson: contactPersons[0]?.name  || '',
        contactEmail:  contactPersons[0]?.email || '',
        contactPhone:  contactPersons[0]?.phone || '',
        disciplineCovered: form.disciplineCovered
          ? form.disciplineCovered.split(',').map(a => a.trim()).filter(Boolean)
          : [],
      };
      if (editTarget) {
        await api.put(`/partners/${editTarget._id}`, payload);
      } else {
        await api.post('/partners', payload);
      }
      setShowModal(false);
      setStep(1);
      fetchPartners();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this partner?')) return;
    await api.delete(`/partners/${id}`);
    fetchPartners();
  };

  // ── Multi-term client-side filter ──────────────────────────────────────
  const allTerms = [...searchTerms, ...(search.trim() ? [search.trim()] : [])];
  const filteredPartners = allTerms.length === 0
    ? partners
    : partners.filter(p => {
        const haystack = [
          p.institutionName, p.country, p.region,
          p.contactPerson,
          ...(p.contactPersons || []).map(c => c.name),
        ].filter(Boolean).join(' ').toLowerCase();
        return allTerms.some(t => haystack.includes(t.toLowerCase()));
      });

  const paginated  = filteredPartners.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const totalPages = Math.ceil(filteredPartners.length / PER_PAGE);

  const PARTNER_STEPS = [
    'Basic Information',
    'Documents & Agreements',
    'Contact & Compliance',
    'Location & Notes',
  ];

  const validatePartnerStep = (s) => {
    const errs = {};
    if (s === 1) {
      if (!form.institutionName.trim()) errs.institutionName = 'Institution name is required';
      if (!form.country.trim())         errs.country = 'Country is required';
    }
    return errs;
  };

  const handlePartnerNext = () => {
    const errs = validatePartnerStep(step);
    if (Object.keys(errs).length) { setStepErrors(errs); return; }
    setStepErrors({});
    setStep(s => s + 1);
  };

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="partners-page">
      {/* Header */}
      <div className="partners-header">
        <div>
          <h2 className="partners-title">Academic Collaboration Records</h2>
          <p className="partners-sub">Manage bilateral exchange treaties, active MOUs, and dual degrees.</p>
        </div>
        <div className="partners-header-actions">
          <button className="btn btn-outline" onClick={() => downloadCSV('reports/export/partners', 'partners.csv')}>
            <FileDownloadOutlinedIcon sx={{ fontSize: 15 }} /> Export List
          </button>
          <button className="btn btn-primary" onClick={openAdd}><AddOutlinedIcon sx={{ fontSize: 15 }} /> Add New Partner</button>
        </div>
      </div>

      {/* Filters */}
      <div className="partners-filters card">
        <form className="filter-row" onSubmit={handleSearch}>
          <MultiSearchInput
            terms={searchTerms}
            onTerms={(t) => { setSearchTerms(t); setPage(1); }}
            inputValue={search}
            onInput={(v) => { setSearch(v); setPage(1); }}
            placeholder="Search institution… (Enter to add)"
          />
          <select value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="All">Region: All</option>
            <option>Asia</option><option>Europe</option><option>Americas</option>
            <option>Africa</option><option>Oceania</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="All">Status: All</option>
            <option>Active</option><option>Pending</option><option>Expired</option>
            <option>No Agreement</option><option>No Activity</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="name-asc">Sort: Name A→Z</option>
            <option value="name-desc">Sort: Name Z→A</option>
            <option value="dateSigned-desc">Date Signed (Newest)</option>
            <option value="dateSigned-asc">Date Signed (Oldest)</option>
            <option value="added-desc">Date Added (Newest)</option>
            <option value="added-asc">Date Added (Oldest)</option>
          </select>
          <button type="submit" className="btn btn-primary btn-sm" style={{ display: 'none' }}>
            <SearchOutlinedIcon sx={{ fontSize: 14 }} /> Search
          </button>
        </form>
        <div className="filter-count">Showing {filteredPartners.length} result{filteredPartners.length !== 1 ? 's' : ''}{allTerms.length > 0 ? ` for ${allTerms.length} search term${allTerms.length !== 1 ? 's' : ''}` : ''}</div>
      </div>

      {/* Table */}
      <div className="card partners-table-card">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Institution Name</th>
                <th>Country</th>
                <th>Region</th>
                <th>Documents</th>
                <th>Areas</th>
                <th>Status</th>
                <th>Expiry Date</th>
                <th>Days to Expiry</th>
                <th>Participants</th>
                <th>Contact Person</th>
                <th>Website</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} style={{ textAlign: 'center', color: '#9ca3af', padding: 24 }}>Loading…</td></tr>
              ) : paginated.length === 0 ? (
                <tr><td colSpan={10} style={{ textAlign: 'center', color: '#9ca3af', padding: 24 }}>No partners found</td></tr>
              ) : (
                paginated.map((p) => (
                  <tr key={p._id} style={p.mouStatus === 'Expired' ? { opacity: 0.5, background: '#f9fafb' } : {}}>
                    <td className="td-name">
                      <button className="td-name-link" onClick={() => openDetails(p)} title="View details">
                        {p.institutionName}
                      </button>
                    </td>
                    <td>{p.country}</td>
                    <td>{p.region}</td>
                    <td>
                      <div className="tag-list">
                        {(p.documents || []).slice(0, 2).map(d => (
                          <span key={d} className="tag tag-blue">{d.replace('Memorandum of ', '').replace(' (MOU)', ' MOU').replace(' (MOA)', ' MOA')}</span>
                        ))}
                        {(p.documents || []).length > 2 && (
                          <span className="tag tag-grey">+{p.documents.length - 2}</span>
                        )}
                        {!(p.documents || []).length && '—'}
                      </div>
                    </td>
                    <td>
                      <div className="tag-list">
                        {(p.areasOfCollaboration || []).slice(0, 2).map(a => (
                          <span key={a} className="tag tag-green">{a}</span>
                        ))}
                        {(p.areasOfCollaboration || []).length > 2 && (
                          <span className="tag tag-grey">+{p.areasOfCollaboration.length - 2}</span>
                        )}
                        {!(p.areasOfCollaboration || []).length && '—'}
                      </div>
                    </td>
                    <td>{statusBadge(p.mouStatus)}</td>
                    <td>{p.expirationDate ? p.expirationDate.slice(0, 10) : '—'}</td>
                    <td>
                      {p.daysBeforeExpiry != null
                        ? <span className={p.daysBeforeExpiry <= 30 ? 'expiry-warn' : ''}>{p.daysBeforeExpiry}d</span>
                        : '—'}
                    </td>
                    <td>
                      <button className="applicant-count-btn" onClick={() => openDetails(p)} title="View participants">
                        <PeopleOutlinedIcon sx={{ fontSize: 14 }} />
                        <span>{p.applicantCount ?? 0}</span>
                      </button>
                    </td>
                    <td>
                      {(p.contactPersons?.length
                        ? p.contactPersons.map(c => c.name).filter(Boolean)
                        : p.contactPerson ? [p.contactPerson] : []
                      ).length === 0
                        ? '—'
                        : (p.contactPersons?.length
                            ? p.contactPersons.map(c => c.name).filter(Boolean)
                            : [p.contactPerson]
                          ).map((name, i) => (
                            <span key={i} className="contact-name-pill">{name}</span>
                          ))
                      }
                    </td>
                    <td>
                      {p.website
                        ? <a href={p.website} target="_blank" rel="noopener noreferrer" className="website-link">
                            {p.website.replace(/^https?:\/\/(www\.)?/, '')}
                          </a>
                        : '—'}
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="table-footer">
          <span className="table-count">
            Showing {Math.min((page - 1) * PER_PAGE + 1, filteredPartners.length)}–
            {Math.min(page * PER_PAGE, filteredPartners.length)} of {filteredPartners.length} institutions
          </span>
          <div className="pagination">
            <button onClick={() => setPage(page - 1)} disabled={page === 1}>Previous</button>
            {Array.from({ length: totalPages }, (_, i) => (
              <button key={i + 1} className={page === i + 1 ? 'active' : ''} onClick={() => setPage(i + 1)}>
                {i + 1}
              </button>
            ))}
            <button onClick={() => setPage(page + 1)} disabled={page === totalPages}>Next</button>
          </div>
        </div>
      </div>

      {/* ── Partner Details Modal ─────────────────────────────────────────── */}
      {showDetails && detailPartner && (
        <div className="modal-overlay" onClick={() => setShowDetails(false)}>
          <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{detailPartner.institutionName}</h3>
                <p style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                  {detailPartner.country} · {detailPartner.region}
                </p>
              </div>
              <div className="modal-header-actions">
                <button
                  className="action-btn"
                  title="Renewal History"
                  onClick={() => openHistory(detailPartner)}
                >
                  <HistoryOutlinedIcon sx={{ fontSize: 16 }} />
                </button>
                <EditBtn onClick={() => { setShowDetails(false); openEdit(detailPartner); }} />
                <DeleteBtn onClick={() => { handleDelete(detailPartner._id); setShowDetails(false); }} />
              </div>
            </div>

            {/* Partner Information */}
            <section className="detail-section">
              <div className="detail-section-title">Partner Information</div>
              <div className="detail-grid">
                <div className="detail-row"><span>Status</span>{statusBadge(detailPartner.mouStatus)}</div>
                <div className="detail-row"><span>Expiry Date</span>{detailPartner.expirationDate?.slice(0,10) || '—'}</div>
                <div className="detail-row"><span>Date Signed</span>{detailPartner.dateSigned?.slice(0,10) || '—'}</div>
                <div className="detail-row"><span>Contact Person</span>
                  {(detailPartner.contactPersons?.length
                    ? detailPartner.contactPersons
                    : detailPartner.contactPerson
                      ? [{ name: detailPartner.contactPerson, email: detailPartner.contactEmail, phone: detailPartner.contactPhone }]
                      : []
                  ).length === 0
                    ? '—'
                    : (detailPartner.contactPersons?.length
                        ? detailPartner.contactPersons
                        : [{ name: detailPartner.contactPerson, email: detailPartner.contactEmail, phone: detailPartner.contactPhone }]
                      ).map((c, i) => (
                        <span key={i} className="detail-contact-pill">{c.name || '—'}</span>
                      ))
                  }
                </div>
                <div className="detail-row"><span>Email</span>
                  <div className="detail-contact-stack">
                    {(detailPartner.contactPersons?.length
                      ? detailPartner.contactPersons
                      : detailPartner.contactEmail
                        ? [{ email: detailPartner.contactEmail }]
                        : []
                    ).map((c, i) => (
                      <span key={i}>{c.email || '—'}</span>
                    ))}
                    {!(detailPartner.contactPersons?.length || detailPartner.contactEmail) && '—'}
                  </div>
                </div>
                <div className="detail-row"><span>Phone</span>
                  <div className="detail-contact-stack">
                    {(detailPartner.contactPersons?.length
                      ? detailPartner.contactPersons
                      : detailPartner.contactPhone
                        ? [{ phone: detailPartner.contactPhone }]
                        : []
                    ).map((c, i) => (
                      <span key={i}>{c.phone || '—'}</span>
                    ))}
                    {!(detailPartner.contactPersons?.length || detailPartner.contactPhone) && '—'}
                  </div>
                </div>
                <div className="detail-row"><span>Implementing Unit</span>{detailPartner.implementingUnit || '—'}</div>
                <div className="detail-row"><span>School Year</span>{detailPartner.schoolYear || '—'}</div>
              </div>
            </section>

            {/* Documents / Agreements */}
            <section className="detail-section">
              <div className="detail-section-title">Documents / Agreements</div>
              {(detailPartner.documents || []).length === 0 ? (
                <p className="detail-empty">No documents on record</p>
              ) : (
                <div className="tag-list">
                  {detailPartner.documents.map(d => (
                    <span key={d} className="tag tag-blue tag-lg">{d}</span>
                  ))}
                  {detailPartner.documentsOther && (
                    <span className="tag tag-blue tag-lg">{detailPartner.documentsOther}</span>
                  )}
                </div>
              )}
              {detailPartner.titleOfAgreement && (
                <p style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>
                  <strong>Title:</strong> {detailPartner.titleOfAgreement}
                </p>
              )}
            </section>

            {/* Areas of Collaboration */}
            <section className="detail-section">
              <div className="detail-section-title">Areas of Collaboration</div>
              {(detailPartner.areasOfCollaboration || []).length === 0 ? (
                <p className="detail-empty">No areas specified</p>
              ) : (
                <div className="tag-list">
                  {detailPartner.areasOfCollaboration.map(a => (
                    <span key={a} className="tag tag-green tag-lg">{a}</span>
                  ))}
                  {detailPartner.areasOther && (
                    <span className="tag tag-green tag-lg">{detailPartner.areasOther}</span>
                  )}
                </div>
              )}
            </section>

            {/* ── Tabbed section: Participants / Events / CHED ── */}
            <section className="detail-section">
              <div className="detail-tabs">
                <button
                  className={`detail-tab${detailTab === 'participants' ? ' active' : ''}`}
                  onClick={() => setDetailTab('participants')}
                >
                  Participants <span className="detail-tab-count">{detailApplicants.length}</span>
                </button>
                <button
                  className={`detail-tab${detailTab === 'events' ? ' active' : ''}`}
                  onClick={() => setDetailTab('events')}
                >
                  Events <span className="detail-tab-count">{detailEvents.length}</span>
                </button>
                <button
                  className={`detail-tab${detailTab === 'ched' ? ' active' : ''}`}
                  onClick={() => setDetailTab('ched')}
                >
                  CHED Activities <span className="detail-tab-count">{detailChed.length}</span>
                </button>
              </div>

              {detailLoading ? (
                <p className="detail-empty">Loading…</p>
              ) : detailTab === 'participants' ? (
                detailApplicants.length === 0 ? (
                  <p className="detail-empty">No participants linked to this partner yet.</p>
                ) : (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Participant</th><th>Type</th><th>School</th>
                          <th>Activity</th><th>Type</th><th>Start</th><th>End</th><th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailApplicants.map((a) => (
                          <tr key={a._id}>
                            <td style={{ fontWeight: 600 }}>{a.studentName}</td>
                            <td>
                              <span className={`mobility-pill ${a.mobilityType?.toLowerCase()}`}>
                                {a.isFaculty ? 'Faculty' : a.mobilityType}
                              </span>
                            </td>
                            <td>{a.school || '—'}</td>
                            <td>{a.programType || '—'}</td>
                            <td>{a.activityType || a.natureOfInvolvement || '—'}</td>
                            <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                              {a.activityStartDate ? a.activityStartDate.slice(0, 10) : (a.dateOfActivity || '—')}
                            </td>
                            <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                              {a.activityEndDate ? a.activityEndDate.slice(0, 10) : '—'}
                            </td>
                            <td>{actStatusBadge(a.activityStatus)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : detailTab === 'events' ? (
                detailEvents.length === 0 ? (
                  <p className="detail-empty">No events linked to this partner yet.</p>
                ) : (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Event Name</th><th>Venue</th><th>Start</th><th>End</th>
                          <th>Role</th><th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailEvents.map((ev) => {
                          const collab = (ev.collaborators || []).find(
                            c => c.partner?.toString() === detailPartner._id || c.partnerName === detailPartner.institutionName
                          );
                          return (
                            <tr key={ev._id}>
                              <td style={{ fontWeight: 600 }}>{ev.eventName}</td>
                              <td>{ev.venue || '—'}</td>
                              <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                                {ev.startDate ? new Date(ev.startDate).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'}
                              </td>
                              <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                                {ev.endDate ? new Date(ev.endDate).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'}
                              </td>
                              <td>{collab?.role || '—'}</td>
                              <td>
                                <span className={`badge ${ev.status === 'Completed' ? 'badge-active' : ev.status === 'Cancelled' ? 'badge-expired' : 'badge-pending'}`}>
                                  {ev.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                detailChed.length === 0 ? (
                  <p className="detail-empty">No CHED activities linked to this partner yet.</p>
                ) : (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Activity Name</th><th>Type</th><th>School Year</th>
                          <th>Deadline</th><th>Ref. No.</th><th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailChed.map((c) => {
                          const statusColors = {
                            Pending:       { bg: '#fef9c3', color: '#a16207' },
                            Submitted:     { bg: '#dbeafe', color: '#1d4ed8' },
                            Approved:      { bg: '#dcfce7', color: '#16a34a' },
                            Rejected:      { bg: '#fee2e2', color: '#dc2626' },
                            'For Revision':{ bg: '#f3e8ff', color: '#7c3aed' },
                          };
                          const sc = statusColors[c.status] || { bg: '#f3f4f6', color: '#6b7280' };
                          return (
                            <tr key={c._id}>
                              <td style={{ fontWeight: 600 }}>{c.activityName}</td>
                              <td>
                                <span style={{ background: '#f3f4f6', color: '#374151', borderRadius: 8, padding: '2px 8px', fontSize: 11, fontWeight: 500 }}>
                                  {c.activityType}
                                </span>
                              </td>
                              <td>{c.schoolYear || '—'}</td>
                              <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                                {c.deadline ? new Date(c.deadline).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'}
                              </td>
                              <td style={{ fontSize: 12 }}>{c.referenceNumber || '—'}</td>
                              <td>
                                <span style={{ background: sc.bg, color: sc.color, borderRadius: 10, padding: '2px 9px', fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>
                                  {c.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              )}
            </section>

            <div className="modal-actions">
              <button className="btn btn-primary" onClick={() => setShowDetails(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Renewal History Modal ──────────────────────────────────────────── */}
      {showHistory && historyPartner && (() => {
        const fmt = (d) => d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

        // Dot color: event = purple, expired = red, pending = amber, default = blue
        const dotClass = (r) => {
          if (r.entryType === 'Event/Activity') return 'ph-tl-dot event';
          if (r.mouStatus === 'Expired' || r.mouStatus === 'No Agreement') return 'ph-tl-dot expired';
          if (r.mouStatus === 'Pending' || r.mouStatus === 'No Activity')  return 'ph-tl-dot pending';
          return 'ph-tl-dot';
        };

        // Year filter uses whichever date field is most relevant for the entry type
        const entryDate = (r) => r.recordedDate || r.dateConducted || r.dateSigned || r.createdAt;

        const renewalYears = [...new Set(
          renewals.map(r => { const d = entryDate(r); return d ? new Date(d).getFullYear() : null; }).filter(Boolean)
        )].sort((a, b) => b - a);

        const filteredRenewals = yearFilter === 'All' ? renewals : renewals.filter(r => {
          const d = entryDate(r);
          return d && new Date(d).getFullYear() === parseInt(yearFilter);
        });

        const isEvent = renewalForm.entryType === 'Event/Activity';

        return (
          <div className="ph-modal-overlay" onClick={closeHistory}>
            <div className="ph-modal" style={{ maxWidth: 760 }} onClick={e => e.stopPropagation()}>
              <div className="ph-modal-header">
                <div>
                  <h3>{historyPartner.institutionName}</h3>
                  <p>{historyPartner.country} · {historyPartner.region} · Current status: {historyPartner.mouStatus || '—'}</p>
                </div>
                <button className="ph-modal-close" onClick={closeHistory}><CloseIcon sx={{ fontSize: 18 }} /></button>
              </div>

              <div className="ph-modal-body">

                {/* ── Toggle button ── */}
                {!showRenewalForm ? (
                  <button
                    className="btn btn-primary"
                    style={{ marginBottom: 20, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    onClick={handleOpenRenewalForm}
                  >
                    <HistoryOutlinedIcon sx={{ fontSize: 15 }} /> Log Entry
                  </button>
                ) : (
                  <div className="ph-log-form">

                    {/* ── Entry type toggle ── */}
                    <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                      {['Renewal', 'Event/Activity'].map(type => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setRenewalForm(f => ({ ...f, entryType: type }))}
                          style={{
                            flex: 1,
                            padding: '7px 0',
                            borderRadius: 8,
                            border: '1px solid',
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.15s',
                            background: renewalForm.entryType === type
                              ? (type === 'Renewal' ? '#2563eb' : '#7c3aed')
                              : '#f9fafb',
                            color: renewalForm.entryType === type ? '#fff' : '#6b7280',
                            borderColor: renewalForm.entryType === type
                              ? (type === 'Renewal' ? '#2563eb' : '#7c3aed')
                              : '#e5e7eb',
                          }}
                        >
                          {type === 'Renewal' ? 'Agreement Renewal' : 'Event / Activity'}
                        </button>
                      ))}
                    </div>

                    <div className="ph-log-form-title">
                      {isEvent ? 'Log an Event / Activity' : 'Log an Agreement Renewal'}
                    </div>

                    {renewalFormError && (
                      <p style={{ color: '#dc2626', fontSize: 12, marginBottom: 10 }}>{renewalFormError}</p>
                    )}

                    <div className="ph-log-grid">
                      {/* ── RENEWAL fields ── */}
                      {!isEvent && <>
                        <div className="ph-log-group ph-log-full">
                          <label>Title of Agreement</label>
                          <input placeholder="e.g. MOU between SMU and…" value={renewalForm.titleOfAgreement}
                            onChange={e => setRenewalForm({ ...renewalForm, titleOfAgreement: e.target.value })} />
                        </div>
                        <div className="ph-log-group">
                          <label>Status</label>
                          <select value={renewalForm.mouStatus} onChange={e => setRenewalForm({ ...renewalForm, mouStatus: e.target.value })}>
                            <option>Active</option><option>Pending</option><option>Expired</option>
                            <option>No Agreement</option><option>No Activity</option>
                          </select>
                        </div>
                        <div className="ph-log-group" />
                        <div className="ph-log-group">
                          <label>Date Signed</label>
                          <input type="date" value={renewalForm.dateSigned}
                            onChange={e => setRenewalForm({ ...renewalForm, dateSigned: e.target.value })} />
                        </div>
                        <div className="ph-log-group">
                          <label>Expiration Date</label>
                          <input type="date" value={renewalForm.expirationDate}
                            onChange={e => setRenewalForm({ ...renewalForm, expirationDate: e.target.value })} />
                        </div>
                        <div className="ph-log-group">
                          <label>Record Date <span style={{ fontWeight: 400, color: '#9ca3af' }}>(for past history)</span></label>
                          <input type="date" value={renewalForm.recordedDate}
                            onChange={e => setRenewalForm({ ...renewalForm, recordedDate: e.target.value })} />
                        </div>
                        <div className="ph-log-group" />
                      </>}

                      {/* ── EVENT / ACTIVITY fields ── */}
                      {isEvent && <>
                        <div className="ph-log-group ph-log-full">
                          <label>Activity Name *</label>
                          <input placeholder="e.g. Partnership with ITS, Joint Seminar 2025" value={renewalForm.activityName}
                            onChange={e => setRenewalForm({ ...renewalForm, activityName: e.target.value })} />
                        </div>
                        <div className="ph-log-group">
                          <label>Activity Type</label>
                          <select value={renewalForm.activityType}
                            onChange={e => setRenewalForm({ ...renewalForm, activityType: e.target.value })}>
                            <option value="">— Select —</option>
                            <option>Joint Program</option>
                            <option>Seminar / Webinar</option>
                            <option>Faculty / Staff Visit</option>
                            <option>Student Exchange</option>
                            <option>Research Collaboration</option>
                            <option>Cultural Exchange</option>
                            <option>Partnership Signing</option>
                            <option>Conference / Forum</option>
                            <option>Other</option>
                          </select>
                        </div>
                        <div className="ph-log-group">
                          <label>Date Conducted *</label>
                          <input type="date" value={renewalForm.dateConducted}
                            onChange={e => setRenewalForm({ ...renewalForm, dateConducted: e.target.value })} />
                        </div>
                        <div className="ph-log-group ph-log-full">
                          <label>Participants Involved</label>
                          <input placeholder="e.g. 12 students, Dean of STEH, 3 faculty members"
                            value={renewalForm.participantsInvolved}
                            onChange={e => setRenewalForm({ ...renewalForm, participantsInvolved: e.target.value })} />
                        </div>
                        <div className="ph-log-group ph-log-full">
                          <label>Description</label>
                          <textarea placeholder="Describe what happened, outcomes, highlights…"
                            value={renewalForm.description}
                            onChange={e => setRenewalForm({ ...renewalForm, description: e.target.value })} />
                        </div>
                      </>}

                      {/* Shared notes field */}
                      <div className="ph-log-group ph-log-full">
                        <label>Notes</label>
                        <textarea placeholder="Optional additional notes…" value={renewalForm.notes}
                          onChange={e => setRenewalForm({ ...renewalForm, notes: e.target.value })} />
                      </div>
                    </div>

                    <div className="ph-log-actions" style={{ gap: 8 }}>
                      <button className="btn btn-outline"
                        onClick={() => { setShowRenewalForm(false); setRenewalFormError(''); }}>
                        Cancel
                      </button>
                      <button className="btn btn-primary" disabled={renewalSaving} onClick={handleSaveRenewal}>
                        {renewalSaving ? 'Saving…' : isEvent ? 'Save Activity' : 'Save Renewal'}
                      </button>
                    </div>
                  </div>
                )}

                {/* ── Timeline header + filters ── */}
                <div className="ph-timeline-header">
                  <div className="ph-timeline-label">
                    Partnership History ({renewalLoading ? '…' : filteredRenewals.length}{yearFilter !== 'All' ? ` in ${yearFilter}` : ' total'})
                  </div>
                  {renewalYears.length > 0 && (
                    <select className="ph-year-filter" value={yearFilter} onChange={e => setYearFilter(e.target.value)}>
                      <option value="All">All Years</option>
                      {renewalYears.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  )}
                </div>

                {/* ── Timeline ── */}
                {renewalLoading ? (
                  <div className="ph-timeline-empty">Loading history…</div>
                ) : renewals.length === 0 ? (
                  <div className="ph-timeline-empty">
                    No entries yet. Click "Log Entry" to record a renewal or activity.
                  </div>
                ) : filteredRenewals.length === 0 ? (
                  <div className="ph-timeline-empty">No records for {yearFilter}.</div>
                ) : (
                  <div className="ph-timeline">
                    {filteredRenewals.map((r, idx) => {
                      const isEv = r.entryType === 'Event/Activity';
                      return (
                        <div className="ph-tl-item" key={r._id}>
                          <div className={dotClass(r)} />
                          <div className="ph-tl-card">
                            <div className="ph-tl-card-top">
                              <span className="ph-tl-title">
                                {isEv
                                  ? (r.activityName || `Activity #${filteredRenewals.length - idx}`)
                                  : (r.titleOfAgreement || `Renewal #${filteredRenewals.length - idx}`)}
                              </span>
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                                <span className={`ph-tl-type-badge ${isEv ? 'event' : 'renewal'}`}>
                                  {isEv ? 'Activity' : 'Renewal'}
                                </span>
                                {!isEv && (
                                  <span className={`badge ${r.mouStatus === 'Active' ? 'badge-active' : r.mouStatus === 'Expired' || r.mouStatus === 'No Agreement' ? 'badge-expired' : 'badge-pending'}`}>
                                    {r.mouStatus}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Meta row */}
                            <div className="ph-tl-meta">
                              {isEv ? (
                                <>
                                  {r.activityType && <span><strong>Type:</strong> {r.activityType}</span>}
                                  <span><strong>Date:</strong> {fmt(r.dateConducted)}</span>
                                  {r.participantsInvolved && <span><strong>Participants:</strong> {r.participantsInvolved}</span>}
                                </>
                              ) : (
                                <>
                                  {r.recordedDate && <span><strong>Record Date:</strong> {fmt(r.recordedDate)}</span>}
                                  <span><strong>Signed:</strong> {fmt(r.dateSigned)}</span>
                                  <span><strong>Expires:</strong> {fmt(r.expirationDate)}</span>
                                </>
                              )}
                            </div>

                            {/* Activity type chip */}
                            {isEv && r.activityType && (
                              <span className="ph-tl-activity-type">{r.activityType}</span>
                            )}

                            {/* Document tags (Renewal only) */}
                            {!isEv && (r.documents || []).length > 0 && (
                              <div className="ph-tl-tags">
                                {r.documents.map(d => (
                                  <span key={d} className="ph-tl-tag">
                                    {d.replace('Memorandum of ', '').replace(' (MOU)', ' MOU').replace(' (MOA)', ' MOA')}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Description (Event only) */}
                            {isEv && r.description && (
                              <div className="ph-tl-notes">{r.description}</div>
                            )}

                            {/* Notes */}
                            {r.notes && <div className="ph-tl-notes" style={{ marginTop: isEv && r.description ? 4 : 0 }}>{r.notes}</div>}

                            <div className="ph-tl-footer">
                              <span>
                                Logged {fmt(r.createdAt)}{r.renewedByName ? ` by ${r.renewedByName}` : ''}
                              </span>
                              <button className="ph-tl-delete" title="Delete this record"
                                onClick={() => handleDeleteRenewal(r._id)}>
                                <DeleteForeverOutlinedIcon sx={{ fontSize: 14 }} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="ph-modal-footer">
                <button className="btn btn-outline" onClick={() => { closeHistory(); setShowDetails(true); }}>
                  ← Back to Partner
                </button>
                <button className="btn btn-primary" onClick={closeHistory}>Close</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Add / Edit Modal (Multi-Step) ── */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal modal-wide" onClick={e => e.stopPropagation()}>

            {/* Header */}
            <div className="modal-header">
              <div>
                <h3>{editTarget ? 'Edit Partner' : 'Add New Partner'}</h3>
                <p style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                  Register an academic partner institution
                </p>
              </div>
              <button className="modal-close" onClick={() => setShowModal(false)}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            {/* Progress bar */}
            <div className="msw-progress">
              {PARTNER_STEPS.map((_, i) => (
                <div key={i} className={`msw-seg${step > i + 1 ? ' done' : step === i + 1 ? ' active' : ''}`} />
              ))}
            </div>

            {/* Step meta */}
            <div className="msw-meta">
              <span>Step {step} of {PARTNER_STEPS.length}</span>
              <span className="msw-step-name">{PARTNER_STEPS[step - 1]}</span>
            </div>

            {/* Step body */}
            <div className="msw-modal-body" style={{ paddingBottom: 4 }}>

              {/* ── Step 1: Basic Information ── */}
              {step === 1 && (
                <>
                  <div className="msw-title">1. Basic Information</div>
                  <div className="form-grid">
                    <div className={`form-group form-full${stepErrors.institutionName ? ' msw-input-error' : ''}`}>
                      <label>Institution Name *</label>
                      <input placeholder="Enter institution name" value={form.institutionName}
                        onChange={e => setForm({ ...form, institutionName: e.target.value })} />
                      {stepErrors.institutionName && <span className="msw-field-error">{stepErrors.institutionName}</span>}
                    </div>
                    <div className="form-group form-full">
                      <label>Website</label>
                      <input
                        type="url"
                        placeholder="https://www.institution.edu"
                        value={form.website}
                        onChange={e => setForm({ ...form, website: e.target.value })}
                      />
                    </div>
                    <div className={`form-group${stepErrors.country ? ' msw-input-error' : ''}`}>
                      <label>Country *</label>
                      <input placeholder="e.g. Thailand, Belgium" value={form.country}
                        onChange={e => setForm({ ...form, country: e.target.value })} />
                      {stepErrors.country && <span className="msw-field-error">{stepErrors.country}</span>}
                    </div>
                    <div className="form-group">
                      <label>Region *</label>
                      <select value={form.region} onChange={e => setForm({ ...form, region: e.target.value })}>
                        <option>Asia</option><option>Europe</option><option>Americas</option>
                        <option>Africa</option><option>Oceania</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Status</label>
                      <select value={form.mouStatus} onChange={e => setForm({ ...form, mouStatus: e.target.value })}>
                        <option>Active</option><option>Pending</option><option>Expired</option>
                        <option>No Agreement</option><option>No Activity</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>School Year</label>
                      <input placeholder="e.g. 2024–2025" value={form.schoolYear}
                        onChange={e => setForm({ ...form, schoolYear: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label>Date Signed</label>
                      <input type="date" value={form.dateSigned}
                        onChange={e => setForm({ ...form, dateSigned: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label>Expiration Date</label>
                      <input type="date" value={form.expirationDate}
                        onChange={e => setForm({ ...form, expirationDate: e.target.value })} />
                    </div>
                  </div>
                </>
              )}

              {/* ── Step 2: Documents & Agreements ── */}
              {step === 2 && (
                <>
                  <div className="msw-title">2. Documents & Agreements</div>
                  <div className="form-grid">
                    <div className="form-group form-full">
                      <label>Documents / Agreements</label>
                      <MultiSelect options={DOCUMENT_OPTIONS} selected={form.documents}
                        onChange={vals => setForm({ ...form, documents: vals })}
                        placeholder="Select document types…" allowOther
                        otherValue={form.documentsOther}
                        onOtherChange={v => setForm({ ...form, documentsOther: v })} />
                    </div>
                    <div className="form-group form-full">
                      <label>Title of Agreement</label>
                      <input placeholder="Full title of the signed document" value={form.titleOfAgreement}
                        onChange={e => setForm({ ...form, titleOfAgreement: e.target.value })} />
                    </div>
                    <div className="form-group form-full">
                      <label>Areas of Collaboration</label>
                      <MultiSelect options={COLLAB_OPTIONS} selected={form.areasOfCollaboration}
                        onChange={vals => setForm({ ...form, areasOfCollaboration: vals })}
                        placeholder="Select collaboration areas…" allowOther
                        otherValue={form.areasOther}
                        onOtherChange={v => setForm({ ...form, areasOther: v })} />
                    </div>
                    <div className="form-group form-full">
                      <label>Discipline Covered <span style={{ fontSize: 11, color: '#9ca3af' }}>(comma-separated)</span></label>
                      <input placeholder="e.g. Business Management, Teacher Education, IT"
                        value={form.disciplineCovered}
                        onChange={e => setForm({ ...form, disciplineCovered: e.target.value })} />
                    </div>
                    <div className="form-group form-full">
                      <label>Nature of Cooperation</label>
                      <textarea rows={3} value={form.natureOfCooperation}
                        onChange={e => setForm({ ...form, natureOfCooperation: e.target.value })} />
                    </div>
                  </div>
                </>
              )}

              {/* ── Step 3: Contact & Compliance ── */}
              {step === 3 && (
                <>
                  <div className="msw-title">3. Contact & Compliance</div>
                  <div className="form-grid">
                    <div className="form-section-label">Contact Details</div>
                    <div className="form-group form-full">
                      <div className="contact-persons-list">
                        {form.contactPersons.map((cp, idx) => (
                          <div key={idx} className="contact-person-row">
                            <div className="contact-person-index">{idx + 1}</div>
                            <div className="contact-person-fields">
                              <div className="contact-person-field-group">
                                <label>Name</label>
                                <input
                                  placeholder="Full name"
                                  value={cp.name}
                                  pattern="[A-Za-zÀ-ÿ\s\.\,\-]+"
                                  title="Text characters only"
                                  onChange={e => {
                                    const updated = form.contactPersons.map((c, i) => i === idx ? { ...c, name: e.target.value } : c);
                                    setForm({ ...form, contactPersons: updated });
                                  }}
                                />
                              </div>
                              <div className="contact-person-field-group">
                                <label>Email</label>
                                <input
                                  type="email"
                                  placeholder="email@example.com"
                                  value={cp.email}
                                  onChange={e => {
                                    const updated = form.contactPersons.map((c, i) => i === idx ? { ...c, email: e.target.value } : c);
                                    setForm({ ...form, contactPersons: updated });
                                  }}
                                />
                              </div>
                              <div className="contact-person-field-group">
                                <label>Phone</label>
                                <input
                                  inputMode="tel"
                                  placeholder="+1 234 567 8900"
                                  value={cp.phone}
                                  onChange={e => {
                                    const v = e.target.value.replace(/[^0-9+\-() ]/g, '');
                                    const updated = form.contactPersons.map((c, i) => i === idx ? { ...c, phone: v } : c);
                                    setForm({ ...form, contactPersons: updated });
                                  }}
                                />
                              </div>
                            </div>
                            {form.contactPersons.length > 1 && (
                              <button
                                type="button"
                                className="contact-remove-btn"
                                title="Remove contact"
                                onClick={() => {
                                  const updated = form.contactPersons.filter((_, i) => i !== idx);
                                  setForm({ ...form, contactPersons: updated });
                                }}
                              >
                                <CloseIcon sx={{ fontSize: 14 }} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="contact-add-btn"
                        onClick={() => setForm({ ...form, contactPersons: [...form.contactPersons, { ...EMPTY_CONTACT }] })}
                      >
                        <AddOutlinedIcon sx={{ fontSize: 14 }} /> Add Contact Person
                      </button>
                    </div>
                    <div className="form-section-label">CHED & Compliance</div>
                    <div className="form-group">
                      <label>Implementing Unit</label>
                      <input placeholder="e.g. IO, STEH, SHANS, SAB, SEAIT" value={form.implementingUnit}
                        onChange={e => setForm({ ...form, implementingUnit: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label>CHED IAS Date Registered</label>
                      <input type="date" value={form.chedIASDateRegistered}
                        onChange={e => setForm({ ...form, chedIASDateRegistered: e.target.value })} />
                    </div>
                    <div className="form-group form-full">
                      <label>Google Maps Link <span style={{ fontSize: 11, color: '#9ca3af' }}>(auto-extracts coordinates)</span></label>
                      <input placeholder="https://maps.app.goo.gl/… or full Google Maps URL"
                        value={form.googleMapsLink || ''}
                        onChange={e => setForm({ ...form, googleMapsLink: e.target.value })} />
                    </div>
                    <div className="form-group form-full checkboxes-row" style={{ paddingTop: 4 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                        <input type="checkbox" checked={form.withEvidence}
                          onChange={e => setForm({ ...form, withEvidence: e.target.checked })} />
                        With Evidence
                      </label>
                    </div>
                  </div>
                </>
              )}

              {/* ── Step 4: Notes & Review ── */}
              {step === 4 && (
                <>
                  <div className="msw-title">4. Notes</div>
                  <div className="form-grid">
                    <div className="form-group form-full">
                      <label>Notes</label>
                      <textarea rows={4} value={form.notes}
                        onChange={e => setForm({ ...form, notes: e.target.value })} />
                    </div>
                  </div>

                  {/* Summary review */}
                  <div style={{ marginTop: 16, background: '#f9fafb', borderRadius: 8, padding: '14px 16px', border: '1px solid #e5e7eb' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Review Summary</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 20px', fontSize: 13 }}>
                      <div><span style={{ color: '#9ca3af' }}>Institution: </span>{form.institutionName || '—'}</div>
                      <div><span style={{ color: '#9ca3af' }}>Country: </span>{form.country || '—'}</div>
                      <div><span style={{ color: '#9ca3af' }}>Region: </span>{form.region || '—'}</div>
                      <div><span style={{ color: '#9ca3af' }}>Status: </span>{form.mouStatus || '—'}</div>
                      <div><span style={{ color: '#9ca3af' }}>Documents: </span>{form.documents?.length || 0} selected</div>
                      <div><span style={{ color: '#9ca3af' }}>Areas: </span>{form.areasOfCollaboration?.length || 0} selected</div>
                      <div><span style={{ color: '#9ca3af' }}>Contact(s): </span>{form.contactPersons.filter(c => c.name.trim()).length || '—'}</div>
                      <div><span style={{ color: '#9ca3af' }}>Expiry: </span>{form.expirationDate || '—'}</div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer navigation */}
            <div className="msw-footer">
              {step > 1 && (
                <button className="msw-back" type="button" onClick={() => { setStep(s => s - 1); setStepErrors({}); }}>
                  ← Back
                </button>
              )}
              {step < PARTNER_STEPS.length ? (
                <button className="msw-next" type="button" onClick={handlePartnerNext}>
                  Next Step →
                </button>
              ) : (
                <button className="msw-submit" type="button" disabled={saving} onClick={handleSave}>
                  {saving ? 'Saving…' : editTarget ? 'Update Partner' : 'Add Partner'}
                </button>
              )}
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
