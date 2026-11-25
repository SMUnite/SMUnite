import React, { useEffect, useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../api/axios';
import { notifyMutated } from '../utils/notifyMutated';
import { useAuth } from '../context/AuthContext';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CloseIcon from '@mui/icons-material/Close';
import ConfirmDialog from '../components/ConfirmDialog';
import SearchableSelect from '../components/SearchableSelect';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import ListAltOutlinedIcon from '@mui/icons-material/ListAltOutlined';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import PublishedWithChangesOutlinedIcon from '@mui/icons-material/PublishedWithChangesOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';
import useDebounce from '../hooks/useDebounce';
import './ChedActivities.css';
import { SkeletonCards } from '../components/Skeleton';

// Helpers
const fmt = (d) =>
  d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

const statusKey = (s = '') => s.toLowerCase().replace(/\s+/g, '-');

const StatusBadge = ({ status }) => (
  <span className={`ched-badge ${statusKey(status)}`}>{status}</span>
);

const isDeadlineSoon = (d) => {
  if (!d) return false;
  const days = Math.ceil((new Date(d) - new Date()) / (1000 * 60 * 60 * 24));
  return days >= 0 && days <= 14;
};

const ACTIVITY_TYPES = [
  'IAS Registration',
  'R02 Submission',
  'CHED Endorsement',
  'Narrative Report',
  'Evaluation Submission',
  'Other',
];

const EMPTY_PARTNER     = { partner: '', partnerName: '', role: '' };
const EMPTY_PARTICIPANT = { applicant: '', participantName: '', role: '' };

const EMPTY_FORM = {
  activityName:        '',
  activityType:        'IAS Registration',
  schoolYear:          '',
  implementingUnit:    '',
  relatedPartners:     [],
  relatedParticipants: [],
  dateSubmitted:       '',
  dateApproved:        '',
  deadline:            '',
  status:              'Pending',
  referenceNumber:     '',
  remarks:             '',
};

// Component
export default function ChedActivities() {
  const [activities,  setActivities]  = useState([]);
  const [stats,       setStats]       = useState({ total: 0, pending: 0, submitted: 0, approved: 0, rejected: 0 });
  const [partners,    setPartners]    = useState([]);
  const [applicants,  setApplicants]  = useState([]);
  const [loading,     setLoading]     = useState(true);
  const location = useLocation();
  const { user } = useAuth();
  const isViewer = user?.role === 'viewer';
  const [search,      setSearch]      = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [statusFilter, setStatusFilter] = useState('Active');
  const [typeFilter,   setTypeFilter]   = useState('All');
  const [sort,         setSort]         = useState('name-asc');
  const [yearFilter,   setYearFilter]   = useState('All');

  // Add / Edit modal
  const [showModal,  setShowModal]  = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [saving,     setSaving]     = useState(false);
  const [saveError, setSaveError] = useState('');
  const [dupError,   setDupError]   = useState('');
  const [partnerDupErrors,     setPartnerDupErrors]     = useState({});
  const [participantDupErrors, setParticipantDupErrors] = useState({});

  // View details modal
  const [viewItem, setViewItem] = useState(null);
  const [confirmDlg, setConfirmDlg] = useState(null);

  // CHED applications
  const [chedApplications, setChedApplications] = useState([]);
  const [appsLoading, setAppsLoading] = useState(false);

  const formalFormName = (f) => {
    const { firstName = '', middleName = '', lastName = '', suffix = '', name = '' } = f || {};
    if (lastName) {
      const given = [firstName, middleName].filter(Boolean).join(' ');
      const base  = given ? `${lastName}, ${given}` : lastName;
      return suffix ? `${base} ${suffix}` : base;
    }
    return name || '—';
  };

  const fetchChedApplications = async (chedId) => {
    setAppsLoading(true);
    try {
      const res = await api.get('/applicationforms', { params: { chedActivityRef: chedId } });
      setChedApplications(res.data);
    } catch (err) { console.error(err); }
    finally { setAppsLoading(false); }
  };

  const openViewItem = async (item) => {
    setViewItem(item);
    await fetchChedApplications(item._id);
  };

  const handleApplicationStatus = async (appId, status) => {
    try {
      await api.put(`/applicationforms/${appId}`, { status });
      setChedApplications(prev => prev.map(a => a._id === appId ? { ...a, status } : a));
      // Refresh the ched activity to show updated participants
      const res = await api.get(`/chedactivities/${viewItem._id}`);
      setViewItem(res.data);
      fetchAll();
    } catch (err) { console.error(err); }
  };

  const handleDeleteApplication = (appId, name) => {
    setConfirmDlg({
      message: `Delete the application from ${name}? This cannot be undone.`,
      onConfirm: async () => {
        setConfirmDlg(null);
        try {
          await api.delete(`/applicationforms/${appId}`);
          setChedApplications(prev => prev.filter(a => a._id !== appId));
        } catch (err) { console.error(err); }
      },
    });
  };

  // fetch all activities
  const fetchAll = async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter !== 'All') params.status       = statusFilter;
      if (typeFilter   !== 'All') params.activityType = typeFilter;
      if (yearFilter   !== 'All') params.schoolYear   = yearFilter;
      if (debouncedSearch)        params.search       = debouncedSearch;
      params.sort = sort;
      const [aRes, sRes] = await Promise.all([
        api.get('/chedactivities', { params }),
        api.get('/chedactivities/stats'),
      ]);
      setActivities(aRes.data);
      setStats(sRes.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchAll(); }, [statusFilter, typeFilter, yearFilter, debouncedSearch, sort]);

  // auto-open from notification link
  useEffect(() => {
    if (loading || activities.length === 0) return;
    const params = new URLSearchParams(location.search);
    const openId = params.get('open');
    if (!openId) return;
    const match = activities.find(a => a._id === openId);
    if (match) openViewItem(match);
  }, [loading, activities, location.search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api.get('/partners').then(r => setPartners(r.data)).catch(() => {});
    api.get('/applicants').then(r => setApplicants(r.data)).catch(() => {});
  }, []);

  // Unique school years from loaded activities for the filter dropdown
  const schoolYears = [...new Set(activities.map(a => a.schoolYear).filter(Boolean))].sort().reverse();

  // open add modal
  const openAdd = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setDupError('');
    setPartnerDupErrors({});
    setParticipantDupErrors({});
    setShowModal(true);
    setSaveError('');
  };

  // open edit modal
  const openEdit = (a) => {
    setViewItem(null);
    setEditTarget(a);
    setForm({
      activityName:     a.activityName     || '',
      activityType:     a.activityType     || 'IAS Registration',
      schoolYear:       a.schoolYear       || '',
      implementingUnit: a.implementingUnit || '',
      relatedPartners: (a.relatedPartners || []).map(p => ({
        partner:     p.partner     || '',
        partnerName: p.partnerName || '',
        role:        p.role        || '',
      })),
      relatedParticipants: (a.relatedParticipants || []).map(p => ({
        applicant:       p.applicant       || '',
        participantName: p.participantName || '',
        role:            p.role            || '',
      })),
      dateSubmitted:   a.dateSubmitted ? a.dateSubmitted.slice(0, 10) : '',
      dateApproved:    a.dateApproved  ? a.dateApproved.slice(0, 10)  : '',
      deadline:        a.deadline      ? a.deadline.slice(0, 10)      : '',
      status:          a.status        || 'Pending',
      referenceNumber: a.referenceNumber || '',
      remarks:         a.remarks        || '',
    });
    setShowModal(true);
    setSaveError('');
  };

  // save activity
  const handleSave = async () => {
    if (!form.activityName.trim()) return;
    setSaving(true);
    try {
      // denormalize names before save
      const relatedPartners = form.relatedPartners
        .filter(p => p.partner || p.partnerName.trim())
        .map(p => {
          const found = partners.find(x => x._id === p.partner);
          return { ...p, partnerName: found?.institutionName || p.partnerName };
        });
      const relatedParticipants = form.relatedParticipants
        .filter(p => p.applicant || p.participantName.trim())
        .map(p => {
          const found = applicants.find(x => x._id === p.applicant);
          return { ...p, participantName: found?.studentName || p.participantName };
        });
      const payload = { ...form, relatedPartners, relatedParticipants };
      if (editTarget) {
        await api.put(`/chedactivities/${editTarget._id}`, payload);
      } else {
        await api.post('/chedactivities', payload);
      }
      setShowModal(false);
      fetchAll();
      notifyMutated();
    } catch (err) { setSaveError(err.response?.data?.message || 'Save failed. Please try again.'); }
    finally { setSaving(false); }
  };

  // delete activity
  const handleDelete = async (id) => {
    setConfirmDlg({
      message: 'Are you sure you want to delete this CHED activity record?',
      onConfirm: async () => { setConfirmDlg(null); await api.delete(`/chedactivities/${id}`); setViewItem(null); fetchAll(); notifyMutated(); },
    });
  };

  // related partner helpers
  const addRelatedPartner = () =>
    setForm(f => ({ ...f, relatedPartners: [...f.relatedPartners, { ...EMPTY_PARTNER }] }));

  const selectRelatedPartner = (i, partnerId, partnerName) => {
    const isDup = partnerId && form.relatedPartners.some((p, idx) => idx !== i && p.partner === partnerId);
    if (isDup) {
      setPartnerDupErrors(prev => ({ ...prev, [i]: 'This partner institution is already added.' }));
      return;
    }
    setPartnerDupErrors(prev => { const n = { ...prev }; delete n[i]; return n; });
    setForm(f => ({
      ...f,
      relatedPartners: f.relatedPartners.map((p, idx) =>
        idx === i ? { ...p, partner: partnerId, partnerName } : p
      ),
    }));
  };

  const updateRelatedPartnerRole = (i, val) =>
    setForm(f => ({
      ...f,
      relatedPartners: f.relatedPartners.map((p, idx) => idx === i ? { ...p, role: val } : p),
    }));

  const removeRelatedPartner = (i) => {
    setPartnerDupErrors(prev => { const n = { ...prev }; delete n[i]; return n; });
    setForm(f => ({ ...f, relatedPartners: f.relatedPartners.filter((_, idx) => idx !== i) }));
  };

  // related participant helpers
  const addRelatedParticipant = () =>
    setForm(f => ({ ...f, relatedParticipants: [...f.relatedParticipants, { ...EMPTY_PARTICIPANT }] }));

  const selectRelatedParticipant = (i, applicantId, participantName) => {
    const isDup = applicantId && form.relatedParticipants.some((p, idx) => idx !== i && p.applicant === applicantId);
    if (isDup) {
      setParticipantDupErrors(prev => ({ ...prev, [i]: 'This participant is already added.' }));
      return;
    }
    setParticipantDupErrors(prev => { const n = { ...prev }; delete n[i]; return n; });
    setForm(f => ({
      ...f,
      relatedParticipants: f.relatedParticipants.map((p, idx) =>
        idx === i ? { ...p, applicant: applicantId, participantName } : p
      ),
    }));
  };

  const updateRelatedParticipantRole = (i, val) =>
    setForm(f => ({
      ...f,
      relatedParticipants: f.relatedParticipants.map((p, idx) => idx === i ? { ...p, role: val } : p),
    }));

  const removeRelatedParticipant = (i) => {
    setParticipantDupErrors(prev => { const n = { ...prev }; delete n[i]; return n; });
    setForm(f => ({ ...f, relatedParticipants: f.relatedParticipants.filter((_, idx) => idx !== i) }));
  };

  const displayed = activities.filter(a =>
    !search || a.activityName.toLowerCase().includes(search.toLowerCase())
  );

  const statCards = [
    { label: 'Total',        value: stats.total,     icon: <ListAltOutlinedIcon sx={{ fontSize: 20 }} /> },
    { label: 'Pending',      value: stats.pending,   icon: <HourglassEmptyOutlinedIcon sx={{ fontSize: 20 }} /> },
    { label: 'Submitted',    value: stats.submitted, icon: <PublishedWithChangesOutlinedIcon sx={{ fontSize: 20 }} /> },
    { label: 'Approved',     value: stats.approved,  icon: <TaskAltOutlinedIcon sx={{ fontSize: 20 }} /> },
    { label: 'For Revision', value: stats.rejected,  icon: <RateReviewOutlinedIcon sx={{ fontSize: 20 }} /> },
  ];

  // -------------------------------------------------------------------------
  return (
    <div className="ched-page">
      <ConfirmDialog open={!!confirmDlg} title="Delete Record" message={confirmDlg?.message} onConfirm={confirmDlg?.onConfirm} onCancel={() => setConfirmDlg(null)} />

      {/* Stat cards */}
      <div className="ched-stat-grid stat-grid-compact">
        {statCards.map(s => (
          <div className="stat-card" key={s.label}>
            <div className="stat-icon">{s.icon}</div>
            <div className="stat-label">{s.label}</div>
            <div className="stat-value">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Header */}
      {/* Toolbar */}
      <div className="ched-toolbar">
        <div className="ched-search">
          <SearchOutlinedIcon sx={{ fontSize: 15, color: '#9ca3af' }} />
          <input
            placeholder="Search activity name—"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="All">Status: All</option>
          <option value="Active">Active (In Progress)</option>
          <option>Pending</option>
          <option>Submitted</option>
          <option>Approved</option>
          <option>Rejected</option>
          <option>For Revision</option>
        </select>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
          <option value="All">Type: All</option>
          {ACTIVITY_TYPES.map(t => <option key={t}>{t}</option>)}
        </select>
        <select value={yearFilter} onChange={e => setYearFilter(e.target.value)}>
          <option value="All">School Year: All</option>
          {schoolYears.map(y => <option key={y}>{y}</option>)}
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="name-asc">Sort: Name A?Z</option>
          <option value="name-desc">Sort: Name Z?A</option>
          <option value="deadline-asc">Deadline (Soonest)</option>
          <option value="deadline-desc">Deadline (Latest)</option>
          <option value="added-desc">Date Added (Newest)</option>
          <option value="added-asc">Date Added (Oldest)</option>
        </select>
        <span className="ched-count">{displayed.length} record{displayed.length !== 1 ? 's' : ''}</span>
        <button className="btn btn-outline btn-sm" style={{ marginLeft: 'auto' }} onClick={() => window.open('/apply', '_blank')}>
          <OpenInNewOutlinedIcon sx={{ fontSize: 15 }} /> Public Form
        </button>
        {!isViewer && (
          <button className="btn btn-primary btn-sm" onClick={openAdd}>
            <AddOutlinedIcon sx={{ fontSize: 15 }} /> Add Activity
          </button>
        )}
      </div>

      {/* Card Grid */}
      {loading ? (
        <SkeletonCards count={6} />
      ) : displayed.length === 0 ? (
        <div className="ched-empty-state">No CHED activities found. Click "Add Activity" to create one.</div>
      ) : (
        <div className="ched-grid">
          {displayed.map(a => (
            <div className="ched-card" key={a._id} onClick={() => openViewItem(a)}>
              <div className={`ched-card-strip ${a.status.toLowerCase().replace(/\s+/g, '-')}`} />
              <div className="ched-card-body">
                {/* Name + badge */}
                <div className="ched-card-top">
                  <div className="ched-card-name">{a.activityName}</div>
                  <StatusBadge status={a.status} />
                </div>

                {/* Summary rows */}
                <div className="ched-card-meta">
                  <div className="ched-card-meta-row">
                    <AssignmentOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="ched-card-meta-label">Type</span>
                    <span className="ched-card-meta-val ched-card-meta-truncate">{a.activityType || '—'}</span>
                  </div>
                  <div className="ched-card-meta-row">
                    <SchoolOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="ched-card-meta-label">School Year</span>
                    <span className="ched-card-meta-val">{a.schoolYear || '—'}</span>
                  </div>
                  <div className="ched-card-meta-row">
                    <AccessTimeOutlinedIcon sx={{ fontSize: 13, color: isDeadlineSoon(a.deadline) ? '#dc2626' : '#9ca3af', flexShrink: 0 }} />
                    <span className="ched-card-meta-label">Deadline</span>
                    <span className={`ched-card-meta-val ${isDeadlineSoon(a.deadline) ? 'ched-deadline-warn' : ''}`}>{fmt(a.deadline)}</span>
                  </div>
                  <div className="ched-card-meta-row">
                    <HandshakeOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="ched-card-meta-label">Partners</span>
                    <span className="ched-card-meta-val">{(a.relatedPartners || []).length || '—'}</span>
                  </div>
                  <div className="ched-card-meta-row">
                    <PeopleAltOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="ched-card-meta-label">Participants</span>
                    <span className="ched-card-meta-val">{(a.relatedParticipants || []).length || '—'}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* View Details Modal */}
      {viewItem && (
        <div className="ched-modal-overlay" onClick={() => setViewItem(null)}>
          <div className="ched-modal" style={{ maxWidth: 740 }} onClick={e => e.stopPropagation()}>
            <div className="ched-modal-header">
              <div>
                <h3>{viewItem.activityName}</h3>
                <p>{viewItem.activityType}{viewItem.schoolYear ? ` — ${viewItem.schoolYear}` : ''}</p>
              </div>
              <div className="ched-modal-header-actions">
                {!isViewer && (
                  <button className="action-btn" title="Edit" onClick={() => openEdit(viewItem)}>
                    <EditOutlinedIcon sx={{ fontSize: 15 }} />
                  </button>
                )}
                {!isViewer && (
                  <button className="action-btn danger" title="Delete" onClick={() => handleDelete(viewItem._id)}>
                    <DeleteForeverOutlinedIcon sx={{ fontSize: 15 }} />
                  </button>
                )}
              </div>
            </div>

            <div className="ched-modal-body">

              <div className="ched-detail-section">
                <div className="ched-detail-section-title">Activity Details</div>
                <div className="ched-detail-grid">
                  <div className="ched-detail-row"><span>Status</span><StatusBadge status={viewItem.status} /></div>
                  <div className="ched-detail-row"><span>Type</span>{viewItem.activityType}</div>
                  <div className="ched-detail-row"><span>School Year</span>{viewItem.schoolYear || '—'}</div>
                  <div className="ched-detail-row"><span>Implementing Unit</span>{viewItem.implementingUnit || '—'}</div>
                  <div className="ched-detail-row"><span>Reference No.</span>{viewItem.referenceNumber || '—'}</div>
                </div>
              </div>

              <div className="ched-detail-section">
                <div className="ched-detail-section-title">Dates</div>
                <div className="ched-detail-grid">
                  <div className="ched-detail-row">
                    <span>Deadline</span>
                    <span className={isDeadlineSoon(viewItem.deadline) ? 'ched-deadline-warn' : ''}>
                      {fmt(viewItem.deadline)}
                    </span>
                  </div>
                  <div className="ched-detail-row"><span>Date Submitted</span>{fmt(viewItem.dateSubmitted)}</div>
                  <div className="ched-detail-row"><span>Date Approved</span>{fmt(viewItem.dateApproved)}</div>
                </div>
              </div>

              <div className="ched-detail-section">
                <div className="ched-detail-section-title">
                  Related Partner Institutions ({(viewItem.relatedPartners || []).length})
                </div>
                {(viewItem.relatedPartners || []).length === 0 ? (
                  <p style={{ fontSize: 13, color: '#9ca3af', fontStyle: 'italic' }}>No partner institutions linked.</p>
                ) : (
                  <div className="ched-detail-people">
                    {(viewItem.relatedPartners || []).map((p, i) => (
                      <div className="ched-detail-person-row" key={i}>
                        <span style={{ fontWeight: 500 }}>{p.partnerName || '—'}</span>
                        {p.role && <span className="ched-detail-person-role">{p.role}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="ched-detail-section">
                <div className="ched-detail-section-title">
                  Related Participants ({(viewItem.relatedParticipants || []).length})
                </div>
                {(viewItem.relatedParticipants || []).length === 0 ? (
                  <p style={{ fontSize: 13, color: '#9ca3af', fontStyle: 'italic' }}>No participants linked.</p>
                ) : (
                  <div className="ched-detail-people">
                    {(viewItem.relatedParticipants || []).map((p, i) => (
                      <div className="ched-detail-person-row" key={i}>
                        <span style={{ fontWeight: 500 }}>{p.participantName || '—'}</span>
                        {p.role && <span className="ched-detail-person-role">{p.role}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {viewItem.remarks && (
                <div className="ched-detail-section">
                  <div className="ched-detail-section-title">Remarks</div>
                  <p className="ched-detail-text">{viewItem.remarks}</p>
                </div>
              )}

              {/* Applications from Form */}
              <div className="ched-detail-section">
                <div className="ched-detail-section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AssignmentOutlinedIcon sx={{ fontSize: 15 }} />
                  Pending Applications
                  {chedApplications.filter(a => a.status === 'Pending').length > 0 && (
                    <span style={{
                      background: '#fef3c7', color: '#d97706',
                      fontSize: 10, fontWeight: 700, padding: '1px 7px',
                      borderRadius: 10, marginLeft: 2,
                    }}>
                      {chedApplications.filter(a => a.status === 'Pending').length} pending
                    </span>
                  )}
                </div>
                {appsLoading ? (
                  <p style={{ fontSize: 13, color: '#9ca3af', fontStyle: 'italic' }}>Loading applications—</p>
                ) : chedApplications.length === 0 ? (
                  <p style={{ fontSize: 13, color: '#9ca3af', fontStyle: 'italic' }}>No applications submitted for this activity yet.</p>
                ) : (
                  <div className="ev-apps-list">
                    {chedApplications.map(app => (
                      <div key={app._id} className="ev-app-row">
                        <div className="ev-app-info">
                          <div className="ev-app-name">{formalFormName(app)}</div>
                          <div className="ev-app-meta">
                            {app.courseAndYear && <span>{app.courseAndYear}</span>}
                            {app.email && <span>{app.email}</span>}
                            <span className={`badge ${
                              app.status === 'Accepted' ? 'badge-accepted' :
                              app.status === 'Rejected' ? 'badge-rejected' : 'badge-pending'
                            }`}>{app.status}</span>
                          </div>
                        </div>
                        <div className="ev-app-actions">
                          {app.status !== 'Accepted' && (
                            <button className="action-btn ev-app-accept" title="Accept"
                              onClick={() => handleApplicationStatus(app._id, 'Accepted')}>
                              <CheckCircleOutlinedIcon sx={{ fontSize: 16 }} />
                            </button>
                          )}
                          {app.status !== 'Rejected' && (
                            <button className="action-btn ev-app-reject" title="Reject"
                              onClick={() => handleApplicationStatus(app._id, 'Rejected')}>
                              <CancelOutlinedIcon sx={{ fontSize: 16 }} />
                            </button>
                          )}
                          <button className="action-btn danger" title="Delete application"
                            onClick={() => handleDeleteApplication(app._id, formalFormName(app))}>
                            <DeleteForeverOutlinedIcon sx={{ fontSize: 16 }} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

            <div className="ched-modal-footer">
              {saveError && <div className="form-save-error">{saveError}</div>}
              <button className="btn btn-primary" onClick={() => setViewItem(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="ched-modal-overlay">
          <div className="ched-modal" onClick={e => e.stopPropagation()}>
            <div className="ched-modal-header">
              <div>
                <h3>{editTarget ? 'Edit CHED Activity' : 'Add CHED Activity'}</h3>
                <p>Log a CHED submission, endorsement, or compliance activity</p>
              </div>
              <button className="action-btn" onClick={() => setShowModal(false)}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            <div className="ched-modal-body">
              {dupError && (
                <div className="ev-dup-banner">
                  {dupError}
                  <button className="ev-dup-banner-close" onClick={() => setDupError('')}>?</button>
                </div>
              )}

              {/* Basic Info */}
              <div>
                <div className="ched-form-section-title">Activity Information</div>
                <div className="ched-form-grid">
                  <div className="ched-form-group ched-form-full">
                    <label>Activity Name *</label>
                    <input
                      placeholder="e.g. IAS Registration for Batch 10"
                      value={form.activityName}
                      onChange={e => setForm(f => ({ ...f, activityName: e.target.value }))}
                    />
                  </div>
                  <div className="ched-form-group">
                    <label>Activity Type</label>
                    <select value={form.activityType} onChange={e => setForm(f => ({ ...f, activityType: e.target.value }))}>
                      {ACTIVITY_TYPES.map(t => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="ched-form-group">
                    <label>Status</label>
                    <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                      <option>Pending</option>
                      <option>Submitted</option>
                      <option>Approved</option>
                      <option>Rejected</option>
                      <option>For Revision</option>
                    </select>
                  </div>
                  <div className="ched-form-group">
                    <label>School Year</label>
                    <input
                      placeholder="e.g. 2024—2025"
                      value={form.schoolYear}
                      onChange={e => setForm(f => ({ ...f, schoolYear: e.target.value }))}
                    />
                  </div>
                  <div className="ched-form-group">
                    <label>Implementing Unit</label>
                    <input
                      placeholder="e.g. IO, STEH, SAB"
                      value={form.implementingUnit}
                      onChange={e => setForm(f => ({ ...f, implementingUnit: e.target.value }))}
                    />
                  </div>
                  <div className="ched-form-group">
                    <label>Reference / Control Number</label>
                    <input
                      placeholder="e.g. CHED-2024-001"
                      value={form.referenceNumber}
                      onChange={e => setForm(f => ({ ...f, referenceNumber: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              {/* Dates */}
              <div>
                <div className="ched-form-section-title">Dates</div>
                <div className="ched-form-grid">
                  <div className="ched-form-group">
                    <label>Deadline</label>
                    <input type="date" value={form.deadline}
                      onChange={e => setForm(f => ({ ...f, deadline: e.target.value }))} />
                  </div>
                  <div className="ched-form-group">
                    <label>Date Submitted</label>
                    <input type="date" value={form.dateSubmitted}
                      onChange={e => setForm(f => ({ ...f, dateSubmitted: e.target.value }))} />
                  </div>
                  <div className="ched-form-group">
                    <label>Date Approved</label>
                    <input type="date" value={form.dateApproved}
                      onChange={e => setForm(f => ({ ...f, dateApproved: e.target.value }))} />
                  </div>
                </div>
              </div>

              {/* Related Partner Institutions */}
              <div>
                <div className="ched-form-section-title">
                  Related Partner Institutions
                  <span style={{ fontSize: 11, color: '#9ca3af', fontWeight: 400, textTransform: 'none', letterSpacing: 0, marginLeft: 6 }}>
                    (optional)
                  </span>
                </div>
                {form.relatedPartners.length === 0 && (
                  <p className="ev-list-empty">No partner institutions added yet.</p>
                )}
                <div className="ev-list-rows">
                  {form.relatedPartners.map((p, i) => (
                    <div className="ev-list-row-wrap" key={i}>
                      <div className="ev-list-row">
                        <SearchableSelect
                          value={p.partner}
                          placeholder="— Select Partner —"
                          options={partners.map(x => ({ value: x._id, label: x.institutionName }))}
                          onChange={(val, label) => selectRelatedPartner(i, val, label)}
                        />
                        <input
                          placeholder="Role (e.g. Submitting Institution)"
                          value={p.role}
                          onChange={e => updateRelatedPartnerRole(i, e.target.value)}
                        />
                        <button className="ev-list-remove" onClick={() => removeRelatedPartner(i)} title="Remove">
                          <CloseIcon sx={{ fontSize: 14 }} />
                        </button>
                      </div>
                      {partnerDupErrors[i] && (
                        <p className="ev-dup-inline">{partnerDupErrors[i]}</p>
                      )}
                    </div>
                  ))}
                </div>
                <button className="ev-add-row-btn" onClick={addRelatedPartner}>
                  <AddOutlinedIcon sx={{ fontSize: 14 }} /> Add Partner Institution
                </button>
                {dupError && dupError.includes('partner') && (
                  <p className="ev-dup-error">{dupError}</p>
                )}
              </div>

              {/* Related Participants */}
              <div>
                <div className="ched-form-section-title">
                  Related Participants
                  <span style={{ fontSize: 11, color: '#9ca3af', fontWeight: 400, textTransform: 'none', letterSpacing: 0, marginLeft: 6 }}>
                    (optional)
                  </span>
                </div>
                {form.relatedParticipants.length === 0 && (
                  <p className="ev-list-empty">No participants added yet.</p>
                )}
                <div className="ev-list-rows">
                  {form.relatedParticipants.map((p, i) => (
                    <div className="ev-list-row-wrap" key={i}>
                      <div className="ev-list-row">
                        <SearchableSelect
                          value={p.applicant}
                          placeholder="— Select Participant —"
                          options={applicants.map(x => ({ value: x._id, label: x.studentName }))}
                          onChange={(val, label) => selectRelatedParticipant(i, val, label)}
                        />
                        <input
                          placeholder="Role (e.g. Applicant)"
                          value={p.role}
                          onChange={e => updateRelatedParticipantRole(i, e.target.value)}
                        />
                        <button className="ev-list-remove" onClick={() => removeRelatedParticipant(i)} title="Remove">
                          <CloseIcon sx={{ fontSize: 14 }} />
                        </button>
                      </div>
                      {participantDupErrors[i] && (
                        <p className="ev-dup-inline">{participantDupErrors[i]}</p>
                      )}
                    </div>
                  ))}
                </div>
                <button className="ev-add-row-btn" onClick={addRelatedParticipant}>
                  <AddOutlinedIcon sx={{ fontSize: 14 }} /> Add Participant
                </button>
                {dupError && dupError.includes('participant') && (
                  <p className="ev-dup-error">{dupError}</p>
                )}
              </div>

              {/* Remarks */}
              <div>
                <div className="ched-form-section-title">Remarks</div>
                <div className="ched-form-group">
                  <textarea
                    placeholder="Any additional remarks or notes—"
                    value={form.remarks}
                    onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))}
                  />
                </div>
              </div>

            </div>

            <div className="ched-modal-footer">
              {saveError && <div className="form-save-error">{saveError}</div>}
              <button className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
              <button
                className="btn btn-primary"
                disabled={saving || !form.activityName.trim()}
                onClick={handleSave}
              >
                {saving ? 'Saving—' : editTarget ? 'Update Activity' : 'Add Activity'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
