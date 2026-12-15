import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { EditBtn, DeleteBtn, DownloadBtn } from '../components/TableActions';
import { SkeletonTableRows } from '../components/Skeleton';
import SearchableSelect from '../components/SearchableSelect';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import Tooltip from '@mui/material/Tooltip';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import CloseIcon from '@mui/icons-material/Close';
import LinkOutlinedIcon from '@mui/icons-material/LinkOutlined';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import UnarchiveOutlinedIcon from '@mui/icons-material/UnarchiveOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import './DocuHub.css';
import downloadCSV from '../utils/downloadCSV';

const DIRS = [
  'All Documents',
  'MOUs & Agreements',
  'Narrative Reports',
  'Evaluations',
  'CHED Documents',
  'Social Media Posts',
  'Evidence',
  'Accomplishment Reports',
  'Templates',
];

const DIR_TYPE_MAP = {
  'All Documents':          null,
  'MOUs & Agreements':      ['MOU','MOA','Framework of Cooperation','Student Exchange Agreement','Agreement regarding Cooperation','Affiliation Agreement'],
  'Narrative Reports':      ['Narrative Report'],
  'Evaluations':            ['Evaluation'],
  'CHED Documents':         ['CHED IAS Registration','CHED R02 Report','CHED IAS Linkage Registry'],
  'Social Media Posts':     ['Social Media Post'],
  'Evidence':               ['Evidence'],
  'Accomplishment Reports': ['Accomplishment Report'],
  'Templates':              ['Template'],
};

const statusBadge = (s) => {
  const map = {
    Signed:         'badge-signed',
    Draft:          'badge-draft',
    'Under Review': 'badge-review',
    Expired:        'badge-expired',
    Submitted:      'badge-signed',
    Pending:        'badge-review',
  };
  return <span className={`badge ${map[s] || ''}`}>{s}</span>;
};

const EMPTY_FORM = {
  documentName: '',
  partner: '', partnerName: '',          // partner ObjectId + denorm name
  applicant: '', applicantName: '',       // applicant ObjectId + denorm name
  externalLink: '',
  type: 'MOU', status: 'Draft',
  schoolYear: '', year: new Date().getFullYear(),
  mobility: 'N/A', isAccomplishmentReport: false,
};

