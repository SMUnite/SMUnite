import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CloseIcon from '@mui/icons-material/Close';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import './ChedActivities.css';

// ── Helpers ───────────────────────────────────────────────────────────────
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

const EMPTY_FORM = {
  activityName:         '',
  activityType:         'IAS Registration',
  schoolYear:           '',
  implementingUnit:     '',
  relatedPartner:       '',
  relatedPartnerName:   '',
  relatedApplicant:     '',
  relatedApplicantName: '',
  dateSubmitted:        '',
  dateApproved:         '',
  deadline:             '',
  status:               'Pending',
  referenceNumber:      '',
  remarks:              '',
};

// ── Component ─────────────────────────────────────────────────────────────
export default function ChedActivities() {
  const [activities,  setActivities]  = useState([]);
  const [stats,       setStats]       = useState({ total: 0, pending: 0, submitted: 0, approved: 0, rejected: 0 });
  const [partners,    setPartners]    = useState([]);
  const [applicants,  setApplicants]  = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [search,      setSearch]      = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter,   setTypeFilter]   = useState('All');
  const [yearFilter,   setYearFilter]   = useState('All');

  // Add / Edit modal
  const [showModal,  setShowModal]  = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [saving,     setSaving]     = useState(false);

  // View details modal
  const [viewItem, setViewItem] = useState(null);

  // ── Fetch ──
  const fetchAll = async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter !== 'All') params.status       = statusFilter;
      if (typeFilter   !== 'All') params.activityType = typeFilter;
      if (yearFilter   !== 'All') params.schoolYear   = yearFilter;
      if (search)                 params.search       = search;
      const [aRes, sRes] = await Promise.all([
        api.get('/chedactivities', { params }),
        api.get('/chedactivities/stats'),
      ]);
      setActivities(aRes.data);
      setStats(sRes.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchAll(); }, [statusFilter, typeFilter, yearFilter]);

  useEffect(() => {
    api.get('/partners').then(r => setPartners(r.data)).catch(() => {});
    api.get('/applicants').then(r => setApplicants(r.data)).catch(() => {});
  }, []);

  // Unique school years from loaded activities for the filter dropdown
  const schoolYears = [...new Set(activities.map(a => a.schoolYear).filter(Boolean))].sort().reverse();

  // ── Open Add ──
  const openAdd = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  // ── Open Edit ──
  const openEdit = (a) => {
    setViewItem(null);
    setEditTarget(a);
    setForm({
      activityName:         a.activityName         || '',
      activityType:         a.activityType         || 'IAS Registration',
      schoolYear:           a.schoolYear           || '',
      implementingUnit:     a.implementingUnit     || '',
      relatedPartner:       a.relatedPartner       || '',
      relatedPartnerName:   a.relatedPartnerName   || '',
      relatedApplicant:     a.relatedApplicant     || '',
      relatedApplicantName: a.relatedApplicantName || '',
      dateSubmitted:        a.dateSubmitted ? a.dateSubmitted.slice(0, 10) : '',
      dateApproved:         a.dateApproved  ? a.dateApproved.slice(0, 10)  : '',
      deadline:             a.deadline      ? a.deadline.slice(0, 10)      : '',
      status:               a.status        || 'Pending',
      referenceNumber:      a.referenceNumber || '',
      remarks:              a.remarks        || '',
    });
    setShowModal(true);
  };

  // ── Save ──
  const handleSave = async () => {
    if (!form.activityName.trim()) return;
    setSaving(true);
    try {
      const payload = { ...form };
      // Denormalise partner/applicant names
      if (form.relatedPartner) {
        const p = partners.find(x => x._id === form.relatedPartner);
        if (p) payload.relatedPartnerName = p.institutionName;
      }
      if (form.relatedApplicant) {
        const a = applicants.find(x => x._id === form.relatedApplicant);
        if (a) payload.relatedApplicantName = a.studentName;
      }
      if (editTarget) {
        await api.put(`/chedactivities/${editTarget._id}`, payload);
      } else {
        await api.post('/chedactivities', payload);
      }
      setShowModal(false);
      fetchAll();
    } catch (err) { console.error(err); }
    finally { setSaving(false); }
  };

  // ── Delete ──
  const handleDelete = async (id) => {
    if (!window.confirm('Delete this CHED activity record?')) return;
    await api.delete(`/chedactivities/${id}`);
    setViewItem(null);
    fetchAll();
  };

  const displayed = activities.filter(a =>
    !search || a.activityName.toLowerCase().includes(search.toLowerCase())
  );

  const statCards = [
    { label: 'Total',          value: stats.total     },
    { label: 'Pending',        value: stats.pending   },
    { label: 'Submitted',      value: stats.submitted },
    { label: 'Approved',       value: stats.approved  },
    { label: 'For Revision',   value: stats.rejected  },
  ];

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="ched-page">

      {/* Stat cards */}
      <div className="ched-stat-grid">
        {statCards.map(s => (
          <div className="stat-card" key={s.label}>
            <div className="stat-label">{s.label}</div>
            <div className="stat-value">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Header */}
      <div className="ched-header">
        <div>
          <h2 className="ched-title">CHED Activities</h2>
          <p className="ched-sub">Track CHED submissions, endorsements, and compliance activities.</p>
        </div>
        <button className="btn btn-primary" onClick={openAdd}>
          <AddOutlinedIcon sx={{ fontSize: 15 }} /> Add Activity
        </button>
      </div>

      {/* Toolbar */}
      <div className="ched-toolbar">
        <div className="ched-search">
          <SearchOutlinedIcon sx={{ fontSize: 15, color: '#9ca3af' }} />
          <input
            placeholder="Search activity name…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && fetchAll()}
          />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="All">Status: All</option>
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
        <span className="ched-count">{displayed.length} record{displayed.length !== 1 ? 's' : ''}</span>
      </div>

      {/* Table */}
      <div className="card ched-table-card">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Activity Name</th>
                <th>Type</th>
                <th>School Year</th>
                <th>Implementing Unit</th>
                <th>Related Partner</th>
                <th>Related Participant</th>
                <th>Deadline</th>
                <th>Date Submitted</th>
                <th>Date Approved</th>
                <th>Ref. No.</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={11} style={{ textAlign: 'center', color: '#9ca3af', padding: 24 }}>Loading…</td></tr>
              ) : displayed.length === 0 ? (
                <tr><td colSpan={11} className="ched-empty">No CHED activities found. Click "Add Activity" to create one.</td></tr>
              ) : (
                displayed.map(a => (
                  <tr key={a._id} style={{ cursor: 'pointer' }} onClick={() => setViewItem(a)}>
                    <td style={{ fontWeight: 600, color: '#2563eb' }}>{a.activityName}</td>
                    <td><span className="ched-type-tag">{a.activityType}</span></td>
                    <td>{a.schoolYear || '—'}</td>
                    <td>{a.implementingUnit || '—'}</td>
                    <td style={{ fontSize: 12 }}>{a.relatedPartnerName || '—'}</td>
                    <td style={{ fontSize: 12 }}>{a.relatedApplicantName || '—'}</td>
                    <td>
                      <span className={isDeadlineSoon(a.deadline) ? 'ched-deadline-warn' : ''}>
                        {fmt(a.deadline)}
                      </span>
                    </td>
                    <td>{fmt(a.dateSubmitted)}</td>
                    <td>{fmt(a.dateApproved)}</td>
                    <td style={{ fontSize: 12 }}>{a.referenceNumber || '—'}</td>
                    <td><StatusBadge status={a.status} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── View Details Modal ── */}
      {viewItem && (
        <div className="ched-modal-overlay" onClick={() => setViewItem(null)}>
          <div className="ched-modal" style={{ maxWidth: 740 }} onClick={e => e.stopPropagation()}>
            <div className="ched-modal-header">
              <div>
                <h3>{viewItem.activityName}</h3>
                <p>{viewItem.activityType}{viewItem.schoolYear ? ` · ${viewItem.schoolYear}` : ''}</p>
              </div>
              <div className="ched-modal-header-actions">
                <button className="action-btn" title="Edit" onClick={() => openEdit(viewItem)}>
                  <EditOutlinedIcon sx={{ fontSize: 15 }} />
                </button>
                <button className="action-btn danger" title="Delete" onClick={() => handleDelete(viewItem._id)}>
                  <DeleteForeverOutlinedIcon sx={{ fontSize: 15 }} />
                </button>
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
                <div className="ched-detail-section-title">Related Records</div>
                <div className="ched-detail-grid">
                  <div className="ched-detail-row"><span>Partner</span>{viewItem.relatedPartnerName || '—'}</div>
                  <div className="ched-detail-row"><span>Participant</span>{viewItem.relatedApplicantName || '—'}</div>
                </div>
              </div>

              {viewItem.remarks && (
                <div className="ched-detail-section">
                  <div className="ched-detail-section-title">Remarks</div>
                  <p className="ched-detail-text">{viewItem.remarks}</p>
                </div>
              )}

            </div>

            <div className="ched-modal-footer">
              <button className="btn btn-primary" onClick={() => setViewItem(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Add / Edit Modal ── */}
      {showModal && (
        <div className="ched-modal-overlay" onClick={() => setShowModal(false)}>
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
                      placeholder="e.g. 2024–2025"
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

              {/* Related Records */}
              <div>
                <div className="ched-form-section-title">Related Records (optional)</div>
                <div className="ched-form-grid">
                  <div className="ched-form-group">
                    <label>Related Partner Institution</label>
                    <select
                      value={form.relatedPartner}
                      onChange={e => {
                        const p = partners.find(x => x._id === e.target.value);
                        setForm(f => ({ ...f, relatedPartner: e.target.value, relatedPartnerName: p?.institutionName || '' }));
                      }}
                    >
                      <option value="">— None —</option>
                      {partners.map(p => <option key={p._id} value={p._id}>{p.institutionName}</option>)}
                    </select>
                  </div>
                  <div className="ched-form-group">
                    <label>Related Participant</label>
                    <select
                      value={form.relatedApplicant}
                      onChange={e => {
                        const a = applicants.find(x => x._id === e.target.value);
                        setForm(f => ({ ...f, relatedApplicant: e.target.value, relatedApplicantName: a?.studentName || '' }));
                      }}
                    >
                      <option value="">— None —</option>
                      {applicants.map(a => <option key={a._id} value={a._id}>{a.studentName}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {/* Remarks */}
              <div>
                <div className="ched-form-section-title">Remarks</div>
                <div className="ched-form-group">
                  <textarea
                    placeholder="Any additional remarks or notes…"
                    value={form.remarks}
                    onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))}
                  />
                </div>
              </div>

            </div>

            <div className="ched-modal-footer">
              <button className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
              <button
                className="btn btn-primary"
                disabled={saving || !form.activityName.trim()}
                onClick={handleSave}
              >
                {saving ? 'Saving…' : editTarget ? 'Update Activity' : 'Add Activity'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
