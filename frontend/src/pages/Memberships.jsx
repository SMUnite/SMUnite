import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { notifyMutated } from '../utils/notifyMutated';
import { useAuth } from '../context/AuthContext';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CloseIcon from '@mui/icons-material/Close';
import ConfirmDialog from '../components/ConfirmDialog';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import LinkOutlinedIcon from '@mui/icons-material/LinkOutlined';
import CardMembershipOutlinedIcon from '@mui/icons-material/CardMembershipOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import useDebounce from '../hooks/useDebounce';
import DialCodeSelect from '../components/DialCodeSelect';
import './Memberships.css';
import { SkeletonCards } from '../components/Skeleton';

// Helpers
const fmt = (d) =>
  d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

const statusKey = (s = '') => s.toLowerCase();

const StatusBadge = ({ status }) => (
  <span className={`mb-badge ${statusKey(status)}`}>{status}</span>
);

const EMPTY_FORM = {
  organizationName: '',
  acronym: '',
  organizationType: 'Regional Network',
  website: '',
  description: '',
  membershipType: 'Full Member',
  membershipStatus: 'Active',
  dateJoined: '',
  expiryDate: '',
  focalPerson: '',
  focalEmail: '',
  focalPhone: '',
  focalPhoneDialCode: '',
  focalSocial: '',
  benefits: '',
  annualFee: '',
  feeCurrency: 'PHP',
  feeAmount: '',
  notes: '',
};