export default function DocuHub() {
  const [docs,       setDocs]       = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [confirmDlg, setConfirmDlg] = useState(null);
  const [activeDir,  setActiveDir]  = useState('All Documents');
  const [status,     setStatus]     = useState('All');
  const [showModal,  setShowModal]  = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [file,       setFile]       = useState(null);
  const [fileError,  setFileError]  = useState('');
  const [saving,     setSaving]     = useState(false);
  const [saveError, setSaveError] = useState('');
  const [dragOver,   setDragOver]   = useState(false);

  // School year validation
  const isValidSchoolYear = (v) => { const m = /^(\d{4})-(\d{4})$/.exec(v); return m && parseInt(m[2]) === parseInt(m[1]) + 1; };
  const [schoolYearError, setSchoolYearError] = useState('');
  const [stats,      setStats]      = useState({ total: 0, byType: [] });
  const [storage,    setStorage]    = useState({ usedGB: 0, capGB: 50, percent: 0, displayUsed: '0 MB', displayCap: '50 GB' });
  const [showArchived, setShowArchived] = useState(false);
  const { user } = useAuth();
  const isViewer = user?.role === 'viewer';
  const location = useLocation();
  const navigate = useNavigate();

  // Info modal state
  const [viewDoc, setViewDoc] = useState(null);

  // Deep-link: ?open=<docId>
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const openId = params.get('open');
    if (openId && docs.length > 0) {
      const found = docs.find(d => d._id === openId);
      if (found) {
        setViewDoc(found);
        navigate(location.pathname, { replace: true });
      }
    }
  }, [location.search, docs]);

  // Dropdown option lists
  const [partners,   setPartners]   = useState([]);
  const [applicants, setApplicants] = useState([]);

  // Fetch partner and applicant lists once for dropdowns
  useEffect(() => {
    api.get('/partners').then(r => setPartners(r.data)).catch(() => {});
    api.get('/applicants').then(r => setApplicants(r.data)).catch(() => {});
  }, []);

  const activeTypes = DIR_TYPE_MAP[activeDir];

  const fetchDocs = async () => {
    setLoading(true);
    try {
      const params = {};
      if (activeTypes) params.types = activeTypes.join(',');
      if (status !== 'All') params.status = status;
      if (showArchived) params.includeArchived = 'true';
      const [docsRes, statsRes, storageRes] = await Promise.all([
        api.get('/documents', { params }),
        api.get('/documents/stats'),
        api.get('/documents/storage'),
      ]);
      setDocs(docsRes.data);
      setStats(statsRes.data);
      setStorage(storageRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchDocs(); }, [activeDir, status, showArchived]);

  const dirCount = (dir) => {
    if (dir === 'All Documents') return stats.total;
    const types = DIR_TYPE_MAP[dir] || [];
    return types.reduce((sum, t) => sum + (stats.byType?.find(b => b._id === t)?.count || 0), 0);
  };

  const openAdd = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setFile(null);
    setFileError('');
    setShowModal(true);
    setSaveError('');
  };

  const openEdit = (d) => {
    setEditTarget(d);
    setForm({
      ...EMPTY_FORM,
      ...d,
      partner:   d.partner?._id   || d.partner   || '',
      applicant: d.applicant?._id || d.applicant || '',
      partnerName:   d.partner?.institutionName || d.partnerName   || '',
      applicantName: d.applicant?.studentName   || d.applicantName || '',
    });
    setFile(null);
    setFileError('');
    setShowModal(true);
    setSaveError('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (form.schoolYear && !isValidSchoolYear(form.schoolYear)) {
      setSchoolYearError('Format must be YYYY-YYYY (consecutive years, e.g. 2026-2027)');
      return;
    }
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        // skip empty ObjectId fields so backend doesn't receive empty string
        if ((k === 'partner' || k === 'applicant') && !v) return;
        fd.append(k, v);
      });
      if (file) fd.append('file', file);

      if (editTarget) {
        await api.put(`/documents/${editTarget._id}`, fd, { timeout: 60000 });
      } else {
        await api.post('/documents', fd, { timeout: 60000 });
      }
      setShowModal(false);
      setForm(EMPTY_FORM);
      setFile(null);
      setEditTarget(null);
      setSchoolYearError('');
      fetchDocs();
    } catch (err) {
      console.error(err);
      setSaveError(err?.response?.data?.message || 'Upload failed. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setConfirmDlg({
      message: 'Are you sure you want to delete this document?',
      onConfirm: async () => { setConfirmDlg(null); await api.delete(`/documents/${id}`); fetchDocs(); },
    });
  };

  const handleArchive = async (id) => {
    try {
      await api.put(`/documents/${id}/archive`);
      fetchDocs();
    } catch (err) {
      console.error(err);
    }
  };

  const handleUnarchive = async (id) => {
    try {
      await api.put(`/documents/${id}/unarchive`);
      fetchDocs();
    } catch (err) {
      console.error(err);
    }
  };

  // Derive display names from populated refs or denorm fields
  const getPartnerName  = (d) => d.partner?.institutionName  || d.partnerName   || '—';
  const getApplicantName = (d) => d.applicant?.studentName    || d.applicantName  || '—';

  return (
    <div className="docuhub">
      <ConfirmDialog open={!!confirmDlg} title="Delete Document" message={confirmDlg?.message} onConfirm={confirmDlg?.onConfirm} onCancel={() => setConfirmDlg(null)} />
      <div className="docuhub-body">
        {/* Left Sidebar */}
        <div className="docuhub-sidebar">
          <div className="dh-section">
            <div className="dh-section-title">Directories</div>
            <ul className="dir-list">
              {DIRS.map(d => (
                <li
                  key={d}
                  className={`dir-item${activeDir === d ? ' active' : ''}`}
                  onClick={() => setActiveDir(d)}
                >
                  <span className="dir-icon"><FolderOutlinedIcon sx={{ fontSize: 15 }} /></span>
                  <span className="dir-name">{d}</span>
                  <span className="dir-count">{dirCount(d)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="dh-section">
            <div className="dh-section-title">Cloud Storage</div>
            <div className="storage-info">
              <div className="storage-text">
                {storage.displayUsed} of {storage.displayCap} used
              </div>
              <div className="storage-bar">
                <div
                  className="storage-fill"
                  style={{ width: `${Math.min(storage.percent, 100)}%`, minWidth: storage.percent > 0 ? '4px' : '0' }}
                />
              </div>
              <div className="storage-pct">{storage.percent}%</div>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="docuhub-main">
          <div className="dh-toolbar">
            <div className="dh-filters">
              <select value={status} onChange={e => setStatus(e.target.value)}>
                <option value="All">Status: All Docs</option>
                <option>Signed</option><option>Draft</option>
                <option>Under Review</option><option>Submitted</option>
                <option>Expired</option><option>Pending</option>
              </select>
              <label className="dh-archive-toggle" title="Show archived documents">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={e => setShowArchived(e.target.checked)}
                />
                <span>Show Archived</span>
              </label>
            </div>
            <div className="dh-actions" style={{ marginLeft: 'auto' }}>
              <button className="btn btn-outline" onClick={() => {
                const params = new URLSearchParams();
                if (activeTypes) params.set('types', activeTypes.join(','));
                if (status !== 'All') params.set('status', status);
                downloadCSV(`reports/export/documents?${params.toString()}`, `documents-${activeDir.toLowerCase().replace(/[^a-z0-9]+/g,'-')}.csv`);
              }}>
                <FileDownloadOutlinedIcon sx={{ fontSize: 15 }} /> Export List
              </button>
              {!isViewer && (
                <button className="btn btn-primary" onClick={openAdd}>
                  <UploadFileOutlinedIcon sx={{ fontSize: 15 }} /> Upload Document
                </button>
              )}
            </div>
          </div>

          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Document Name</th>
                  <th>Partner Institution</th>
                  <th>Participant</th>
                  <th>Chain</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>School Year</th>
                  <th>Mobility</th>
                  <th>Last Modified</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <SkeletonTableRows rows={6} cols={9} />
                ) : docs.length === 0 ? (
                  <tr><td colSpan={9} style={{ textAlign: 'center', color: '#9ca3af', padding: 24 }}>No documents found</td></tr>
                ) : (
                  docs.map(d => (
                    <tr key={d._id} className={d.isArchived ? 'doc-row-archived' : ''} style={{ cursor: 'pointer' }} onClick={() => setViewDoc(d)}>
                      <td className="doc-name">
                        <span style={{ fontWeight: 600, color: '#292974' }}>{d.documentName}</span>
                        {d.isArchived && <span className="badge badge-archived" style={{ marginLeft: 6 }}>Archived</span>}
                      </td>
                      <td className="doc-partner">{getPartnerName(d)}</td>
                      <td className="doc-applicant">{getApplicantName(d)}</td>
                      <td style={{ textAlign: 'center' }}>
                        {(d.partner || d.partnerName) && (d.applicant || d.applicantName) ? (
                          <span title={`${getPartnerName(d)} ↔ ${getApplicantName(d)}`} style={{
                            background: '#dcfce7', color: '#16a34a',
                            fontSize: 11, fontWeight: 700, padding: '2px 8px',
                            borderRadius: 10, cursor: 'default',
                          }}>Linked</span>
                        ) : (d.partner || d.partnerName) ? (
                          <span style={{ background: '#d1d5e8', color: '#292974', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10 }}>Partner</span>
                        ) : (d.applicant || d.applicantName) ? (
                          <span style={{ background: '#fef9c3', color: '#a16207', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10 }}>Participant</span>
                        ) : (
                          <span style={{ color: '#d1d5db', fontSize: 12 }}>—</span>
                        )}
                      </td>
                      <td><span className="doc-type">{d.type}</span></td>
                      <td>{statusBadge(d.status)}</td>
                      <td>{d.schoolYear || d.year || '—'}</td>
                      <td>
                        <span className={`mobility-tag mobility-${d.mobility?.toLowerCase().replace(' ', '-')}`}>
                          {d.mobility}
                        </span>
                      </td>
                      <td>{new Date(d.updatedAt).toISOString().slice(0, 10)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Document Info Modal */}
      {viewDoc && (
        <div className="modal-overlay" onClick={() => setViewDoc(null)}>
          <div className="modal" style={{ maxWidth: 540, width: '95%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1rem' }}>Document Info</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                {/* File actions */}
                {(viewDoc.filePath || viewDoc.externalLink) && (
                  <>
                    <Tooltip title="Open file in new tab" arrow>
                      <a
                        href={viewDoc.externalLink?.startsWith('http') ? viewDoc.externalLink : `${window.location.origin}/uploads/${viewDoc.filePath?.replace(/\\/g,'/').split('/').pop()}`}
                        target="_blank" rel="noreferrer"
                        className="action-btn" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}
                      >
                        <OpenInNewOutlinedIcon sx={{ fontSize: 18 }} />
                      </a>
                    </Tooltip>
                    <Tooltip title="Download" arrow>
                      <a
                        href={viewDoc.externalLink?.startsWith('http') ? viewDoc.externalLink : `${window.location.origin}/uploads/${viewDoc.filePath?.replace(/\\/g,'/').split('/').pop()}`}
                        download={viewDoc.documentName || 'document'}
                        className="action-btn" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}
                      >
                        <FileDownloadOutlinedIcon sx={{ fontSize: 18 }} />
                      </a>
                    </Tooltip>
                  </>
                )}
                {!isViewer && (
                  <>
                    <Tooltip title="Edit" arrow>
                      <button className="action-btn" onClick={() => { setViewDoc(null); openEdit(viewDoc); }}>
                        <EditOutlinedIcon sx={{ fontSize: 18 }} />
                      </button>
                    </Tooltip>
                    {!viewDoc.isArchived
                      ? <Tooltip title="Archive" arrow>
                          <button className="action-btn" onClick={() => { handleArchive(viewDoc._id); setViewDoc(null); }}>
                            <ArchiveOutlinedIcon sx={{ fontSize: 18 }} />
                          </button>
                        </Tooltip>
                      : <Tooltip title="Unarchive" arrow>
                          <button className="action-btn" onClick={() => { handleUnarchive(viewDoc._id); setViewDoc(null); }}>
                            <UnarchiveOutlinedIcon sx={{ fontSize: 18 }} />
                          </button>
                        </Tooltip>
                    }
                    <Tooltip title="Delete" arrow>
                      <button className="action-btn" style={{ color: '#dc2626' }}
                        onClick={() => { handleDelete(viewDoc._id); setViewDoc(null); }}>
                        <DeleteOutlineOutlinedIcon sx={{ fontSize: 18 }} />
                      </button>
                    </Tooltip>
                  </>
                )}
                <Tooltip title="Close" arrow>
                  <button className="action-btn" onClick={() => setViewDoc(null)}>
                    <CloseIcon sx={{ fontSize: 18 }} />
                  </button>
                </Tooltip>
              </div>
            </div>
            <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <div className="detail-row"><span>Name</span><strong>{viewDoc.documentName}</strong></div>
              <div className="detail-row"><span>Type</span><span>{viewDoc.type || '—'}</span></div>
              <div className="detail-row"><span>Status</span>{statusBadge(viewDoc.status)}</div>
              <div className="detail-row"><span>School Year</span><span>{viewDoc.schoolYear || viewDoc.year || '—'}</span></div>
              <div className="detail-row"><span>Mobility</span><span>{viewDoc.mobility || '—'}</span></div>
              {viewDoc.partnerName && (
                <div className="detail-row">
                  <span>Partner</span>
                  <span
                    style={{ color: '#292974', fontWeight: 500, cursor: 'pointer', textDecoration: 'underline' }}
                    onClick={() => { setViewDoc(null); navigate(`/partners?open=${viewDoc.partner?._id || viewDoc.partner}`); }}
                    title="View partner record"
                  >{viewDoc.partnerName}</span>
                </div>
              )}
              {viewDoc.applicantName && (
                <div className="detail-row">
                  <span>Participant</span>
                  <span
                    style={{ color: '#292974', fontWeight: 500, cursor: 'pointer', textDecoration: 'underline' }}
                    onClick={() => { setViewDoc(null); navigate(`/applicants?open=${viewDoc.applicant?._id || viewDoc.applicant}`); }}
                    title="View participant record"
                  >{viewDoc.applicantName}</span>
                </div>
              )}
              {viewDoc.externalLink && (
                <div className="detail-row">
                  <span>External Link</span>
                  <a href={viewDoc.externalLink} target="_blank" rel="noreferrer" style={{ color: '#292974', fontSize: 13 }}>
                    <LinkOutlinedIcon sx={{ fontSize: 13, verticalAlign: 'middle' }} /> Open Link
                  </a>
                </div>
              )}
              <div className="detail-row"><span>Last Modified</span><span>{new Date(viewDoc.updatedAt).toISOString().slice(0, 10)}</span></div>
            </div>
          </div>
        </div>
      )}

      {/* Upload / Edit Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal dh-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editTarget ? 'Edit Document' : 'Upload Document'}</h3>
              <button className="modal-close" onClick={() => { setShowModal(false); setSchoolYearError(''); }}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              {/* Row 1: Document Name (full width) */}
              <div className="dh-form-grid">
                <div className="form-group dh-full">
                  <label>Document Name *</label>
                  <input required placeholder="Enter document name" value={form.documentName}
                    onChange={e => setForm({ ...form, documentName: e.target.value })} />
                </div>

                {/* Row 2: Partner + Participant */}
                <div className="form-group">
                  <label>Partner Institution</label>
                  <SearchableSelect
                    value={form.partner}
                    placeholder="— Select Partner —"
                    options={partners.map(p => ({ value: p._id, label: `${p.institutionName} (${p.country})` }))}
                    onChange={(val, label) => setForm({ ...form, partner: val, partnerName: label.replace(/ \(.*\)$/, '') })}
                  />
                  {form.partner && <span className="dh-linked">✓ Linked</span>}
                </div>

                <div className="form-group">
                  <label>Participant</label>
                  <SearchableSelect
                    value={form.applicant}
                    placeholder="— Select Participant —"
                    options={applicants.map(a => ({ value: a._id, label: a.studentName + (a.school ? ` (${a.school})` : '') }))}
                    onChange={(val, label) => setForm({ ...form, applicant: val, applicantName: label.replace(/ \(.*\)$/, '') })}
                  />
                  {form.applicant && <span className="dh-linked">✓ Linked</span>}
                </div>

                {/* Row 3: Type + Status */}
                <div className="form-group">
                  <label>Type *</label>
                  <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
                    <optgroup label="Agreements">
                      <option>MOU</option><option>MOA</option>
                      <option>Framework of Cooperation</option>
                      <option>Student Exchange Agreement</option>
                      <option>Agreement regarding Cooperation</option>
                      <option>Affiliation Agreement</option>
                    </optgroup>
                    <optgroup label="Participant Compliance">
                      <option>Narrative Report</option><option>Evaluation</option>
                      <option>Social Media Post</option><option>Evidence</option>
                    </optgroup>
                    <optgroup label="CHED">
                      <option>CHED IAS Registration</option>
                      <option>CHED R02 Report</option>
                      <option>CHED IAS Linkage Registry</option>
                    </optgroup>
                    <optgroup label="General">
                      <option>Accomplishment Report</option>
                      <option>Report</option><option>Template</option><option>Other</option>
                    </optgroup>
                  </select>
                </div>

                <div className="form-group">
                  <label>Status</label>
                  <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                    <option>Draft</option><option>Signed</option>
                    <option>Under Review</option><option>Submitted</option>
                    <option>Expired</option><option>Pending</option>
                  </select>
                </div>

                {/* Row 4: School Year + Mobility */}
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
                  <label>Mobility</label>
                  <select value={form.mobility} onChange={e => setForm({ ...form, mobility: e.target.value })}>
                    <option>N/A</option><option>Inbound</option>
                    <option>Outbound</option><option>Faculty</option>
                  </select>
                </div>

                {/* Row 5: External Link (full width) */}
                <div className="form-group dh-full">
                  <label>External Link (Google Drive / URL)</label>
                  <input type="url" placeholder="https://drive.google.com/…"
                    value={form.externalLink}
                    onChange={e => setForm({ ...form, externalLink: e.target.value })} />
                </div>

                {/* Row 6: Drag & Drop File Area (full width) */}
                <div className="form-group dh-full">
                  <label>
                    File Upload
                    {editTarget && <span style={{ fontSize: 11, color: '#9ca3af', marginLeft: 6 }}>(leave blank to keep existing)</span>}
                  </label>
                  <div
                    className={`dh-dropzone${dragOver ? ' drag-over' : ''}${file ? ' has-file' : ''}`}
                    onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={e => {
                      e.preventDefault();
                      setDragOver(false);
                      const dropped = e.dataTransfer.files[0];
                      if (dropped) {
                        const ext = dropped.name.split('.').pop().toLowerCase();
                        if (!['pdf', 'doc', 'docx'].includes(ext)) {
                          setFileError('Only PDF and Word documents (.doc, .docx) are accepted.');
                          return;
                        }
                        setFileError('');
                        setFile(dropped);
                      }
                    }}
                    onClick={() => document.getElementById('dh-file-input').click()}
                  >
                    {file ? (
                      <>
                        <span className="dh-drop-icon">✔</span>
                        <span className="dh-drop-name">{file.name}</span>
                        <span className="dh-drop-size">{(file.size / 1024).toFixed(1)} KB</span>
                        <button type="button" className="dh-drop-remove"
                          onClick={e => { e.stopPropagation(); setFile(null); }}>✕</button>
                      </>
                    ) : (
                      <>
                        <span className="dh-drop-icon">☁</span>
                        <span className="dh-drop-label">Drag & drop a file here, or <span className="dh-drop-browse">browse</span></span>
                        <span className="dh-drop-hint">PDF, DOC, DOCX only</span>
                      </>
                    )}
                  </div>
                  <input id="dh-file-input" type="file" style={{ display: 'none' }}
                    accept=".pdf,.doc,.docx"
                    onChange={e => {
                      const f = e.target.files[0];
                      if (!f) return;
                      const ext = f.name.split('.').pop().toLowerCase();
                      if (!['pdf', 'doc', 'docx'].includes(ext)) {
                        setFileError('Only PDF and Word documents (.doc, .docx) are accepted.');
                        e.target.value = '';
                        return;
                      }
                      setFileError('');
                      setFile(f);
                    }} />
                  {fileError && <div className="dh-file-error">{fileError}</div>}
                </div>

                {/* Accomplishment flag */}
                <div className="dh-checkbox-row dh-full">
                  <input
                    type="checkbox"
                    id="dh-accomplishment"
                    checked={form.isAccomplishmentReport}
                    onChange={e => setForm({ ...form, isAccomplishmentReport: e.target.checked })}
                  />
                  <label htmlFor="dh-accomplishment">Mark as Accomplishment Report</label>
                </div>
              </div>

              <div className="modal-actions">
              {saveError && <div className="form-save-error">{saveError}</div>}
                <button type="button" className="btn btn-outline" onClick={() => { setShowModal(false); setSchoolYearError(''); }}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving…' : editTarget ? 'Update' : 'Upload'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
