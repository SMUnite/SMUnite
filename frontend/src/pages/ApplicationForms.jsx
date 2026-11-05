import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import CloseIcon from '@mui/icons-material/Close';
import ListAltOutlinedIcon from '@mui/icons-material/ListAltOutlined';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import { ViewBtn, DeleteBtn } from '../components/TableActions';
import ConfirmDialog from '../components/ConfirmDialog';
import './ApplicationForms.css';
import downloadCSV from '../utils/downloadCSV';
import { SkeletonTableRows } from '../components/Skeleton';

const fmt = (d) => d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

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
    Pending:  'badge-pending',
    Accepted: 'badge-accepted',
    Rejected: 'badge-rejected',
  };
  return <span className={`badge ${map[status] || ''}`}>{status}</span>;
};

export default function ApplicationForms() {
  const [forms,      setForms]      = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [selected,   setSelected]   = useState(null);
  const [confirmDlg, setConfirmDlg] = useState(null);
  const [syncing,    setSyncing]    = useState(false);
  const [syncMsg,    setSyncMsg]    = useState('');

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

  const handleDelete = (id, name) => {
    setConfirmDlg({
      title: 'Delete Application',
      message: `Delete the application from ${name}? This cannot be undone.`,
      onConfirm: async () => {
        setConfirmDlg(null);
        try {
          await api.delete(`/applicationforms/${id}`);
          setForms(prev => prev.filter(f => f._id !== id));
          if (selected?._id === id) setSelected(null);
        } catch (err) {
          console.error(err);
        }
      },
    });
  };

  const syncAccepted = async () => {
    setSyncing(true);
    setSyncMsg('');
    try {
      const res = await api.post('/applicationforms/repair-accepted');
      const { fixed, skipped } = res.data;
      setSyncMsg(`${fixed} created, ${skipped} already existed.`);
    } catch (err) {
      setSyncMsg('Sync failed.');
      console.error(err);
    } finally {
      setSyncing(false);
    }
  };

  const pending  = forms.filter(f => f.status === 'Pending').length;
  const accepted = forms.filter(f => f.status === 'Accepted').length;
  const rejected = forms.filter(f => f.status === 'Rejected').length;

  return (
    <div className="af-page">
      <ConfirmDialog
        open={!!confirmDlg}
        title={confirmDlg?.title}
        message={confirmDlg?.message}
        onConfirm={confirmDlg?.onConfirm}
        onCancel={() => setConfirmDlg(null)}
      />

      {/* ── Header ── */}
      <div className="af-header">
        <div className="af-header-actions">
          {syncMsg && <span className="af-sync-msg">{syncMsg}</span>}
          <button className="btn btn-outline btn-sm" onClick={syncAccepted} disabled={syncing} title="Backfill Participant records for accepted applications">
            <SyncOutlinedIcon sx={{ fontSize: 14 }} /> {syncing ? 'Syncing…' : 'Sync Participants'}
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => downloadCSV('reports/export/applications', 'applications.csv')}>
            <FileDownloadOutlinedIcon sx={{ fontSize: 14 }} /> Export CSV
          </button>
          <a href="/apply" target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
            <OpenInNewOutlinedIcon sx={{ fontSize: 14 }} /> Public Form
          </a>
        </div>
      </div>

      {/* ── Stat cards ── */}
      <div className="af-stats stat-grid-compact">
        <div className="stat-card">
          <div className="stat-icon"><ListAltOutlinedIcon sx={{ fontSize: 20 }} /></div>
          <div className="stat-label">Total</div>
          <div className="stat-value">{forms.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon"><HourglassEmptyOutlinedIcon sx={{ fontSize: 20, color: '#d97706' }} /></div>
          <div className="stat-label">Pending</div>
          <div className="stat-value" style={{ color: '#d97706' }}>{pending}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon"><CheckCircleOutlinedIcon sx={{ fontSize: 20, color: '#16a34a' }} /></div>
          <div className="stat-label">Accepted</div>
          <div className="stat-value" style={{ color: '#16a34a' }}>{accepted}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon"><CancelOutlinedIcon sx={{ fontSize: 20, color: '#ef4444' }} /></div>
          <div className="stat-label">Rejected</div>
          <div className="stat-value" style={{ color: '#ef4444' }}>{rejected}</div>
        </div>
      </div>

      {/* ── Table ── */}
      <div className="card af-table-card">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Applicant Name</th>
                <th>Activity</th>
                <th>Course & Year</th>
                <th>Date Applied</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonTableRows rows={6} cols={6} />
              ) : forms.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: '#9ca3af', padding: 32 }}>No applications yet.</td></tr>
              ) : (
                forms.map(f => (
                  <tr key={f._id} onClick={() => setSelected(f)} style={{ cursor: 'pointer' }}>
                    <td style={{ fontWeight: 600 }}>{formalFormName(f)}</td>
                    <td>{f.internalizationActivity || '—'}</td>
                    <td style={{ fontSize: 12, color: '#6b7280' }}>{f.courseAndYear || '—'}</td>
                    <td style={{ fontSize: 12, whiteSpace: 'nowrap', color: '#6b7280' }}>{fmt(f.dateOfApplication || f.createdAt)}</td>
                    <td><StatusBadge status={f.status} /></td>
                    <td onClick={e => e.stopPropagation()}>
                      <div className="row-actions">
                        <ViewBtn onClick={() => setSelected(f)} />
                        {f.status !== 'Accepted' && (
                          <button className="action-btn af-accept-btn" title="Accept" onClick={() => updateStatus(f._id, 'Accepted')}>
                            <CheckCircleOutlinedIcon sx={{ fontSize: 16 }} />
                          </button>
                        )}
                        {f.status !== 'Rejected' && (
                          <button className="action-btn af-reject-btn" title="Reject" onClick={() => updateStatus(f._id, 'Rejected')}>
                            <CancelOutlinedIcon sx={{ fontSize: 16 }} />
                          </button>
                        )}
                        <DeleteBtn onClick={() => handleDelete(f._id, formalFormName(f))} />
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

      {/* ── Detail modal ── */}
      {selected && (
        <div className="modal-overlay" onClick={() => setSelected(null)}>
          <div className="modal" style={{ maxWidth: 660 }} onClick={e => e.stopPropagation()}>

            {/* Modal header */}
            <div className="modal-header">
              <div>
                <h3 style={{ fontSize: 17, fontWeight: 700 }}>{formalFormName(selected)}</h3>
                <p style={{ fontSize: 12, color: '#6b7280', marginTop: 3 }}>
                  {selected.internalizationActivity || '—'} · {fmt(selected.dateOfApplication || selected.createdAt)}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <StatusBadge status={selected.status} />
                <button className="modal-close" onClick={() => setSelected(null)}>
                  <CloseIcon sx={{ fontSize: 18 }} />
                </button>
              </div>
            </div>

            {/* Detail rows */}
            <div className="af-detail-body">
              {[
                ['Activity',                        selected.internalizationActivity],
                ['Date of Activity',                selected.dateOfActivity],
                ['Place of Activity',               selected.placeOfActivity],
                ['Sponsors / Organizers',           selected.sponsors],
                ['International Partners',          selected.internationalPartners],
                ['Reason / Motivation',             selected.reasonForApplying],
                ['Home Address',                    selected.homeAddress],
                ['Date of Birth',                   fmt(selected.dateOfBirth)],
                ['Place of Birth',                  selected.placeOfBirth],
                ['Contact Number',                  selected.contactNumber],
                ['Email',                           selected.email],
                ['Facebook',                        selected.facebookName],
                ['Passport No.',                    selected.passportNumber],
                ['Passport Valid Until',            fmt(selected.passportValidUntil)],
                ['Course & Year',                   selected.courseAndYear],
                ['Co-Curricular Affiliations',      selected.coCurricularAffiliations],
                ['Position / Role',                 selected.positionRole],
                ['Academic Activities Conducted',   selected.activitiesConducted],
                ['Extra-Curricular Affiliations',   selected.extraCurricularAffiliations],
                ['Extra Activities Conducted',      selected.extraActivitiesConducted],
                ['International Mobility Exp.',     selected.internationalMobilityExperience],
              ].map(([label, val]) => val ? (
                <div key={label} className="af-detail-row">
                  <span className="af-detail-label">{label}</span>
                  <span className="af-detail-val">{val}</span>
                </div>
              ) : null)}
            </div>

            {/* Modal actions */}
            <div className="modal-actions">
              {selected.status !== 'Accepted' && (
                <button className="btn btn-primary" onClick={() => updateStatus(selected._id, 'Accepted')}>
                  <CheckCircleOutlinedIcon sx={{ fontSize: 15 }} /> Accept
                </button>
              )}
              {selected.status !== 'Rejected' && (
                <button className="btn btn-danger" onClick={() => updateStatus(selected._id, 'Rejected')}>
                  <CancelOutlinedIcon sx={{ fontSize: 15 }} /> Reject
                </button>
              )}
              <button className="btn btn-outline" onClick={() => handleDelete(selected._id, formalFormName(selected))}>
                Delete
              </button>
              <button className="btn btn-outline" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