// Component
export default function Memberships() {
  const [memberships, setMemberships] = useState([]);
  const [confirmDlg, setConfirmDlg] = useState(null);
  const [stats,       setStats]       = useState({ total: 0, active: 0, inactive: 0, expiring: 0 });
  const [loading,     setLoading]     = useState(true);
  const { user } = useAuth();
  const isViewer = user?.role === 'viewer';
  const [search,      setSearch]      = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter,   setTypeFilter]   = useState('All');
  const [sort,         setSort]         = useState('name-asc');
  const location = useLocation();
  const navigate = useNavigate();

  // Add / Edit modal
  const [showModal,  setShowModal]  = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [saving,     setSaving]     = useState(false);
  const [saveError, setSaveError] = useState('');

  // View details modal
  const [viewItem, setViewItem] = useState(null);

  // fetch all memberships
  const fetchAll = async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter !== 'All') params.status = statusFilter;
      if (typeFilter   !== 'All') params.type   = typeFilter;
      if (debouncedSearch) params.search = debouncedSearch;
      params.sort = sort;
      const [mRes, sRes] = await Promise.all([
        api.get('/memberships', { params }),
        api.get('/memberships/stats'),
      ]);
      setMemberships(mRes.data);
      setStats(sRes.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchAll(); }, [statusFilter, typeFilter, debouncedSearch, sort]);

  // Auto-open from notification link ?open=<id>
  useEffect(() => {
    if (loading || memberships.length === 0) return;
    const openId = new URLSearchParams(location.search).get('open');
    if (!openId) return;
    const match = memberships.find(m => m._id === openId);
    if (match) {
      setViewItem(match);
      navigate(window.location.pathname, { replace: true });
    }
  }, [loading, memberships, location.search]); // eslint-disable-line react-hooks/exhaustive-deps

  // open add modal
  const openAdd = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
    setSaveError('');
  };

  // open edit modal
  const openEdit = (m) => {
    setViewItem(null);
    setEditTarget(m);
    setForm({
      organizationName: m.organizationName || '',
      acronym:          m.acronym          || '',
      organizationType: m.organizationType || 'Regional Network',
      website:          m.website          || '',
      description:      m.description      || '',
      membershipType:   m.membershipType   || 'Full Member',
      membershipStatus: m.membershipStatus || 'Active',
      dateJoined:       m.dateJoined  ? m.dateJoined.slice(0, 10)  : '',
      expiryDate:       m.expiryDate  ? m.expiryDate.slice(0, 10)  : '',
      focalPerson:      m.focalPerson  || '',
      focalEmail:       m.focalEmail   || '',
      focalPhone:       m.focalPhone   || '',
      focalPhoneDialCode: m.focalPhoneDialCode || '',
      focalSocial:      m.focalSocial  || '',
      benefits:         m.benefits     || '',
      annualFee:        m.annualFee    || '',
      feeCurrency:      m.feeCurrency  || 'PHP',
      feeAmount:        m.feeAmount != null ? String(m.feeAmount) : '',
      notes:            m.notes        || '',
    });
    setShowModal(true);
    setSaveError('');
  };

  // save membership
  const handleSave = async () => {
    if (!form.organizationName.trim()) return;
    setSaving(true);
    try {
      if (editTarget) {
        await api.put(`/memberships/${editTarget._id}`, form);
      } else {
        await api.post('/memberships', form);
      }
      setShowModal(false);
      fetchAll();
      notifyMutated();
    } catch (err) { setSaveError(err.response?.data?.message || 'Save failed. Please try again.'); }
    finally { setSaving(false); }
  };

  // delete membership
  const handleDelete = async (id) => {
    setConfirmDlg({
      message: 'Are you sure you want to delete this membership record?',
      onConfirm: async () => { setConfirmDlg(null); await api.delete(`/memberships/${id}`); setViewItem(null); fetchAll(); notifyMutated(); },
    });
  };

  // client-side search filter
  const displayed = memberships.filter(m =>
    !search || m.organizationName.toLowerCase().includes(search.toLowerCase()) ||
    (m.acronym || '').toLowerCase().includes(search.toLowerCase())
  );

  const statCards = [
    { label: 'Total Memberships',  value: stats.total,    icon: <CardMembershipOutlinedIcon sx={{ fontSize: 20 }} /> },
    { label: 'Active',             value: stats.active,   icon: <CheckCircleOutlinedIcon sx={{ fontSize: 20 }} /> },
    { label: 'Inactive',           value: stats.inactive, icon: <CancelOutlinedIcon sx={{ fontSize: 20 }} /> },
    { label: 'Expiring (90 days)', value: stats.expiring, icon: <NotificationsActiveOutlinedIcon sx={{ fontSize: 20 }} /> },
  ];

  // ------------------------------------------------------------------------
  return (
    <div className="mb-page">
      <ConfirmDialog open={!!confirmDlg} title="Delete Membership" message={confirmDlg?.message} onConfirm={confirmDlg?.onConfirm} onCancel={() => setConfirmDlg(null)} />
      {/* Stat cards */}
      <div className="mb-stat-grid stat-grid-compact">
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
      <div className="mb-toolbar">
        <div className="mb-search">
          <SearchOutlinedIcon sx={{ fontSize: 15, color: '#9ca3af' }} />
          <input
            placeholder="Search organization—"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="All">Status: All</option>
          <option>Active</option>
          <option>Inactive</option>
          <option>Pending</option>
          <option>Expired</option>
        </select>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
          <option value="All">Type: All</option>
          <option>Regional Network</option>
          <option>International Consortium</option>
          <option>Government Body</option>
          <option>Academic Alliance</option>
          <option>Research Network</option>
          <option>Other</option>
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="name-asc">Sort: Name A?Z</option>
          <option value="name-desc">Sort: Name Z?A</option>
          <option value="joined-desc">Date Joined (Newest)</option>
          <option value="joined-asc">Date Joined (Oldest)</option>
          <option value="added-desc">Date Added (Newest)</option>
          <option value="added-asc">Date Added (Oldest)</option>
        </select>
        <span className="mb-count">{displayed.length} record{displayed.length !== 1 ? 's' : ''}</span>
        {!isViewer && (
          <button className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} onClick={openAdd}>
            <AddOutlinedIcon sx={{ fontSize: 15 }} /> Add Membership
          </button>
        )}
      </div>

      {/* Card grid */}
      {loading ? (
        <SkeletonCards count={6} />
      ) : displayed.length === 0 ? (
        <div className="mb-empty">No memberships found. Click "Add Membership" to create one.</div>
      ) : (
        <div className="mb-grid">
          {displayed.map(m => (
            <div className="mb-card" key={m._id} onClick={() => setViewItem(m)}>
              <div className={`mb-card-accent ${statusKey(m.membershipStatus)}`} />
              <div className="mb-card-body">

                {/* Name + acronym badge */}
                <div className="mb-card-top">
                  <div className="mb-card-name">{m.organizationName}</div>
                  {m.acronym && <span className="mb-card-acronym">{m.acronym}</span>}
                </div>

                {/* Summary rows */}
                <div className="mb-card-meta">
                  <div className="mb-card-meta-row">
                    <CategoryOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="mb-card-meta-label">Type</span>
                    <span className="mb-card-meta-val mb-card-meta-truncate">{m.organizationType ? `${m.organizationType} — ${m.membershipType}` : '—'}</span>
                  </div>
                  <div className="mb-card-meta-row">
                    <CheckCircleOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="mb-card-meta-label">Status</span>
                    <span className="mb-card-meta-val"><StatusBadge status={m.membershipStatus} /></span>
                  </div>
                  <div className="mb-card-meta-row">
                    <CalendarTodayOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="mb-card-meta-label">Joined</span>
                    <span className="mb-card-meta-val">{fmt(m.dateJoined) || '—'}</span>
                  </div>
                  <div className="mb-card-meta-row">
                    <EventBusyOutlinedIcon sx={{ fontSize: 13, color: m.daysBeforeExpiry != null && m.daysBeforeExpiry <= 90 && m.daysBeforeExpiry >= 0 ? '#dc2626' : '#9ca3af', flexShrink: 0 }} />
                    <span className="mb-card-meta-label">Expires</span>
                    <span className={`mb-card-meta-val ${m.daysBeforeExpiry != null && m.daysBeforeExpiry <= 90 && m.daysBeforeExpiry >= 0 ? 'mb-expiry-warn' : ''}`}>
                      {fmt(m.expiryDate) || '—'}{m.daysBeforeExpiry != null && m.daysBeforeExpiry >= 0 ? ` (${m.daysBeforeExpiry}d)` : ''}
                    </span>
                  </div>
                  <div className="mb-card-meta-row">
                    <PersonOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="mb-card-meta-label">Focal</span>
                    <span className="mb-card-meta-val mb-card-meta-truncate">{m.focalPerson || '—'}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* View Details Modal */}
      {viewItem && (
        <div className="mb-modal-overlay" onClick={() => setViewItem(null)}>
          <div className="mb-modal mb-modal-wide" onClick={e => e.stopPropagation()}>

            <div className="mb-modal-header">
              <div>
                <h3>
                  {viewItem.organizationName}
                  {viewItem.acronym && (
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#292974', marginLeft: 8 }}>
                      ({viewItem.acronym})
                    </span>
                  )}
                </h3>
                <p>{viewItem.organizationType} — {viewItem.membershipType}</p>
              </div>
              <div className="mb-modal-header-actions">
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

            <div className="mb-modal-body">

              {/* Membership Info */}
              <div className="mb-detail-section">
                <div className="mb-detail-section-title">Membership Information</div>
                <div className="mb-detail-grid">
                  <div className="mb-detail-row"><span>Status</span><StatusBadge status={viewItem.membershipStatus} /></div>
                  <div className="mb-detail-row"><span>Membership Type</span>{viewItem.membershipType}</div>
                  <div className="mb-detail-row"><span>Date Joined</span>{fmt(viewItem.dateJoined)}</div>
                  <div className="mb-detail-row">
                    <span>Expiry Date</span>
                    <span className={viewItem.daysBeforeExpiry != null && viewItem.daysBeforeExpiry <= 90 && viewItem.daysBeforeExpiry >= 0 ? 'mb-expiry-warn' : ''}>
                      {fmt(viewItem.expiryDate)}
                      {viewItem.daysBeforeExpiry != null && viewItem.daysBeforeExpiry >= 0
                        ? ` — ${viewItem.daysBeforeExpiry} days left` : ''}
                    </span>
                  </div>
                  <div className="mb-detail-row"><span>Annual Fee</span>{
                    viewItem.feeAmount != null && viewItem.feeAmount !== ''
                      ? `${viewItem.feeCurrency || ''} ${Number(viewItem.feeAmount).toLocaleString()}`.trim()
                      : (viewItem.annualFee || '—')
                  }</div>
                  <div className="mb-detail-row">
                    <span>Website</span>
                    {viewItem.website
                      ? <a href={viewItem.website} target="_blank" rel="noopener noreferrer"
                          style={{ color: '#292974', textDecoration: 'underline', fontSize: 13 }}>
                          {viewItem.website.replace(/^https?:\/\/(www\.)?/, '')}
                        </a>
                      : '—'}
                  </div>
                </div>
              </div>

              {/* Focal Person */}
              <div className="mb-detail-section">
                <div className="mb-detail-section-title">SMU Focal Person</div>
                <div className="mb-detail-grid">
                  <div className="mb-detail-row"><span>Name</span>{viewItem.focalPerson || '—'}</div>
                  <div className="mb-detail-row"><span>Email</span>{viewItem.focalEmail || '—'}</div>
                  <div className="mb-detail-row"><span>Phone</span>{viewItem.focalPhone || '—'}</div>
                  <div className="mb-detail-row">
                    <span>Social / Messenger</span>
                    {viewItem.focalSocial
                      ? <a href={viewItem.focalSocial.startsWith('http') ? viewItem.focalSocial : `https://${viewItem.focalSocial}`}
                          target="_blank" rel="noreferrer" style={{ color: '#292974' }}>{viewItem.focalSocial}</a>
                      : '—'}
                  </div>
                </div>
              </div>

              {/* Description */}
              {viewItem.description && (
                <div className="mb-detail-section">
                  <div className="mb-detail-section-title">About the Organization</div>
                  <p className="mb-detail-text">{viewItem.description}</p>
                </div>
              )}

              {/* Benefits */}
              {viewItem.benefits && (
                <div className="mb-detail-section">
                  <div className="mb-detail-section-title">Benefits & Obligations</div>
                  <p className="mb-detail-text">{viewItem.benefits}</p>
                </div>
              )}

              {/* Notes */}
              {viewItem.notes && (
                <div className="mb-detail-section">
                  <div className="mb-detail-section-title">Notes</div>
                  <p className="mb-detail-text">{viewItem.notes}</p>
                </div>
              )}

            </div>

            <div className="mb-modal-footer">
              {saveError && <div className="form-save-error">{saveError}</div>}
              <button className="btn btn-primary" onClick={() => setViewItem(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="mb-modal-overlay">
          <div className="mb-modal" onClick={e => e.stopPropagation()}>

            <div className="mb-modal-header">
              <div>
                <h3>{editTarget ? 'Edit Membership' : 'Add Membership'}</h3>
                <p>Record an international network or organization membership</p>
              </div>
              <button className="action-btn" onClick={() => setShowModal(false)}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            <div className="mb-modal-body">

              {/* Organization Info */}
              <div>
                <div className="mb-form-section-title">Organization</div>
                <div className="mb-form-grid">
                  <div className="mb-form-group mb-form-full">
                    <label>Organization Name *</label>
                    <input
                      placeholder="e.g. ASEAN University Network"
                      value={form.organizationName}
                      onChange={e => setForm(f => ({ ...f, organizationName: e.target.value }))}
                    />
                  </div>
                  <div className="mb-form-group">
                    <label>Acronym</label>
                    <input
                      placeholder="e.g. AUN"
                      value={form.acronym}
                      onChange={e => setForm(f => ({ ...f, acronym: e.target.value }))}
                    />
                  </div>
                  <div className="mb-form-group">
                    <label>Organization Type</label>
                    <select value={form.organizationType} onChange={e => setForm(f => ({ ...f, organizationType: e.target.value }))}>
                      <option>Regional Network</option>
                      <option>International Consortium</option>
                      <option>Government Body</option>
                      <option>Academic Alliance</option>
                      <option>Research Network</option>
                      <option>Other</option>
                    </select>
                  </div>
                  <div className="mb-form-group mb-form-full">
                    <label>Website</label>
                    <input
                      type="url"
                      placeholder="https://www.organization.org"
                      value={form.website}
                      onChange={e => setForm(f => ({ ...f, website: e.target.value }))}
                    />
                  </div>
                  <div className="mb-form-group mb-form-full">
                    <label>Description</label>
                    <textarea
                      placeholder="Brief description of the organization—"
                      value={form.description}
                      onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              {/* Membership Details */}
              <div>
                <div className="mb-form-section-title">Membership Details</div>
                <div className="mb-form-grid">
                  <div className="mb-form-group">
                    <label>Membership Type</label>
                    <select value={form.membershipType} onChange={e => setForm(f => ({ ...f, membershipType: e.target.value }))}>
                      <option>Full Member</option>
                      <option>Associate Member</option>
                      <option>Observer</option>
                      <option>Affiliate</option>
                      <option>Founding Member</option>
                      <option>Other</option>
                    </select>
                  </div>
                  <div className="mb-form-group">
                    <label>Status</label>
                    <select value={form.membershipStatus} onChange={e => setForm(f => ({ ...f, membershipStatus: e.target.value }))}>
                      <option>Active</option>
                      <option>Inactive</option>
                      <option>Pending</option>
                      <option>Expired</option>
                    </select>
                  </div>
                  <div className="mb-form-group">
                    <label>Date Joined</label>
                    <input type="date" value={form.dateJoined} onChange={e => setForm(f => ({ ...f, dateJoined: e.target.value }))} />
                  </div>
                  <div className="mb-form-group">
                    <label>Expiry Date</label>
                    <input type="date" value={form.expiryDate} onChange={e => setForm(f => ({ ...f, expiryDate: e.target.value }))} />
                  </div>
                  <div className="mb-form-group mb-form-full">
                    <label>Annual Fee</label>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <select
                        style={{ width: 110, flexShrink: 0 }}
                        value={form.feeCurrency}
                        onChange={e => setForm(f => ({ ...f, feeCurrency: e.target.value }))}
                      >
                        <option value="PHP">PHP (₱)</option>
                        <option value="USD">USD ($)</option>
                        <option value="EUR">EUR (€)</option>
                        <option value="JPY">JPY (¥)</option>
                        <option value="GBP">GBP (£)</option>
                        <option value="AUD">AUD (A$)</option>
                        <option value="CAD">CAD (C$)</option>
                        <option value="SGD">SGD (S$)</option>
                        <option value="KRW">KRW (₩)</option>
                        <option value="CNY">CNY (¥)</option>
                        <option value="Other">Other</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="0.00"
                        style={{ flex: 1 }}
                        value={form.feeAmount}
                        onChange={e => setForm(f => ({ ...f, feeAmount: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Focal Person */}
              <div>
                <div className="mb-form-section-title">SMU Focal Person</div>
                <div className="mb-form-grid">
                  <div className="mb-form-group">
                    <label>Name</label>
                    <input
                      placeholder="Full name"
                      value={form.focalPerson}
                      onChange={e => setForm(f => ({ ...f, focalPerson: e.target.value }))}
                    />
                  </div>
                  <div className="mb-form-group">
                    <label>Email</label>
                    <input
                      type="email"
                      placeholder="email@smu.edu.ph"
                      value={form.focalEmail}
                      onChange={e => setForm(f => ({ ...f, focalEmail: e.target.value }))}
                    />
                  </div>
                  <div className="mb-form-group">
                    <label>Phone</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <DialCodeSelect
                        value={form.focalPhoneDialCode || '+63'}
                        onChange={v => setForm(f => ({ ...f, focalPhoneDialCode: v }))}
                      />
                      <input
                        type="tel"
                        placeholder="+63 9XX XXX XXXX"
                        style={{ flex: 1 }}
                        value={form.focalPhone}
                        onChange={e => setForm(f => ({ ...f, focalPhone: e.target.value.replace(/[^0-9\-() ]/g, '') }))}
                      />
                    </div>
                  </div>
                  <div className="mb-form-group">
                    <label>Social / Messenger</label>
                    <input
                      placeholder="Facebook, LinkedIn URL or username"
                      value={form.focalSocial}
                      onChange={e => setForm(f => ({ ...f, focalSocial: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              {/* Benefits & Notes */}
              <div>
                <div className="mb-form-section-title">Benefits & Notes</div>
                <div className="mb-form-grid">
                  <div className="mb-form-group mb-form-full">
                    <label>Benefits & Obligations</label>
                    <textarea
                      placeholder="Describe the benefits SMU receives and obligations required—"
                      value={form.benefits}
                      onChange={e => setForm(f => ({ ...f, benefits: e.target.value }))}
                    />
                  </div>
                  <div className="mb-form-group mb-form-full">
                    <label>Notes</label>
                    <textarea
                      placeholder="Any additional notes—"
                      value={form.notes}
                      onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

            </div>

            <div className="mb-modal-footer">
              {saveError && <div className="form-save-error">{saveError}</div>}
              <button className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
              <button
                className="btn btn-primary"
                disabled={saving || !form.organizationName.trim()}
                onClick={handleSave}
              >
                {saving ? 'Saving—' : editTarget ? 'Update Membership' : 'Add Membership'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
