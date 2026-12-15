import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { notifyMutated } from '../utils/notifyMutated';
import { ViewBtn, EditBtn, DeleteBtn } from '../components/TableActions';
import { SkeletonTableRows, SkeletonDetailRows } from '../components/Skeleton';
import MultiSelect from '../components/MultiSelect';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import ConfirmDialog from '../components/ConfirmDialog';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CloseIcon from '@mui/icons-material/Close';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import useDebounce from '../hooks/useDebounce';
import MultiSearchInput from '../components/MultiSearchInput';
import { useAuth } from '../context/AuthContext';
import CountrySelect from '../components/CountrySelect';
import DialCodeSelect from '../components/DialCodeSelect';
import './Partners.css';
import '../components/MultiStepModal.css';
import './PartnerHistory.css';
import downloadCSV from '../utils/downloadCSV';

// Constants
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
  Planned:   { bg: '#d1d5e8', color: '#292974' },
  Ongoing:   { bg: '#dcfce7', color: '#16a34a' },
  Completed: { bg: '#f3f4f6', color: '#6b7280' },
};

const EMPTY_CONTACT = { name: '', email: '', phone: '', phoneCountryCode: '' };

const EMPTY_FORM = {
  institutionName: '', country: '', region: 'Asia',
  documents: [], documentsOther: '',
  areasOfCollaboration: [], areasOther: '',
  titleOfAgreement: '',
  mouStatus: 'Active', dateSigned: '', expirationDate: '',
  contactPersons: [{ ...EMPTY_CONTACT }],
  preferredContact: [],
  disciplineCovered: '',
  natureOfCooperation: '',
  implementingUnit: '', withEvidence: false,
  chedIASDateRegistered: '',
  schoolYear: '', googleMapsLink: '', latitude: '', longitude: '', notes: '', website: '',
};

