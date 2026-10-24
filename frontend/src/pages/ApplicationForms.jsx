import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import './ApplicationForms.css';
import downloadCSV from '../utils/downloadCSV';
import { SkeletonTableRows } from '../components/Skeleton';

const fmt = (d) => d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

// Format a form applicant's name as "Last, First Middle Suffix" using stored parts
const formalFormName = (f) => {
  const { firstName = '', middleName = '', lastName = '', suffix = '', prefix = '', name = '' } = f || {};
  if (lastName) {
    const given = [firstName, middleName].filter(Boolean).join(' ');
    const base  = given ? `${lastName}, ${given}` : lastName;
    const full  = suffix ? `${base} ${suffix}` : base;
    return prefix ? `${prefix} ${full}` : full;
  }
  return name || '—';
};

const StatusBadge = ({ status }) => {
  const map = {
    Pending:  { bg: '#fef3c7', color: '#d97706' },
    Accepted: { bg: '#dcfce7', color: '#16a34a' },
    Rejected: { bg: '#fee2e2', color: '#ef4444' },
  };
  const s = map[status] || { bg: '#f3f4f6', color: '#6b7280' };
  return (
    <span style={{ background: s.bg, color: s.color, padding: '2px 10px', borderRadius: 10, fontSize: 11, fontWeight: 700 }}>
      {status}
    </span>
  );
};

export default function ApplicationForms() {
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');

  const fetchForms = async () => {
    setLoading(true);
    try {
      const res = await api.get('/applicationforms');
      setForms(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchForms(); }, []);

  const updateStatus = async (id, status) => {
    try {
      await api.put(`/applicationforms/${id}`, { status });
      setForms(prev => prev.map(f => f._id === id ? { ...f, status } : f));
      if (selected?._id === id) setSelected(s => ({ ...s, status }));
    } catch (err) {
      console.error(err);
    }
  };

  const syncAccepted = async () => {
    setSyncing(true);
    setSyncMsg('');
    try {
      const res = await api.post('/applicationforms/repair-accepted');
      const { fixed, skipped } = res.data;
      setSyncMsg(`Done — ${fixed} participant${fixed !== 1 ? 's' : ''} created, ${skipped} already existed.`);
    } catch (err) {
      setSyncMsg('Sync failed. Check console.');
      console.error(err);
    } finally {
      setSyncing(false);
    }
  };

  const pending   = forms.filter(f => f.status === 'Pending').length;
  const accepted  = forms.filter(f => f.status === 'Accepted').length;
  const rejected  = forms.filter(f => f.status === 'Rejected').length;

  return (
    <div className="af-page">
      {/* Header */}
      <div className="af-header">
        <div>
          <h2 className="af-title">Application Forms</h2>
          <p className="af-sub">Review and manage student internationalization activity applications.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {syncMsg && (
            <span style={{ fontSize: 12, color: '#16a34a', fontWeight: 600 }}>{syncMsg}</span>
          )}
          <button
            className="btn btn-outline"
            style={{ fontSize: 13 }}
            onClick={syncAccepted}
            disabled={syncing}
            title="Create Participant records for all accepted applications that are missing one"
          >
            {syncing ? 'Syncing…' : '⟳ Sync Accepted → Participants'}
          </button>
          <button className="btn btn-outline" style={{ fontSize: 13 }} onClick={() => downloadCSV('reports/export/applications', 'applications.csv')}>
            <FileDownloadOutlinedIcon sx={{ fontSize: 14 }} /> Export CSV
          </button>
          <a href="/apply" target="_blank" rel="noreferrer" className="btn btn-outline" style={{ fontSize: 13 }}>
            View Public Form ↗
          </a>
        </div>
      </div>

      {/* Stat cards */}
      <div className="af-stats">
        <div className="stat-card"><div className="stat-label">Total</div><div className="stat-value">{forms.length}</div></div>
        <div className="stat-card"><div className="stat-label">Pending</div><div className="stat-value" style={{ color: '#d97706' }}>{pending}</div></div>
        <div className="stat-card"><div className="stat-label">Accepted</div><div className="stat-value" style={{ color: '#16a34a' }}>{accepted}</div></div>
        <div className="stat-card"><div className="stat-label">Rejected</div><div className="stat-value" style={{ color: '#ef4444' }}>{rejected}</div></div>
      </div>

      {/* Table */}
      <div className="card af-table-card">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Applicant Name</th>
                <th>Activity</th>
                <th>Course & School</th>
                <th>Date Applied</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonTableRows rows={5} cols={6} />
              ) : forms.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: '#9ca3af', padding: 24 }}>No applications yet.</td></tr>
              ) : (
                forms.map(f => (
                  <tr key={f._id} onClick={() => setSelected(f)} style={{ cursor: 'pointer' }}>
                    <td style={{ fontWeight: 600 }}>{formalFormName(f)}</td>
                    <td>{f.internalizationActivity || '—'}</td>
                    <td style={{ fontSize: 12, color: '#6b7280' }}>{f.courseAndYear || '—'}</td>
                    <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{fmt(f.dateOfApplication || f.createdAt)}</td>
                    <td><StatusBadge status={f.status} /></td>
                    <td onClick={e => e.stopPropagation()}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {f.status !== 'Accepted' && (
                          <button className="af-action-btn accept" onClick={() => updateStatus(f._id, 'Accepted')} title="Accept">
                            <CheckCircleOutlinedIcon sx={{ fontSize: 15 }} />
                          </button>
                        )}
                        {f.status !== 'Rejected' && (
                          <button className="af-action-btn reject" onClick={() => updateStatus(f._id, 'Rejected')} title="Reject">
                            <CancelOutlinedIcon sx={{ fontSize: 15 }} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <span className="table-count">{forms.length} application{forms.length !== 1 ? 's' : ''}</span>
        </div>
      </div>

      {/* Detail panel */}
      {selected && (
        <div className="modal-overlay" onClick={() => setSelected(null)}>
          <div className="modal" style={{ maxWidth: 640 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{formalFormName(selected)}</h3>
                <p style={{ fontSize: 12, color: '#6b7280' }}>{selected.internalizationActivity} · {fmt(selected.dateOfApplication || selected.createdAt)}</p>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <StatusBadge status={selected.status} />
                <button className="modal-close" onClick={() => setSelected(null)}>✕</button>
              </div>
            </div>
            <div style={{ padding: '0 28px 24px', overflow: 'auto', maxHeight: '70vh' }}>
              {[
                ['Activity', selected.internalizationActivity],
                ['Date of Activity', selected.dateOfActivity],
                ['Place of Activity', selected.placeOfActivity],
                ['Sponsors', selected.sponsors],
                ['International Partners', selected.internationalPartners],
                ['Reason / Motivation', selected.reasonForApplying],
                ['Home Address', selected.homeAddress],
                ['Date of Birth', fmt(selected.dateOfBirth)],
                ['Place of Birth', selected.placeOfBirth],
                ['Contact', selected.contactNumber],
                ['Email', selected.email],
                ['Facebook', selected.facebookName],
                ['Passport No.', selected.passportNumber],
                ['Passport Valid Until', fmt(selected.passportValidUntil)],
                ['Course & Year', selected.courseAndYear],
                ['Co-Curricular Affiliations', selected.coCurricularAffiliations],
                ['Position / Role', selected.positionRole],
                ['Academic Activities', selected.activitiesConducted],
                ['Extra-Curricular', selected.extraCurricularAffiliations],
                ['Extra Activities', selected.extraActivitiesConducted],
                ['International Mobility Experience', selected.internationalMobilityExperience],
              ].map(([label, val]) => val ? (
                <div key={label} style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: '4px 12px', padding: '6px 0', borderBottom: '1px solid #f3f4f6', fontSize: 13 }}>
                  <span style={{ fontWeight: 600, color: '#6b7280' }}>{label}</span>
                  <span style={{ color: '#111827' }}>{val}</span>
                </div>
              ) : null)}
            </div>
            <div className="modal-actions">
              {selected.status !== 'Accepted' && (
                <button className="btn btn-primary" onClick={() => updateStatus(selected._id, 'Accepted')}>Accept</button>
              )}
              {selected.status !== 'Rejected' && (
                <button className="btn" style={{ background: '#ef4444', color: '#fff' }} onClick={() => updateStatus(selected._id, 'Rejected')}>Reject</button>
              )}
              <button className="btn btn-outline" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