// Helpers
const statusBadge = (s) => {
  const map = {
    Active:           'badge-active',
    'Expiring Soon':  'badge-expiring',
    Pending:          'badge-pending',
    Expired:          'badge-expired',
    'No Agreement':   'badge-expired',
    'No Activity':    'badge-pending',
    Terminated:       'badge-terminated',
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

// Component
export default function Partners() {
  const [partners, setPartners] = useState([]);
  const [confirmDlg, setConfirmDlg] = useState(null);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const isViewer = user?.role === 'viewer';
  const isAdmin  = user?.role === 'admin';
  const isStaffOrAdmin = user?.role === 'admin' || user?.role === 'staff';
  const navigate = useNavigate();
  const { search: locationSearch } = useLocation();
  const [search, setSearch] = useState('');
  const [searchTerms, setSearchTerms] = useState([]);
  const debouncedSearch = useDebounce(search, 400);
  const [region, setRegion] = useState('All');
  const [status, setStatus] = useState('All');
  const [sort,   setSort]   = useState('name-asc');

  // Add / Edit modal
  const [showModal, setShowModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [step, setStep] = useState(1);
  const [stepErrors, setStepErrors] = useState({});
  const [locationMode, setLocationMode] = useState('link'); // 'link' | 'latlng'

  // School year validation
  const isValidSchoolYear = (v) => { const m = /^(\d{4})-(\d{4})$/.exec(v); return m && parseInt(m[2]) === parseInt(m[1]) + 1; };
  const [schoolYearError, setSchoolYearError] = useState('');

  // Partner Details view modal
  const [showDetails, setShowDetails] = useState(false);
  const [detailPartner, setDetailPartner] = useState(null);
  const [detailApplicants, setDetailApplicants] = useState([]);
  const [detailEvents, setDetailEvents] = useState([]);
  const [detailDocs, setDetailDocs] = useState([]);
  const [detailTab, setDetailTab] = useState('participants'); // 'participants' | 'events' | 'docs'
  const [detailLoading, setDetailLoading] = useState(false);

  // Renewal History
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

  // Termination modal
  const [showTerminateModal, setShowTerminateModal] = useState(false);
  const [terminateTarget,    setTerminateTarget]    = useState(null);
  const [terminateReason,    setTerminateReason]    = useState('');
  const [terminateSaving,    setTerminateSaving]    = useState(false);

  // fetch partners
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

  // Auto-open from URL ?open=[id]
  useEffect(() => {
    if (loading || partners.length === 0) return;
    const openId = new URLSearchParams(locationSearch).get('open');
    if (!openId) return;
    const match = partners.find(p => p._id === openId);
    if (match) {
      openDetails(match);
      navigate(window.location.pathname, { replace: true });
    }
  }, [loading, partners, locationSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearch = (e) => { e.preventDefault(); };

  // open partner details modal
  const openDetails = async (p) => {
    setDetailPartner(p);
    setShowDetails(true);
    setDetailTab('participants');
    setDetailApplicants([]);
    setDetailEvents([]);
    setDetailDocs([]);
    setDetailLoading(true);
    try {
      const [appRes, evRes, docsRes] = await Promise.all([
        api.get(`/partners/${p._id}/applicants`),
        api.get(`/partners/${p._id}/events`),
        api.get(`/partners/${p._id}/documents`),
      ]);
      setDetailApplicants(appRes.data);
      setDetailEvents(evRes.data);
      setDetailDocs(docsRes.data);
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

  // open history modal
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
      if (res.data?.offlineQueued || res.data?.idempotentReplay) {
        setShowRenewalForm(false);
        setRenewalForm(EMPTY_RENEWAL_FORM);
        return;
      }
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
    setConfirmDlg({
      message: 'Are you sure you want to delete this renewal record?',
      onConfirm: async () => {
        setConfirmDlg(null);
        try {
          await api.delete(`/partners/${historyPartner._id}/renewals/${renewalId}`);
          setHistoryRenewals(prev => prev.filter(r => r._id !== renewalId));
        } catch (err) { console.error(err); }
      },
    });
  };

  // open add modal
  const openAdd = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setStep(1);
    setStepErrors({});
    setSaveError('');
    setLocationMode('link');
    setShowModal(true);
  };

  const openEdit = (p) => {
    setEditTarget(p);
    // handle legacy contact format
    let contactPersons = Array.isArray(p.contactPersons) && p.contactPersons.length
      ? p.contactPersons.map(c => ({ name: c.name || '', email: c.email || '', phone: c.phone || '', phoneCountryCode: c.phoneCountryCode || '' }))
      : [{ name: p.contactPerson || '', email: p.contactEmail || '', phone: p.contactPhone || '', phoneCountryCode: '' }];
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
      preferredContact: Array.isArray(p.preferredContact)
        ? p.preferredContact
        : (p.preferredContact ? [p.preferredContact] : []),
      contactPersons,
    });
    setStep(1);
    setStepErrors({});
    setSaveError('');
    // auto-select location mode
    setLocationMode(p.latitude && p.longitude ? 'latlng' : 'link');
    setShowModal(true);
  };

  // save partner
  const handleSave = async () => {
    if (form.schoolYear && !isValidSchoolYear(form.schoolYear)) {
      setSchoolYearError('Format must be YYYY-YYYY (consecutive years, e.g. 2026-2027)');
      return;
    }
    setSaving(true);
    try {
      // remove empty contact rows
      const contactPersons = form.contactPersons.filter(
        c => c.name.trim() || c.email.trim() || c.phone.trim()
      );
      const payload = {
        ...form,
        contactPersons,
      // keep legacy fields in sync
        contactPerson: contactPersons[0]?.name  || '',
        contactEmail:  contactPersons[0]?.email || '',
        contactPhone:  contactPersons[0]?.phone || '',
        disciplineCovered: form.disciplineCovered
          ? form.disciplineCovered.split(',').map(a => a.trim()).filter(Boolean)
          : [],
        preferredContact: Array.isArray(form.preferredContact) ? form.preferredContact : (form.preferredContact ? [form.preferredContact] : []),
      };
      if (editTarget) {
        await api.put(`/partners/${editTarget._id}`, payload);
      } else {
        await api.post('/partners', payload);
      }
      setShowModal(false);
      setStep(1);
      setSaveError('');
      setSchoolYearError('');
      fetchPartners();
    } catch (err) {
      setSaveError(err.response?.data?.message || 'Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setConfirmDlg({
      message: 'Are you sure you want to delete this partner? This cannot be undone.',
      onConfirm: async () => { setConfirmDlg(null); await api.delete(`/partners/${id}`); fetchPartners(); },
    });
  };

  const openTerminate = (p) => {
    setTerminateTarget(p);
    setTerminateReason('');
    setShowTerminateModal(true);
  };

  const handleTerminate = async () => {
    if (!terminateTarget) return;
    setTerminateSaving(true);
    try {
      const res = await api.put(`/partners/${terminateTarget._id}/terminate`, {
        terminationDate:   new Date().toISOString(),
        terminationReason: terminateReason,
      });
      setShowTerminateModal(false);
      setTerminateTarget(null);
      setTerminateReason('');
      // Refresh detail panel if it's open for this partner
      if (!res.data?.offlineQueued && !res.data?.idempotentReplay
        && showDetails && detailPartner?._id === terminateTarget._id) {
        setDetailPartner(res.data);
      }
      fetchPartners();
    } catch (err) {
      console.error(err);
    } finally {
      setTerminateSaving(false);
    }
  };

  // multi-term client-side filter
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

  const paginated  = filteredPartners;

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

  // Render
  return (
    <div className="partners-page">
      <ConfirmDialog open={!!confirmDlg} title="Confirm Delete" message={confirmDlg?.message} onConfirm={confirmDlg?.onConfirm} onCancel={() => setConfirmDlg(null)} />

      {/* Filters */}
      <div className="partners-filters card">
        <form className="filter-row" onSubmit={handleSearch}>
          <MultiSearchInput
            terms={searchTerms}
            onTerms={(t) => { setSearchTerms(t); }}
            inputValue={search}
            onInput={(v) => { setSearch(v); }}
            placeholder="Search institution— (Enter to add)"
          />
          <select value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="All">Region: All</option>
            <option>Asia</option><option>Europe</option><option>Americas</option>
            <option>Africa</option><option>Oceania</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="All">Status: All</option>
            <option>Active</option><option>Expiring Soon</option><option>Pending</option><option>Expired</option>
            <option>No Agreement</option><option>No Activity</option><option>Terminated</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="name-asc">Sort: Name A?Z</option>
            <option value="name-desc">Sort: Name Z?A</option>
            <option value="dateSigned-desc">Date Signed (Newest)</option>
            <option value="dateSigned-asc">Date Signed (Oldest)</option>
            <option value="added-desc">Date Added (Newest)</option>
            <option value="added-asc">Date Added (Oldest)</option>
          </select>
          <span className="filter-count">{filteredPartners.length} result{filteredPartners.length !== 1 ? 's' : ''}{allTerms.length > 0 ? ` for ${allTerms.length} term${allTerms.length !== 1 ? 's' : ''}` : ''}</span>
          <button className="btn btn-outline btn-sm" type="button" style={{ marginLeft: 'auto' }} onClick={() => downloadCSV('reports/export/partners', 'partners.csv')}>
            <FileDownloadOutlinedIcon sx={{ fontSize: 14 }} /> Export
          </button>
          {isStaffOrAdmin && (
            <button className="btn btn-primary btn-sm" type="button" onClick={openAdd}>
              <AddOutlinedIcon sx={{ fontSize: 14 }} /> Add Partner
            </button>
          )}
          <button type="submit" className="btn btn-primary btn-sm" style={{ display: 'none' }}>
            <SearchOutlinedIcon sx={{ fontSize: 14 }} /> Search
          </button>
        </form>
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
                <th>Expiry</th>
                <th>People</th>
                <th>Contact Person</th>
                <th>Website</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonTableRows rows={8} cols={10} />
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
                      <div className="tag-list tag-list-cell">
                        {(p.documents || []).slice(0, 1).map(d => (
                          <span key={d} className="tag tag-blue">{d.replace('Memorandum of ', '').replace(' (MOU)', ' MOU').replace(' (MOA)', ' MOA')}</span>
                        ))}
                        {(p.documents || []).length > 1 && (
                          <span className="tag tag-grey">+{p.documents.length - 1}</span>
                        )}
                        {!(p.documents || []).length && '—'}
                      </div>
                    </td>
                    <td>
                      <div className="tag-list tag-list-cell">
                        {(p.areasOfCollaboration || []).slice(0, 1).map(a => (
                          <span key={a} className="tag tag-green">{a}</span>
                        ))}
                        {(p.areasOfCollaboration || []).length > 1 && (
                          <span className="tag tag-grey">+{p.areasOfCollaboration.length - 1}</span>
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
                    </td>                    <td>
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

        {/* Count footer */}
        <div className="table-footer">
          <span className="table-count">
            {filteredPartners.length} institution{filteredPartners.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Partner Details Modal */}
      {showDetails && detailPartner && (
        <div className="modal-overlay" onClick={() => setShowDetails(false)}>
          <div className="modal modal-wide modal-partner-details" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{detailPartner.institutionName}</h3>
                <p style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                  {detailPartner.country} — {detailPartner.region}
                </p>
              </div>
              <div className="modal-header-actions">
                <button
                  className="action-btn"
                  title="View on Global Map"
                  onClick={() => { setShowDetails(false); navigate(`/globalmap?partner=${detailPartner._id}`); }}
                >
                  <PublicOutlinedIcon sx={{ fontSize: 16 }} />
                </button>
                <button
                  className="action-btn"
                  title="Renewal History"
                  onClick={() => openHistory(detailPartner)}
                >
                  <HistoryOutlinedIcon sx={{ fontSize: 16 }} />
                </button>
                {isStaffOrAdmin && <EditBtn onClick={() => { setShowDetails(false); openEdit(detailPartner); }} />}
                {isAdmin && <DeleteBtn onClick={() => { handleDelete(detailPartner._id); setShowDetails(false); }} />}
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
                        ? [{ phone: detailPartner.contactPhone, phoneCountryCode: '' }]
                        : []
                    ).map((c, i) => (
                      <span key={i}>
                        {c.phoneCountryCode && c.phone
                          ? `${c.phoneCountryCode} ${c.phone}`
                          : c.phone || '—'}
                      </span>
                    ))}
                    {!(detailPartner.contactPersons?.length || detailPartner.contactPhone) && '—'}
                  </div>
                </div>
                <div className="detail-row"><span>Preferred Contact</span>{
                  Array.isArray(detailPartner.preferredContact)
                    ? (detailPartner.preferredContact.length ? detailPartner.preferredContact.join(', ') : '—')
                    : (detailPartner.preferredContact || '—')
                }</div>
                <div className="detail-row"><span>Implementing Unit</span>{detailPartner.implementingUnit || '—'}</div>
                <div className="detail-row"><span>School Year</span>{detailPartner.schoolYear || '—'}</div>
                {detailPartner.mouStatus === 'Terminated' && (
                  <>
                    <div className="detail-row"><span>Termination Date</span>{detailPartner.terminationDate ? new Date(detailPartner.terminationDate).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'}</div>
                    <div className="detail-row"><span>Termination Reason</span>{detailPartner.terminationReason || '—'}</div>
                  </>
                )}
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

            {/* Tabbed section: Participants / Events / CHED */}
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
                  className={`detail-tab${detailTab === 'docs' ? ' active' : ''}`}
                  onClick={() => setDetailTab('docs')}
                >
                  Documents <span className="detail-tab-count">{detailDocs.length}</span>
                </button>
              </div>

              {detailLoading ? (
                <SkeletonDetailRows rows={5} />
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
                            <td style={{ fontWeight: 600 }}>
                              <button
                                className="td-name-link"
                                style={{ fontWeight: 600 }}
                                onClick={() => { setShowDetails(false); navigate(`/applicants?open=${a._id}`); }}
                                title="View participant"
                              >
                                {a.studentName}
                                <OpenInNewOutlinedIcon sx={{ fontSize: 12, marginLeft: 4, opacity: 0.5 }} />
                              </button>
                            </td>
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
                              <td style={{ fontWeight: 600 }}>
                                <button
                                  className="td-name-link"
                                  style={{ fontWeight: 600 }}
                                  onClick={() => { setShowDetails(false); navigate(`/events?open=${ev._id}`); }}
                                  title="View event"
                                >
                                  {ev.eventName}
                                  <OpenInNewOutlinedIcon sx={{ fontSize: 12, marginLeft: 4, opacity: 0.5 }} />
                                </button>
                              </td>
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
                detailDocs.length === 0 ? (
                  <p className="detail-empty">No documents linked to this partner yet.</p>
                ) : (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Document Name</th><th>Type</th><th>Status</th>
                          <th>School Year</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailDocs.map((d) => (
                          <tr key={d._id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/docuhub?open=${d._id}`)}>
                            <td style={{ fontWeight: 600, color: '#292974' }}>{d.documentName}</td>
                            <td>
                              <span style={{ background: '#f3f4f6', color: '#374151', borderRadius: 8, padding: '2px 8px', fontSize: 11, fontWeight: 500 }}>
                                {d.type}
                              </span>
                            </td>
                            <td>
                              <span style={{
                                background: d.status === 'Signed' || d.status === 'Submitted' ? '#dcfce7' : d.status === 'Expired' ? '#fee2e2' : '#d1d5e8',
                                color:      d.status === 'Signed' || d.status === 'Submitted' ? '#16a34a' : d.status === 'Expired' ? '#dc2626' : '#292974',
                                borderRadius: 10, padding: '2px 9px', fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
                              }}>{d.status}</span>
                            </td>
                            <td>{d.schoolYear || d.year || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}
            </section>

            <div className="modal-actions">
              {isStaffOrAdmin && detailPartner.mouStatus !== 'Terminated' && (
                <button
                  className="btn btn-danger-outline"
                  style={{ marginRight: 'auto' }}
                  onClick={() => openTerminate(detailPartner)}
                >
                  Terminate Partnership
                </button>
              )}
              <button className="btn btn-primary" onClick={() => setShowDetails(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Renewal History Modal */}
      {showHistory && historyPartner && (() => {
        const fmt = (d) => d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

        // Dot color: expired = red, pending = amber, default = blue
        const dotClass = (r) => {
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
                  <p>{historyPartner.country} — {historyPartner.region} — Current status: {historyPartner.mouStatus || '—'}</p>
                </div>
                <button className="ph-modal-close" onClick={closeHistory}><CloseIcon sx={{ fontSize: 18 }} /></button>
              </div>

              <div className="ph-modal-body">

                {/* Toggle button */}
                {!showRenewalForm && isStaffOrAdmin ? (
                  <button
                    className="btn btn-primary"
                    style={{ marginBottom: 20, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    onClick={handleOpenRenewalForm}
                  >
                    <HistoryOutlinedIcon sx={{ fontSize: 15 }} /> Partnership History
                  </button>
                ) : showRenewalForm ? (
                  <div className="ph-log-form">

                    <div className="ph-log-form-title">Log an Agreement Renewal</div>

                    {renewalFormError && (
                      <p style={{ color: '#dc2626', fontSize: 12, marginBottom: 10 }}>{renewalFormError}</p>
                    )}

                    <div className="ph-log-grid">
                      <div className="ph-log-group ph-log-full">
                        <label>Title of Agreement</label>
                        <input placeholder="e.g. MOU between SMU and—" value={renewalForm.titleOfAgreement}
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
                      <div className="ph-log-group ph-log-full">
                        <label>Notes</label>
                        <textarea placeholder="Optional notes about this renewal—" value={renewalForm.notes}
                          onChange={e => setRenewalForm({ ...renewalForm, notes: e.target.value })} />
                      </div>
                    </div>

                    <div className="ph-log-actions" style={{ gap: 8 }}>
                      <button className="btn btn-outline"
                        onClick={() => { setShowRenewalForm(false); setRenewalFormError(''); }}>
                        Cancel
                      </button>
                      <button className="btn btn-primary" disabled={renewalSaving} onClick={handleSaveRenewal}>
                        {renewalSaving ? 'Saving—' : 'Save Renewal'}
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Timeline header + filters */}
                <div className="ph-timeline-header">
                  <div className="ph-timeline-label">
                    Partnership History ({renewalLoading ? '—' : filteredRenewals.length}{yearFilter !== 'All' ? ` in ${yearFilter}` : ' total'})
                  </div>
                  {renewalYears.length > 0 && (
                    <select className="ph-year-filter" value={yearFilter} onChange={e => setYearFilter(e.target.value)}>
                      <option value="All">All Years</option>
                      {renewalYears.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  )}
                </div>

                {/* Timeline */}
                {renewalLoading ? (
                  <div className="ph-timeline-empty">Loading history—</div>
                ) : renewals.length === 0 ? (
                  <div className="ph-timeline-empty">
                    No entries yet. Click "Partnership History" to record a renewal.
                  </div>
                ) : filteredRenewals.length === 0 ? (
                  <div className="ph-timeline-empty">No records for {yearFilter}.</div>
                ) : (
                  <div className="ph-timeline">
                    {filteredRenewals.map((r, idx) => (
                      <div className="ph-tl-item" key={r._id}>
                        <div className={dotClass(r)} />
                        <div className="ph-tl-card">
                          <div className="ph-tl-card-top">
                            <span className="ph-tl-title">
                              {r.titleOfAgreement || `Renewal #${filteredRenewals.length - idx}`}
                            </span>
                            <span className={`badge ${r.mouStatus === 'Active' ? 'badge-active' : r.mouStatus === 'Expired' || r.mouStatus === 'No Agreement' ? 'badge-expired' : 'badge-pending'}`}>
                              {r.mouStatus}
                            </span>
                          </div>

                          <div className="ph-tl-meta">
                            {r.recordedDate && <span><strong>Record Date:</strong> {fmt(r.recordedDate)}</span>}
                            <span><strong>Signed:</strong> {fmt(r.dateSigned)}</span>
                            <span><strong>Expires:</strong> {fmt(r.expirationDate)}</span>
                          </div>

                          {(r.documents || []).length > 0 && (
                            <div className="ph-tl-tags">
                              {r.documents.map(d => (
                                <span key={d} className="ph-tl-tag">
                                  {d.replace('Memorandum of ', '').replace(' (MOU)', ' MOU').replace(' (MOA)', ' MOA')}
                                </span>
                              ))}
                            </div>
                          )}

                          {r.notes && <div className="ph-tl-notes">{r.notes}</div>}

                          <div className="ph-tl-footer">
                            <span>
                              Logged {fmt(r.createdAt)}{r.renewedByName ? ` by ${r.renewedByName}` : ''}
                            </span>
                            {isStaffOrAdmin && (
                              <button className="ph-tl-delete" title="Delete this record"
                                onClick={() => handleDeleteRenewal(r._id)}>
                                <DeleteForeverOutlinedIcon sx={{ fontSize: 14 }} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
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

      {/* Add / Edit Modal (Multi-Step) */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal modal-wide" onClick={e => e.stopPropagation()}>

            {/* Header */}
            <div className="modal-header">
              <div>
                <h3>{editTarget ? 'Edit Partner' : 'Add New Partner'}</h3>
                <p style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                  Register an academic partner institution
                </p>
              </div>
              <button className="modal-close" onClick={() => { setShowModal(false); setSchoolYearError(''); }}>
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

              {/* Step 1: Basic Information */}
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
                      <CountrySelect
                        value={form.country}
                        onChange={v => setForm({ ...form, country: v })}
                        placeholder="Search country…"
                      />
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
                        <option>Active</option><option>Expiring Soon</option><option>Pending</option>
                        <option>Expired</option><option>No Agreement</option><option>No Activity</option>
                        <option>Terminated</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>School Year</label>
                      <input placeholder="e.g. 2026-2027" value={form.schoolYear}
                        onChange={e => setForm({ ...form, schoolYear: e.target.value })}
                        onBlur={e => {
                          const v = e.target.value;
                          if (v && !isValidSchoolYear(v)) setSchoolYearError('Format must be YYYY-YYYY (consecutive years, e.g. 2026-2027)');
                          else setSchoolYearError('');
                        }} />
                      {schoolYearError && <div style={{color:'#dc2626',fontSize:12,marginTop:2}}>{schoolYearError}</div>}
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

              {/* Step 2: Documents & Agreements */}
              {step === 2 && (
                <>
                  <div className="msw-title">2. Documents & Agreements</div>
                  <div className="form-grid">
                    <div className="form-group form-full">
                      <label>Documents / Agreements</label>
                      <MultiSelect options={DOCUMENT_OPTIONS} selected={form.documents}
                        onChange={vals => setForm({ ...form, documents: vals })}
                        placeholder="Select document types—" allowOther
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
                        placeholder="Select collaboration areas—" allowOther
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

              {/* Step 3: Contact & Compliance */}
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
                                  pattern="[A-Za-z—-—\s\.\,\-]+"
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
                              <div className="contact-person-field-group contact-phone-group">
                                <label>Phone</label>
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <DialCodeSelect
                                    value={cp.phoneCountryCode || '+63'}
                                    onChange={v => {
                                      const updated = form.contactPersons.map((c, i) => i === idx ? { ...c, phoneCountryCode: v } : c);
                                      setForm({ ...form, contactPersons: updated });
                                    }}
                                  />
                                  <input
                                    inputMode="tel"
                                    placeholder="09171234567"
                                    value={cp.phone}
                                    onChange={e => {
                                      const v = e.target.value.replace(/[^0-9+\-() ]/g, '');
                                      const updated = form.contactPersons.map((c, i) => i === idx ? { ...c, phone: v } : c);
                                      setForm({ ...form, contactPersons: updated });
                                    }}
                                  />
                                </div>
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
                    <div className="form-group form-full">
                      <label>Preferred Means of Communication</label>
                      <div className="pref-comm-checkboxes">
                        {['Email', 'Phone Call', 'Video Conference', 'In-Person Meeting', 'Other'].map(opt => (
                          <label key={opt} className="pref-comm-option">
                            <input
                              type="checkbox"
                              checked={Array.isArray(form.preferredContact) ? form.preferredContact.includes(opt) : form.preferredContact === opt}
                              onChange={e => {
                                const current = Array.isArray(form.preferredContact) ? form.preferredContact : (form.preferredContact ? [form.preferredContact] : []);
                                const updated = e.target.checked
                                  ? [...current, opt]
                                  : current.filter(v => v !== opt);
                                setForm({ ...form, preferredContact: updated });
                              }}
                            />
                            {opt}
                          </label>
                        ))}
                      </div>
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
                      <label>Location</label>
                      {/* Toggle */}
                      <div style={{ display: 'flex', gap: 0, border: '1px solid #e5e7eb', borderRadius: 7, overflow: 'hidden', width: 'fit-content', marginBottom: 10 }}>
                        <button
                          type="button"
                          onClick={() => setLocationMode('link')}
                          style={{
                            padding: '5px 16px', fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer',
                            background: locationMode === 'link' ? '#292974' : '#f9fafb',
                            color:      locationMode === 'link' ? '#fff'    : '#6b7280',
                            transition: 'background 0.15s, color 0.15s',
                          }}
                        >Map Link</button>
                        <button
                          type="button"
                          onClick={() => setLocationMode('latlng')}
                          style={{
                            padding: '5px 16px', fontSize: 12, fontWeight: 600, border: 'none', borderLeft: '1px solid #e5e7eb', cursor: 'pointer',
                            background: locationMode === 'latlng' ? '#292974' : '#f9fafb',
                            color:      locationMode === 'latlng' ? '#fff'    : '#6b7280',
                            transition: 'background 0.15s, color 0.15s',
                          }}
                        >Lat / Lng</button>
                      </div>

                      {locationMode === 'link' ? (
                        <>
                          <input
                            placeholder="Google Maps share link, OpenStreetMap URL, or paste lat,lng directly"
                            value={form.googleMapsLink || ''}
                            onChange={e => setForm({ ...form, googleMapsLink: e.target.value })}
                          />
                          <span style={{ fontSize: 11, color: '#9ca3af', marginTop: 4, display: 'block' }}>
                            Google Maps: click <strong>Share ? Copy link</strong>. OpenStreetMap URLs also work.
                          </span>
                        </>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                          <div>
                            <label style={{ fontSize: 11, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 3 }}>Latitude</label>
                            <input
                              placeholder="e.g. 37.5665"
                              value={form.latitude || ''}
                              onChange={e => setForm({ ...form, latitude: e.target.value })}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: 11, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 3 }}>Longitude</label>
                            <input
                              placeholder="e.g. 126.9780"
                              value={form.longitude || ''}
                              onChange={e => setForm({ ...form, longitude: e.target.value })}
                            />
                          </div>
                          <span style={{ fontSize: 11, color: '#9ca3af', gridColumn: '1/-1' }}>
                            Right-click the location pin on Google Maps ? "What's here?" ? copy the numbers shown.
                          </span>
                        </div>
                      )}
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

              {/* Step 4: Notes & Review */}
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
              {saveError && (
                <p style={{ color: '#dc2626', fontSize: 12, margin: '0 0 8px', width: '100%', textAlign: 'center' }}>{saveError}</p>
              )}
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
                  {saving ? 'Saving—' : editTarget ? 'Update Partner' : 'Add Partner'}
                </button>
              )}
            </div>

          </div>
        </div>
      )}
      {/* Termination Modal */}
      {showTerminateModal && terminateTarget && (
        <div className="modal-overlay" onClick={() => setShowTerminateModal(false)}>
          <div className="modal" style={{ maxWidth: 460 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Terminate Partnership</h3>
                <p style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>{terminateTarget.institutionName}</p>
              </div>
              <button className="modal-close" onClick={() => setShowTerminateModal(false)}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>
            <div className="msw-modal-body">
              <p style={{ fontSize: 13, color: '#374151', marginBottom: 14 }}>
                This will mark the partnership as <strong>Terminated</strong>. The record will be retained and visible in the partners list.
              </p>
              <div className="form-group form-full">
                <label>Termination Reason <span style={{ fontWeight: 400, color: '#9ca3af' }}>(optional)</span></label>
                <textarea
                  rows={3}
                  placeholder="e.g. Partnership expired without renewal, institution closed…"
                  value={terminateReason}
                  onChange={e => setTerminateReason(e.target.value)}
                />
              </div>
            </div>
            <div className="msw-footer">
              <button className="btn btn-outline" onClick={() => setShowTerminateModal(false)}>Cancel</button>
              <button
                className="btn btn-danger"
                disabled={terminateSaving}
                onClick={handleTerminate}
              >
                {terminateSaving ? 'Terminating…' : 'Confirm Termination'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
