import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../api/axios';
import { notifyMutated } from '../utils/notifyMutated';
import ConfirmDialog from '../components/ConfirmDialog';
import SearchableSelect from '../components/SearchableSelect';
import { EditBtn, DeleteBtn } from '../components/TableActions';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import { SkeletonTableRows, SkeletonDetailRows } from '../components/Skeleton';
import CloseIcon from '@mui/icons-material/Close';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';
import FlightTakeoffOutlinedIcon from '@mui/icons-material/FlightTakeoffOutlined';
import FlightLandOutlinedIcon from '@mui/icons-material/FlightLandOutlined';
import PendingActionsOutlinedIcon from '@mui/icons-material/PendingActionsOutlined';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import useDebounce from '../hooks/useDebounce';
import MultiSearchInput from '../components/MultiSearchInput';
import { useAuth } from '../context/AuthContext';
import './Applicants.css';
import './PartnerHistory.css';
import '../components/MultiStepModal.css';
import downloadCSV from '../utils/downloadCSV';

// Valid enum values for backend models
const VALID_MOBILITY_TYPES    = ['Outbound Filipino Students', 'Inbound Foreign Students', 'IZN Involvement of Faculty', 'Foreign Visitors'];
const VALID_ACTIVITY_TYPES    = ['Student Exchange', 'Faculty Exchange', 'Research', 'Internship / Practicum', 'Dual Degree', 'Joint Program', 'Conference / Event', 'Other'];
const VALID_ACTIVITY_STATUSES = ['Planned', 'Ongoing', 'Completed'];
const VALID_STATUSES          = ['New', 'Under Review', 'Accepted', 'Rejected'];

const statusBadge = (s) => {
  const map = {
    New: 'badge-new',
    'Under Review': 'badge-review',
    Accepted: 'badge-accepted',
    Rejected: 'badge-rejected',
  };
  return <span className={`badge ${map[s] || ''}`}>{s}</span>;
};

// compact compliance badge summary
const complianceSummary = (a) => {
  const checks = [
    a.narrativeReport      && 'NR',
    a.evaluation           && 'Eval',
    a.socialMediaChecklist && 'SM',
    a.chedIASRegistration  && 'IAS',
    a.chedR02Submission    && 'R02',
    a.chedEndorsement      && 'End',
  ].filter(Boolean);
  if (!checks.length) return <span style={{ color: '#d1d5db' }}>—</span>;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
      {checks.map(c => (
        <span key={c} style={{
          background: '#dcfce7', color: '#16a34a',
          fontSize: 10, fontWeight: 700, padding: '1px 5px', borderRadius: 6,
        }}>{c}</span>
      ))}
    </div>
  );
};

// mobility type badge
const mobilityBadge = (t) => {
  const map = {
    'Outbound Filipino Students': { bg: '#fef9c3', color: '#a16207', short: 'Outbound SMU Students' },
    'Inbound Foreign Students':   { bg: '#dcfce7', color: '#16a34a', short: 'Inbound' },
    'IZN Involvement of Faculty': { bg: '#d1d5e8', color: '#292974', short: 'Faculty' },
    'Foreign Visitors':           { bg: '#f3e8ff', color: '#7c3aed', short: 'Visitor' },
  };
  const s = map[t] || { bg: '#f3f4f6', color: '#6b7280', short: t || '—' };
  return (
    <span title={t} style={{
      background: s.bg, color: s.color,
      fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10, whiteSpace: 'nowrap',
    }}>{s.short}</span>
  );
};

// normalized empty form
const EMPTY_FORM = {
  firstName: '', middleName: '', lastName: '', suffix: '', idNumber: '',
  studentName: '', courseAndYear: '', studentLeadership: '',
  school: '', schoolYear: '',
  mobilityType: '', mobilityDirection: '',
  programType: '', dateOfActivity: '',
  natureOfInvolvement: '', platform: '',
  activityType: '', activityStatus: '',
  activityStartDate: '', activityEndDate: '',
  partnerInstitution: '', partnerInstitutionName: '',
  sendingInstitution: '',
  awardReceived: '', iznAwardReceived: '',
  status: 'New',
  narrativeReport: false, evaluation: false,
  socialMediaChecklist: false, socialMediaLink: '',
  chedIASRegistration: false, chedR02Submission: false,
  chedEndorsement: false,
  globalMobilityAwardQualifier: false,
  notes: '',
};

const EMPTY_PARTICIPATION_FORM = {
  schoolYear: '', programType: '', activityName: '',
  mobilityType: '', mobilityDirection: '',
  activityType: '', activityStatus: '',
  activityStartDate: '', activityEndDate: '',
  dateOfActivity: '', platform: '', natureOfInvolvement: '',
  partnerInstitution: '', partnerInstitutionName: '',
  sendingInstitution: '',
  narrativeReport: false, evaluation: false,
  socialMediaChecklist: false, socialMediaLink: '',
  chedIASRegistration: false, chedR02Submission: false, chedEndorsement: false,
  globalMobilityAwardQualifier: false,
  awardReceived: '', iznAwardReceived: '', status: 'New', notes: '',
};

// build full name from parts
const buildFullName = (f) => {
  const parts = [
    (f.firstName  || '').trim(),
    (f.middleName || '').trim(),
    (f.lastName   || '').trim(),
  ].filter(Boolean);
  const base = parts.join(' ');
  return f.suffix ? `${base} ${f.suffix}` : base;
};

// format name as "Last, First Middle Suffix"
const SUFFIXES = ['Jr.', 'Sr.', 'II', 'III', 'IV'];
const formalName = (nameOrApplicant) => {
  // use stored name parts directly
  if (nameOrApplicant && typeof nameOrApplicant === 'object') {
    const { firstName = '', middleName = '', lastName = '', suffix = '', studentName = '' } = nameOrApplicant;
    if (lastName) {
      const given = [firstName, middleName].filter(Boolean).join(' ');
      const base  = given ? `${lastName}, ${given}` : lastName;
      return suffix ? `${base} ${suffix}` : base;
    }
    // Fall through to string path using studentName
    return formalName(studentName);
  }

  // plain string fallback path
  const name = nameOrApplicant;
  if (!name) return '—';
  const tokens = name.trim().split(/\s+/);
  if (tokens.length === 1) return name;

  let suffix = '';
  let parts  = tokens;
  if (SUFFIXES.includes(tokens[tokens.length - 1])) {
    suffix = tokens[tokens.length - 1];
    parts  = tokens.slice(0, -1);
  }
  if (parts.length < 2) return suffix ? `${parts.join(' ')} ${suffix}` : parts.join(' ');

  // First token = first name, everything else = last name (preserves "Delos Santos" etc.)
  const firstName = parts[0];
  const lastName  = parts.slice(1).join(' ');
  const base      = `${lastName}, ${firstName}`;
  return suffix ? `${base} ${suffix}` : base;
};

export default function Applicants() {
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const isViewer = authUser?.role === 'viewer';
  const [applicants, setApplicants] = useState([]);
  const [partners,   setPartners]   = useState([]);
  const [stats,      setStats]      = useState({
    total: 0, inbound: 0, outbound: 0, accepted: 0, pending: 0, awardQualifiers: 0,
  });
  const [loading,    setLoading]    = useState(true);
  const [search,     setSearch]     = useState('');
  const [searchTerms, setSearchTerms] = useState([]); // multi-search pills
  const debouncedSearch = useDebounce(search, 400);
  const [mobility,   setMobility]   = useState('All');
  const [sort,       setSort]       = useState('name-asc');
  const [showModal,  setShowModal]  = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [saving,     setSaving]     = useState(false);
  const [saveError,  setSaveError]  = useState('');
  const [step,       setStep]       = useState(1);
  const [stepErrors, setStepErrors] = useState({});

  // Participant details view modal
  const [showDetails,     setShowDetails]     = useState(false);
  const [detailApplicant, setDetailApplicant] = useState(null);
  const [detailEvents,    setDetailEvents]    = useState([]);
  const [detailChed,      setDetailChed]      = useState([]);
  const [detailDocs,      setDetailDocs]      = useState([]);
  const [detailTab,       setDetailTab]       = useState('info'); // info | events | ched | docs
  const [detailLoading,   setDetailLoading]   = useState(false);

  // Document preview modal
  const [previewDoc, setPreviewDoc] = useState(null);

  // Participation History state (mirrors renewal history pattern)
  const [participations,        setParticipations]        = useState([]);
  const [participationLoading,  setParticipationLoading]  = useState(false);
  const [showParticipationForm, setShowParticipationForm] = useState(false);
  const [editingParticipation,  setEditingParticipation]  = useState(null);
  const [participationForm,     setParticipationForm]     = useState({});
  const [participationSaving,   setParticipationSaving]   = useState(false);
  const [participationFormError, setParticipationFormError] = useState('');
  const [participationYearFilter, setParticipationYearFilter] = useState('All');

  // School year validation
  const isValidSchoolYear = (v) => { const m = /^(\d{4})-(\d{4})$/.exec(v); return m && parseInt(m[2]) === parseInt(m[1]) + 1; };
  const [schoolYearError, setSchoolYearError] = useState('');
  const [partSchoolYearError, setPartSchoolYearError] = useState('');

  // Duplicate-check dialog state
  const [dupCheckLoading, setDupCheckLoading] = useState(false);
  const [dupMatches,      setDupMatches]      = useState(null);
  const [showDupDialog,   setShowDupDialog]   = useState(false);
  const [dupChoice,       setDupChoice]       = useState(null);   // null | 'existing' | 'new'
  const [dupTargetId,     setDupTargetId]     = useState(null);   // _id of matched participant
  const dupCheckedNameRef = useRef('');

  useEffect(() => {
    api.get('/partners').then(r => setPartners(r.data)).catch(() => {});
  }, []);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const params = {};
      if (mobility !== 'All') params.mobilityType = mobility;
      if (debouncedSearch)    params.search = debouncedSearch;
      params.sort = sort;
      const [appRes, statsRes] = await Promise.all([
        api.get('/applicants', { params }),
        api.get('/applicants/stats'),
      ]);
      setApplicants(appRes.data);
      setStats(statsRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, [mobility, debouncedSearch, sort]);

  // Auto-open from URL ?open=[id]
  const location = useLocation();
  useEffect(() => {
    if (loading || applicants.length === 0) return;
    const openId = new URLSearchParams(location.search).get('open');
    if (!openId) return;
    const match = applicants.find(a => a._id === openId);
    if (match) {
      openDetails(match);
      navigate(window.location.pathname, { replace: true });
    }
  }, [loading, applicants, location.search]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fire duplicate check when first and last name are both filled in Add mode
  useEffect(() => {
    if (!showModal || editTarget) return;
    const first  = (form.firstName  || '').trim();
    const last   = (form.lastName   || '').trim();
    if (!first || !last) return;
    const fullName = buildFullName(form);
    if (dupCheckedNameRef.current === fullName) return;
    dupCheckedNameRef.current = fullName;
    setDupCheckLoading(true);
    api.get('/applicants/check-duplicate', { params: { name: fullName, firstName: first, lastName: last } })
      .then(res => {
        if (res.data.length > 0) {
          setDupMatches(res.data);
          setShowDupDialog(true);
        }
      })
      .catch(err => console.error('Duplicate check failed:', err))
      .finally(() => setDupCheckLoading(false));
  }, [form.firstName, form.lastName, showModal, editTarget]);

  const openAdd = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setStep(1);
    setStepErrors({});
    setSaveError('');
    dupCheckedNameRef.current = '';
    setDupChoice(null);
    setDupTargetId(null);
    setShowModal(true);
  };

  const openDetails = async (a, initialTab = 'info') => {
    setDetailApplicant(a);
    setShowDetails(true);
    setDetailTab(initialTab);
    setDetailEvents([]);
    setDetailChed([]);
    setDetailDocs([]);
    setParticipations([]);
    setShowParticipationForm(false);
    setParticipationForm(EMPTY_PARTICIPATION_FORM);
    setParticipationFormError('');
    setParticipationYearFilter('All');
    setDetailLoading(true);
    try {
      const [evRes, chedRes, docRes, partRes] = await Promise.all([
        api.get(`/applicants/${a._id}/events`),
        api.get(`/applicants/${a._id}/chedactivities`),
        api.get(`/applicants/${a._id}/documents`),
        api.get(`/applicants/${a._id}/participations`),
      ]);
      setDetailEvents(evRes.data);
      setDetailChed(chedRes.data);
      setDetailDocs(docRes.data);
      setParticipations(partRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenParticipationForm = (record = null) => {
    if (record) {
      setEditingParticipation(record);
      setParticipationForm({
        ...EMPTY_PARTICIPATION_FORM,
        ...record,
        activityStartDate: record.activityStartDate ? record.activityStartDate.slice(0, 10) : '',
        activityEndDate:   record.activityEndDate   ? record.activityEndDate.slice(0, 10)   : '',
        partnerInstitution: record.partnerInstitution?._id || record.partnerInstitution || '',
      });
    } else {
      setEditingParticipation(null);
      setParticipationForm({ ...EMPTY_PARTICIPATION_FORM });
    }
    setParticipationFormError('');
    setShowParticipationForm(true);
  };

  const handleSaveParticipation = async () => {
    if (!participationForm.programType && !participationForm.activityName) {
      setParticipationFormError('Activity / Program name is required.');
      return;
    }
    if (!participationForm.mobilityType) {
      setParticipationFormError('Mobility Type is required.');
      return;
    }
    if (!participationForm.activityStatus) {
      setParticipationFormError('Activity Status is required.');
      return;
    }
    if (participationForm.schoolYear && !isValidSchoolYear(participationForm.schoolYear)) {
      setPartSchoolYearError('Format must be YYYY-YYYY (consecutive years, e.g. 2026-2027)');
      return;
    }
    setParticipationSaving(true);
    try {
      const payload = {
        ...participationForm,
        activityName: participationForm.activityName || participationForm.programType,
      };
      if (!payload.partnerInstitution)   delete payload.partnerInstitution;
      if (!payload.activityType)         delete payload.activityType;
      if (!payload.platform)             delete payload.platform;
      if (!payload.natureOfInvolvement)  delete payload.natureOfInvolvement;
      // Clamp enum fields to valid backend values
      if (payload.activityType && !VALID_ACTIVITY_TYPES.includes(payload.activityType)) delete payload.activityType;
      if (!VALID_STATUSES.includes(payload.status))                   payload.status          = 'New';

      let saved;
      if (editingParticipation) {
        const res = await api.put(
          `/applicants/${detailApplicant._id}/participations/${editingParticipation._id}`,
          payload
        );
        saved = res.data;
        setParticipations(prev => prev.map(p => (p._id === saved._id ? saved : p)));
      } else {
        const res = await api.post(
          `/applicants/${detailApplicant._id}/participations`,
          payload
        );
        saved = res.data;
        setParticipations(prev => [saved, ...prev]);
      }
      setShowParticipationForm(false);
      setParticipationForm(EMPTY_PARTICIPATION_FORM);
      setEditingParticipation(null);
      setParticipationFormError('');
      setPartSchoolYearError('');
    } catch (err) {
      setParticipationFormError(err.response?.data?.message || 'Failed to save.');
    } finally {
      setParticipationSaving(false);
    }
  };

  const handleDeleteParticipation = async (histId) => {
    setConfirmDlg({
      message: 'Are you sure you want to delete this participation record?',
      onConfirm: async () => {
        setConfirmDlg(null);
        try {
          await api.delete(`/applicants/${detailApplicant._id}/participations/${histId}`);
          setParticipations(prev => prev.filter(p => p._id !== histId));
        } catch (err) { console.error(err); }
      },
    });
  };

  const openEdit = (a) => {
    setEditTarget(a);
    // Use stored name parts if available (new records), otherwise decompose studentName
    let firstName  = a.firstName  || '';
    let middleName = a.middleName || '';
    let lastName   = a.lastName   || '';
    let suffix     = '';

    if (!firstName && !lastName) {
    // handle legacy contact format
      const raw = a.studentName || '';
      const tokens = raw.trim().split(/\s+/);
      let nameParts = tokens;
      if (tokens.length > 1 && SUFFIXES.includes(tokens[tokens.length - 1])) {
        suffix    = tokens[tokens.length - 1];
        nameParts = tokens.slice(0, -1);
      }
      firstName  = nameParts[0]  || '';
      // Everything after the first word is treated as last name to preserve multi-word surnames
      lastName   = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';
      middleName = '';
    }

    setForm({
      ...EMPTY_FORM,
      ...a,
      firstName, middleName, lastName, suffix,
      partnerInstitution:     a.partnerInstitution?._id || a.partnerInstitution || '',
      partnerInstitutionName: a.partnerInstitution?.institutionName || a.partnerInstitutionName || '',
      activityStartDate: a.activityStartDate ? a.activityStartDate.slice(0, 10) : '',
      activityEndDate:   a.activityEndDate   ? a.activityEndDate.slice(0, 10)   : '',
    });
    setStep(1);
    setStepErrors({});
    setShowModal(true);
    setSaveError('');
  };

  const handleSave = async () => {
    await _doSave();
  };

  const _doSave = async () => {
    if (form.schoolYear && !isValidSchoolYear(form.schoolYear)) {
      setSchoolYearError('Format must be YYYY-YYYY (consecutive years, e.g. 2026-2027)');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const payload = {
        ...form,
        studentName: buildFullName(form),
        firstName:   (form.firstName  || '').trim(),
        middleName:  (form.middleName || '').trim(),
        lastName:    (form.lastName   || '').trim(),
      };
      if (!payload.partnerInstitution)   delete payload.partnerInstitution;
      if (!payload.activityType)         delete payload.activityType;
      if (!payload.platform)             delete payload.platform;
      if (!payload.natureOfInvolvement)  delete payload.natureOfInvolvement;
      // Clamp enum fields to valid backend values
      if (payload.activityType && !VALID_ACTIVITY_TYPES.includes(payload.activityType)) delete payload.activityType;
      if (!VALID_STATUSES.includes(payload.status))                   payload.status          = 'New';
      if (editTarget) {
        await api.put(`/applicants/${editTarget._id}`, payload);
      } else if (dupChoice === 'existing' && dupTargetId) {
        await api.post(`/applicants/${dupTargetId}/participations`, payload);
      } else {
        await api.post('/applicants', payload);
      }
      setShowModal(false);
      setStep(1);
      fetchAll();
    } catch (err) {
      console.error(err);
      setSaveError(err.response?.data?.message || 'Failed to save. Please check required fields.');
    } finally {
      setSaving(false);
    }
  };

  const [confirmDlg, setConfirmDlg] = useState(null);

  const handleDelete = async (id) => {
    setConfirmDlg({
      message: 'Are you sure you want to delete this participant?',
      onConfirm: async () => { setConfirmDlg(null); await api.delete(`/applicants/${id}`); fetchAll(); },
    });
  };

  const statCards = [
    { label: 'Total Participants', value: stats.total,    icon: <PeopleAltOutlinedIcon sx={{ fontSize: 20 }} /> },
    { label: 'Outbound',           value: stats.outbound, icon: <FlightTakeoffOutlinedIcon sx={{ fontSize: 20 }} /> },
    { label: 'Inbound',            value: stats.inbound,  icon: <FlightLandOutlinedIcon sx={{ fontSize: 20 }} /> },
    { label: 'Pending Review',     value: stats.pending,  icon: <PendingActionsOutlinedIcon sx={{ fontSize: 20 }} /> },
  ];

  const isInbound = form.mobilityType === 'Inbound Foreign Students';

  const APPLICANT_STEPS = [
    'Participant Identity',
    'Activity & Partner',
    'Awards & Status',
    'Compliance',
  ];

  const validateApplicantStep = (s) => {
    const errs = {};
    if (s === 1) {
      if (!form.firstName.trim()) errs.firstName = 'First name is required';
      if (!form.lastName.trim())  errs.lastName  = 'Last name is required';
      if (!form.mobilityType)     errs.mobilityType = 'Mobility Type is required';
    }
    if (s === 2) {
      if (!form.programType.trim())  errs.programType    = 'Activity / Program name is required';
      if (!form.activityStatus)      errs.activityStatus = 'Activity Status is required';
    }
    return errs;
  };

  const handleApplicantNext = () => {
    const errs = validateApplicantStep(step);
    if (Object.keys(errs).length) { setStepErrors(errs); return; }
    setStepErrors({});
    setStep(s => s + 1);
  };

  // multi-term client-side filter
  const allTerms = [...searchTerms, ...(search.trim() ? [search.trim()] : [])];
  const displayedApplicants = allTerms.length === 0
    ? applicants
    : applicants.filter(a => {
        const haystack = [
          a.studentName, a.courseAndYear, a.school,
          a.programType, a.partnerInstitutionName,
          a.partnerInstitution?.institutionName,
        ].filter(Boolean).join(' ').toLowerCase();
        return allTerms.some(t => haystack.includes(t.toLowerCase()));
      });

  return (
    <div className="applicants-page">
      <ConfirmDialog open={!!confirmDlg} title="Delete Participant" message={confirmDlg?.message} onConfirm={confirmDlg?.onConfirm} onCancel={() => setConfirmDlg(null)} />

      {/* Duplicate participant dialog */}
      {showDupDialog && dupMatches && (
        <div className="ph-modal-overlay" onClick={() => setShowDupDialog(false)}>
          <div className="ph-modal" style={{ maxWidth: 640 }} onClick={e => e.stopPropagation()}>
            <div className="ph-modal-header">
              <div>
                <h3>Existing Participant Found</h3>
                <p>A participant with a matching name has already been recorded.</p>
              </div>
              <button className="ph-modal-close" onClick={() => setShowDupDialog(false)}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>
            <div className="ph-modal-body">
              {dupMatches.map(match => (
                <div key={match._id} style={{ marginBottom: 20, border: '1px solid #e5e7eb', borderRadius: 8, padding: 14 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>{formalName(match)}</div>
                  <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 10 }}>
                    {match.mobilityType}{match.school ? ` — ${match.school}` : ''}
                    {match.courseAndYear ? ` — ${match.courseAndYear}` : ''}
                  </div>
                  {(match.participations || []).length > 0 ? (
                    <div style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#9ca3af', marginBottom: 6 }}>
                        Participation History ({match.participations.length})
                      </div>
                      {match.participations.map(p => (
                        <div key={p._id} className="ph-tl-card" style={{ marginBottom: 8 }}>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{p.programType || p.activityName || '—'}</div>
                          <div style={{ fontSize: 12, color: '#6b7280' }}>
                            {p.schoolYear && <span style={{ marginRight: 10 }}>{p.schoolYear}</span>}
                            {p.activityStatus && <span>{p.activityStatus}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ fontSize: 12, color: '#9ca3af', marginBottom: 10 }}>No participation records yet.</p>
                  )}
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => { setDupChoice('existing'); setDupTargetId(match._id); setShowDupDialog(false); }}
                    >
                      Record under existing profile
                    </button>
                  </div>
                </div>
              ))}
              <p style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>
                If this is a different individual with the same name, click "Create new entry" below.
              </p>
            </div>
            <div className="ph-modal-footer" style={{ gap: 8 }}>
              <button className="btn btn-primary" onClick={() => { setDupChoice('new'); setShowDupDialog(false); }}>
                Create new entry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stat Cards */}
      <div className="stat-grid stat-grid-compact">
        {statCards.map((s) => (
          <div className="stat-card" key={s.label}>
            <div className="stat-icon">{s.icon}</div>
            <div className="stat-label">{s.label}</div>
            <div className="stat-value">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="applicants-toolbar">
        <MultiSearchInput
          terms={searchTerms}
          onTerms={setSearchTerms}
          inputValue={search}
          onInput={setSearch}
          placeholder="Search participant name— (Enter to add)"
        />
        <select value={mobility} onChange={(e) => setMobility(e.target.value)}>
          <option value="All">Mobility: All</option>
          <option value="Outbound Filipino Students">Outbound SMU Students</option>
          <option value="Inbound Foreign Students">Inbound Foreign Students</option>
          <option value="IZN Involvement of Faculty">IZN Involvement of Faculty</option>
          <option value="Foreign Visitors">Foreign Visitors</option>
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="name-asc">Sort: Name A?Z</option>
          <option value="name-desc">Sort: Name Z?A</option>
          <option value="added-desc">Date Added (Newest)</option>
          <option value="added-asc">Date Added (Oldest)</option>
        </select>
        <span style={{ fontSize: 12, color: '#9ca3af', whiteSpace: 'nowrap' }}>{displayedApplicants.length} participant{displayedApplicants.length !== 1 ? 's' : ''}</span>
        <button className="btn btn-outline btn-sm" style={{ marginLeft: 'auto' }} onClick={() => downloadCSV('reports/export/applicants', 'participants.csv')}>
          <FileDownloadOutlinedIcon sx={{ fontSize: 14 }} /> Export CSV
        </button>
        {!isViewer && (
          <button className="btn btn-primary btn-sm" onClick={openAdd}>
            <AddOutlinedIcon sx={{ fontSize: 14 }} /> Add Participant
          </button>
        )}
      </div>

      {/* Table — 11 columns (normalized from 17) */}
      <div className="card">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Course & School</th>
                <th>Mobility</th>
                <th>Activity / Program</th>
                <th>Partner Institution</th>
                <th>Platform</th>
                <th>Activity Status</th>
                <th>Award</th>
                <th>Compliance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonTableRows rows={8} cols={10} />
              ) : displayedApplicants.length === 0 ? (
                <tr><td colSpan={10} style={{ textAlign: 'center', color: '#9ca3af', padding: 24 }}>No participants found</td></tr>
              ) : (
                displayedApplicants.map((a) => (
                  <tr key={a._id}>
                    <td className="app-name">
                      <button className="td-name-link" onClick={() => openDetails(a)} title="View details">
                        {formalName(a)}
                      </button>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500, fontSize: 13 }}>{a.courseAndYear || '—'}</div>
                      <div style={{ fontSize: 11, color: '#6b7280' }}>{a.school || ''}</div>
                    </td>
                    <td>{mobilityBadge(a.mobilityType)}</td>
                    <td>
                      <div style={{ fontSize: 13 }}>{a.programType}</div>
                      {a.dateOfActivity && <div style={{ fontSize: 11, color: '#9ca3af' }}>{a.dateOfActivity}</div>}
                    </td>
                    <td className="app-institution">
                      {a.partnerInstitution ? (
                        <button className="partner-link"
                          onClick={() => navigate(`/partners?open=${a.partnerInstitution._id || a.partnerInstitution}`)}>
                          {a.partnerInstitutionName || a.partnerInstitution?.institutionName || '—'}
                        </button>
                      ) : (a.partnerInstitutionName || '—')}
                    </td>
                    <td>{a.platform || '—'}</td>
                    <td>
                      {a.activityStatus ? (
                        <span style={{
                          background: a.activityStatus === 'Ongoing' ? '#dcfce7' : a.activityStatus === 'Completed' ? '#f3f4f6' : '#d1d5e8',
                          color: a.activityStatus === 'Ongoing' ? '#16a34a' : a.activityStatus === 'Completed' ? '#6b7280' : '#292974',
                          fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10,
                        }}>{a.activityStatus}</span>
                      ) : '—'}
                    </td>
                    <td style={{ fontSize: 12 }}>{a.awardReceived || '—'}</td>
                    <td>{complianceSummary(a)}</td>
                    <td>{statusBadge(a.status)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Participant Details Modal */}
      {showDetails && detailApplicant && (
        <div className="modal-overlay" onClick={() => setShowDetails(false)}>
          <div className="modal modal-applicant-details" onClick={e => e.stopPropagation()}>

            {/* Header */}
            <div className="modal-header" style={{ padding: '20px 28px 16px', flexShrink: 0 }}>
              <div>
                <h3>{formalName(detailApplicant)}</h3>
                <p style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                  {detailApplicant.mobilityType === 'Outbound Filipino Students' ? 'Outbound SMU Students' : detailApplicant.mobilityType}
                  {detailApplicant.school ? ` — ${detailApplicant.school}` : ''}
                  {detailApplicant.schoolYear ? ` — ${detailApplicant.schoolYear}` : ''}
                </p>
              </div>
              <div className="modal-header-actions">
                {!isViewer && <EditBtn onClick={() => { setShowDetails(false); openEdit(detailApplicant); }} />}
                {!isViewer && <DeleteBtn onClick={() => { handleDelete(detailApplicant._id); setShowDetails(false); }} />}
              </div>
            </div>

            <div className="modal-scrollable-body">

            {/* Tab bar */}
            <div className="detail-tabs" style={{ padding: '0 28px', borderBottom: '2px solid #f3f4f6', marginBottom: 0 }}>
              {[
                { key: 'info',    label: 'Info',                  count: null },
                { key: 'events',  label: 'Events',                count: detailEvents.length },
                { key: 'docs',    label: 'Documents',             count: detailDocs.length },
                { key: 'history', label: 'Participation History', count: participations.length },
              ].map(t => (
                <button
                  key={t.key}
                  className={`detail-tab${detailTab === t.key ? ' active' : ''}`}
                  onClick={() => setDetailTab(t.key)}
                >
                  {t.label}
                  {t.count !== null && (
                    <span className="detail-tab-count">{detailLoading ? '—' : t.count}</span>
                  )}
                </button>
              ))}
            </div>

            {/* Info tab (existing sections) */}
            {detailTab === 'info' && (<>

            {/* Identity */}
            <section className="detail-section">
              <div className="detail-section-title">Participant Information</div>
              <div className="detail-grid">
                <div className="detail-row"><span>Full Name</span>{formalName(detailApplicant)}</div>
                <div className="detail-row"><span>Course & Year</span>{detailApplicant.courseAndYear || '—'}</div>
                <div className="detail-row"><span>School</span>{detailApplicant.school || '—'}</div>
                <div className="detail-row"><span>School Year</span>{detailApplicant.schoolYear || '—'}</div>
                <div className="detail-row"><span>Mobility Type</span>{mobilityBadge(detailApplicant.mobilityType)}</div>
                <div className="detail-row"><span>Status</span>{statusBadge(detailApplicant.status)}</div>
                {detailApplicant.studentLeadership && (
                  <div className="detail-row"><span>Leadership</span>{detailApplicant.studentLeadership}</div>
                )}
              </div>
            </section>

            {/* Activity */}
            <section className="detail-section">
              <div className="detail-section-title">Activity & Partner</div>
              <div className="detail-grid">
                <div className="detail-row"><span>Program / Activity</span>{detailApplicant.programType || '—'}</div>
                <div className="detail-row"><span>Activity Type</span>{detailApplicant.activityType || '—'}</div>
                <div className="detail-row"><span>Nature of Involvement</span>{detailApplicant.natureOfInvolvement || '—'}</div>
                <div className="detail-row"><span>Platform</span>{detailApplicant.platform || '—'}</div>
                <div className="detail-row">
                  <span>Activity Status</span>
                  {detailApplicant.activityStatus ? (
                    <span style={{
                      background: detailApplicant.activityStatus === 'Ongoing' ? '#dcfce7' : detailApplicant.activityStatus === 'Completed' ? '#f3f4f6' : '#d1d5e8',
                      color: detailApplicant.activityStatus === 'Ongoing' ? '#16a34a' : detailApplicant.activityStatus === 'Completed' ? '#6b7280' : '#292974',
                      fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10,
                    }}>{detailApplicant.activityStatus}</span>
                  ) : '—'}
                </div>
                <div className="detail-row">
                  <span>Partner Institution</span>
                  {(detailApplicant.partnerInstitution?._id || detailApplicant.partnerInstitution)
                    ? (
                      <span
                        style={{ cursor: 'pointer', color: '#292974', fontWeight: 500 }}
                        onClick={() => { setShowDetails(false); navigate(`/partners?open=${detailApplicant.partnerInstitution?._id || detailApplicant.partnerInstitution}`); }}
                        onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                        onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}
                        title="View partner record"
                      >
                        {detailApplicant.partnerInstitutionName || detailApplicant.partnerInstitution?.institutionName || '—'}
                      </span>
                    ) : (detailApplicant.partnerInstitutionName || '—')
                  }
                </div>
                {detailApplicant.sendingInstitution && (
                  <div className="detail-row"><span>Sending Institution</span>{detailApplicant.sendingInstitution}</div>
                )}
                <div className="detail-row">
                  <span>Start Date</span>
                  {detailApplicant.activityStartDate ? detailApplicant.activityStartDate.slice(0, 10) : (detailApplicant.dateOfActivity || '—')}
                </div>
                <div className="detail-row">
                  <span>End Date</span>
                  {detailApplicant.activityEndDate ? detailApplicant.activityEndDate.slice(0, 10) : '—'}
                </div>
              </div>
            </section>

            {/* Awards */}
            <section className="detail-section">
              <div className="detail-section-title">Awards</div>
              <div className="detail-grid">
                <div className="detail-row"><span>Award Received</span>{detailApplicant.awardReceived || '—'}</div>
                <div className="detail-row"><span>IZN Award</span>{detailApplicant.iznAwardReceived || '—'}</div>
                <div className="detail-row">
                  <span>Global Mobility Qualifier</span>
                  {detailApplicant.globalMobilityAwardQualifier ? (
                    <span style={{ background: '#dcfce7', color: '#16a34a', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10 }}>Yes</span>
                  ) : '—'}
                </div>
              </div>
            </section>

            {/* Compliance */}
            <section className="detail-section">
              <div className="detail-section-title">Compliance</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: detailApplicant.socialMediaLink ? 10 : 0 }}>
                {[
                  [detailApplicant.narrativeReport,      'Narrative Report'],
                  [detailApplicant.evaluation,           'Evaluation'],
                  [detailApplicant.socialMediaChecklist, 'Social Media Post'],
                  [detailApplicant.chedIASRegistration,  'CHED IAS Registration'],
                  [detailApplicant.chedR02Submission,    'CHED R02 Submission'],
                  [detailApplicant.chedEndorsement,      'CHED Endorsement'],
                ].map(([checked, label]) => (
                  <span key={label} style={{
                    background: checked ? '#dcfce7' : '#f3f4f6',
                    color: checked ? '#16a34a' : '#9ca3af',
                    fontSize: 12, fontWeight: 600,
                    padding: '3px 10px', borderRadius: 10,
                    border: `1px solid ${checked ? '#bbf7d0' : '#e5e7eb'}`,
                  }}>{label}</span>
                ))}
              </div>
              {detailApplicant.socialMediaLink && (
                <div className="detail-row" style={{ marginTop: 8 }}>
                  <span>Social Media</span>
                  <a href={detailApplicant.socialMediaLink} target="_blank" rel="noopener noreferrer"
                    style={{ color: '#292974', fontSize: 13, textDecoration: 'underline' }}>
                    {detailApplicant.socialMediaLink}
                  </a>
                </div>
              )}
            </section>

            {/* Notes */}
            {detailApplicant.notes && (
              <section className="detail-section">
                <div className="detail-section-title">Notes</div>
                <p style={{ fontSize: 13, color: '#374151', lineHeight: 1.6 }}>{detailApplicant.notes}</p>
              </section>
            )}
            </>)}

            {/* Events tab */}
            {detailTab === 'events' && (
              <section className="detail-section">
                {detailLoading ? (
                  <SkeletonDetailRows rows={4} />
                ) : detailEvents.length === 0 ? (
                  <p className="detail-empty">No events linked to this participant yet.</p>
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
                        {detailEvents.map(ev => {
                          const part = (ev.participants || []).find(
                            p => p.applicant?.toString() === detailApplicant._id || p.participantName === detailApplicant.studentName
                          );
                          return (
                            <tr key={ev._id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/events?open=${ev._id}`)}>
                              <td style={{ fontWeight: 600, color: '#292974' }}>{ev.eventName}</td>
                              <td>{ev.venue || '—'}</td>
                              <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                                {ev.startDate ? new Date(ev.startDate).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'}
                              </td>
                              <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                                {ev.endDate ? new Date(ev.endDate).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'}
                              </td>
                              <td>{part?.role || '—'}</td>
                              <td>
                                <span style={{
                                  background: ev.status === 'Completed' ? '#dcfce7' : ev.status === 'Cancelled' ? '#fee2e2' : '#fef9c3',
                                  color:      ev.status === 'Completed' ? '#16a34a' : ev.status === 'Cancelled' ? '#dc2626' : '#a16207',
                                  borderRadius: 10, padding: '2px 9px', fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
                                }}>{ev.status}</span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* CHED Activities tab — removed per Bug 2 */}

            {/* Documents tab */}
            {detailTab === 'docs' && (
              <section className="detail-section">
                {detailLoading ? (
                  <SkeletonDetailRows rows={4} />
                ) : detailDocs.length === 0 ? (
                  <p className="detail-empty">No documents linked to this participant yet.</p>
                ) : (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Document Name</th><th>Type</th><th>Status</th>
                          <th>School Year</th><th>Link</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailDocs.map(d => (
                          <tr key={d._id} style={{ cursor: 'pointer' }} onClick={() => setPreviewDoc(d)}>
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
                            <td style={{ color: '#6b7280', fontSize: 12 }}>Click to view</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* Participation History tab */}
            {detailTab === 'history' && (
              <section className="detail-section" style={{ paddingTop: 0 }}>
                {!showParticipationForm && !isViewer ? (
                  <button
                    className="btn btn-primary"
                    style={{ marginBottom: 20, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    onClick={() => handleOpenParticipationForm()}
                  >
                    <AddOutlinedIcon sx={{ fontSize: 15 }} /> Add Participation Record
                  </button>
                ) : showParticipationForm ? (
                  <div className="ph-log-form">
                    <div className="ph-log-form-title">
                      {editingParticipation ? 'Edit Participation Record' : 'Log a Participation Record'}
                    </div>
                    {participationFormError && (
                      <p style={{ color: '#dc2626', fontSize: 12, marginBottom: 10 }}>{participationFormError}</p>
                    )}
                    <div className="ph-log-grid">
                      <div className="ph-log-group ph-log-full">
                        <label>Activity / Program Name *</label>
                        <input
                          placeholder="e.g. SEA Teacher Project Batch 10"
                          value={participationForm.programType || ''}
                          onChange={e => setParticipationForm({ ...participationForm, programType: e.target.value, activityName: e.target.value })}
                        />
                      </div>
                      <div className="ph-log-group">
                        <label>School Year</label>
                        <input
                          placeholder="e.g. 2026-2027"
                          value={participationForm.schoolYear || ''}
                          onChange={e => setParticipationForm({ ...participationForm, schoolYear: e.target.value })}
                          onBlur={e => {
                            const v = e.target.value;
                            if (v && !isValidSchoolYear(v)) setPartSchoolYearError('Format must be YYYY-YYYY (consecutive years, e.g. 2026-2027)');
                            else setPartSchoolYearError('');
                          }}
                        />
                        {partSchoolYearError && <div style={{color:'#dc2626',fontSize:12,marginTop:2}}>{partSchoolYearError}</div>}
                      </div>
                      <div className="ph-log-group">
                        <label>Mobility Type</label>
                        <select
                          value={participationForm.mobilityType || ''}
                          onChange={e => setParticipationForm({ ...participationForm, mobilityType: e.target.value, mobilityDirection: '' })}
                        >
                          <option value="">— Select —</option>
                          <option value="Outbound Filipino Students">Outbound SMU Students</option>
                          <option value="Inbound Foreign Students">Inbound Foreign Students</option>
                          <option value="IZN Involvement of Faculty">IZN Involvement of Faculty</option>
                          <option value="Foreign Visitors">Foreign Visitors</option>
                        </select>
                      </div>
                      {participationForm.mobilityType === 'IZN Involvement of Faculty' && (
                        <div className="ph-log-group">
                          <label>Faculty Direction</label>
                          <select
                            value={participationForm.mobilityDirection || ''}
                            onChange={e => setParticipationForm({ ...participationForm, mobilityDirection: e.target.value })}
                          >
                            <option value="">— Select —</option>
                            <option value="Inbound">Inbound (Visiting Faculty)</option>
                            <option value="Outbound">Outbound (SMU Faculty Abroad)</option>
                          </select>
                        </div>
                      )}
                      <div className="ph-log-group">
                        <label>Activity Type</label>
                        <select
                          value={participationForm.activityType || ''}
                          onChange={e => setParticipationForm({ ...participationForm, activityType: e.target.value })}
                        >
                          <option value="">— Select —</option>
                          <option>Student Exchange</option><option>Faculty Exchange</option>
                          <option>Research</option><option>Internship / Practicum</option>
                          <option>Dual Degree</option><option>Joint Program</option>
                          <option>Conference / Event</option><option>Other</option>
                        </select>
                      </div>
                      <div className="ph-log-group">
                        <label>Activity Status</label>
                        <select
                          value={participationForm.activityStatus || ''}
                          onChange={e => setParticipationForm({ ...participationForm, activityStatus: e.target.value })}
                        >
                          <option value="">— Select —</option>
                          <option>Planned</option><option>Ongoing</option><option>Completed</option>
                        </select>
                      </div>
                      <div className="ph-log-group">
                        <label>Platform</label>
                        <input
                          list="ph-platform-options"
                          placeholder="— Select or type —"
                          value={participationForm.platform || ''}
                          onChange={e => setParticipationForm({ ...participationForm, platform: e.target.value })}
                        />
                        <datalist id="ph-platform-options">
                          <option value="Physical" />
                          <option value="Online Course" />
                          <option value="Online" />
                        </datalist>
                      </div>
                      <div className="ph-log-group">
                        <label>Start Date</label>
                        <input
                          type="date"
                          value={participationForm.activityStartDate || ''}
                          onChange={e => setParticipationForm({ ...participationForm, activityStartDate: e.target.value })}
                        />
                      </div>
                      <div className="ph-log-group">
                        <label>End Date</label>
                        <input
                          type="date"
                          value={participationForm.activityEndDate || ''}
                          onChange={e => setParticipationForm({ ...participationForm, activityEndDate: e.target.value })}
                        />
                      </div>
                      <div className="ph-log-group">
                        <label>Partner Institution Name</label>
                        <input
                          placeholder="e.g. Chiang Mai University"
                          value={participationForm.partnerInstitutionName || ''}
                          onChange={e => setParticipationForm({ ...participationForm, partnerInstitutionName: e.target.value })}
                        />
                      </div>
                      <div className="ph-log-group">
                        <label>Nature of Involvement</label>
                        <input
                          list="ph-nature-options"
                          placeholder="— Select or type —"
                          value={participationForm.natureOfInvolvement || ''}
                          onChange={e => setParticipationForm({ ...participationForm, natureOfInvolvement: e.target.value })}
                        />
                        <datalist id="ph-nature-options">
                          <option value="Student Participant" />
                          <option value="Student Exchange" />
                          <option value="Participant" />
                        </datalist>
                      </div>
                      <div className="ph-log-group">
                        <label>Award Received</label>
                        <input
                          placeholder="e.g. Gold Prize"
                          value={participationForm.awardReceived || ''}
                          onChange={e => setParticipationForm({ ...participationForm, awardReceived: e.target.value })}
                        />
                      </div>
                      <div className="ph-log-group">
                        <label>Application Status</label>
                        <select
                          value={participationForm.status || 'New'}
                          onChange={e => setParticipationForm({ ...participationForm, status: e.target.value })}
                        >
                          <option>New</option><option>Under Review</option>
                          <option>Accepted</option><option>Rejected</option>
                        </select>
                      </div>
                      <div className="ph-log-group ph-log-full">
                        <label>Notes</label>
                        <textarea
                          rows={2}
                          value={participationForm.notes || ''}
                          onChange={e => setParticipationForm({ ...participationForm, notes: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="ph-log-actions" style={{ gap: 8 }}>
                      <button
                        className="btn btn-outline"
                        onClick={() => { setShowParticipationForm(false); setParticipationFormError(''); setPartSchoolYearError(''); setEditingParticipation(null); }}
                      >
                        Cancel
                      </button>
                      <button className="btn btn-primary" disabled={participationSaving} onClick={handleSaveParticipation}>
                        {participationSaving ? 'Saving…' : editingParticipation ? 'Update Record' : 'Save Record'}
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Year filter + timeline */}
                {(() => {
                  const entryDate = (r) => r.activityStartDate || r.dateOfActivity || r.createdAt;
                  const years = [...new Set(
                    participations.map(r => { const d = entryDate(r); return d ? new Date(d).getFullYear() : null; }).filter(Boolean)
                  )].sort((a, b) => b - a);
                  const filtered = participationYearFilter === 'All'
                    ? participations
                    : participations.filter(r => {
                        const d = entryDate(r);
                        return d && new Date(d).getFullYear() === parseInt(participationYearFilter);
                      });
                  const fmt = (d) => d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
                  const canEdit = authUser?.role === 'admin' || authUser?.role === 'staff';

                  return (
                    <>
                      <div className="ph-timeline-header">
                        <div className="ph-timeline-label">
                          Participation History ({participationLoading ? '…' : filtered.length}{participationYearFilter !== 'All' ? ` in ${participationYearFilter}` : ' total'})
                        </div>
                        {years.length > 0 && (
                          <select className="ph-year-filter" value={participationYearFilter} onChange={e => setParticipationYearFilter(e.target.value)}>
                            <option value="All">All Years</option>
                            {years.map(y => <option key={y} value={y}>{y}</option>)}
                          </select>
                        )}
                      </div>

                      {participationLoading ? (
                        <div className="ph-timeline-empty">Loading history…</div>
                      ) : participations.length === 0 ? (
                        <div className="ph-timeline-empty">No participation records yet. Click "Add Participation Record" to log one.</div>
                      ) : filtered.length === 0 ? (
                        <div className="ph-timeline-empty">No records for {participationYearFilter}.</div>
                      ) : (
                        <div className="ph-timeline">
                          {filtered.map((r, idx) => (
                            <div className="ph-tl-item" key={r._id}>
                              <div className={`ph-tl-dot${r.activityStatus === 'Completed' ? '' : r.activityStatus === 'Ongoing' ? ' event' : ' pending'}`} />
                              <div className="ph-tl-card">
                                <div className="ph-tl-card-top">
                                  <span className="ph-tl-title">
                                    {r.programType || r.activityName || `Record #${filtered.length - idx}`}
                                  </span>
                                  {r.activityStatus && (
                                    <span style={{
                                      background: r.activityStatus === 'Ongoing' ? '#dcfce7' : r.activityStatus === 'Completed' ? '#f3f4f6' : '#d1d5e8',
                                      color: r.activityStatus === 'Ongoing' ? '#16a34a' : r.activityStatus === 'Completed' ? '#6b7280' : '#292974',
                                      fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10,
                                    }}>{r.activityStatus}</span>
                                  )}
                                </div>
                                <div className="ph-tl-meta">
                                  {r.schoolYear && <span><strong>School Year:</strong> {r.schoolYear}</span>}
                                  <span><strong>Start:</strong> {r.activityStartDate ? r.activityStartDate.slice(0, 10) : (r.dateOfActivity || '—')}</span>
                                  {r.activityEndDate && <span><strong>End:</strong> {r.activityEndDate.slice(0, 10)}</span>}
                                  {r.partnerInstitutionName && <span><strong>Partner:</strong> {r.partnerInstitutionName}</span>}
                                  {r.mobilityType && <span><strong>Type:</strong> {r.mobilityType}</span>}
                                </div>
                                {r.awardReceived && (
                                  <div className="ph-tl-tags">
                                    <span className="ph-tl-tag">🏆 {r.awardReceived}</span>
                                  </div>
                                )}
                                {r.notes && r.notes !== 'Initial participation record created.' && (
                                  <div className="ph-tl-notes">{r.notes}</div>
                                )}
                                <div className="ph-tl-footer">
                                  <span>Logged {fmt(r.createdAt)}{r.recordedByName ? ` by ${r.recordedByName}` : ''}</span>
                                  {canEdit && (
                                    <div style={{ display: 'flex', gap: 4 }}>
                                      <button
                                        className="ph-tl-delete"
                                        title="Edit"
                                        style={{ color: '#292974' }}
                                        onClick={() => handleOpenParticipationForm(r)}
                                      >
                                        ✎
                                      </button>
                                      <button
                                        className="ph-tl-delete"
                                        title="Delete"
                                        onClick={() => handleDeleteParticipation(r._id)}
                                      >
                                        <DeleteForeverOutlinedIcon sx={{ fontSize: 14 }} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </section>
            )}

            </div>{/* end modal-scrollable-body */}

            <div className="modal-actions" style={{ padding: '16px 28px', flexShrink: 0 }}>
              <button className="btn btn-primary" onClick={() => setShowDetails(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Document Preview Modal */}
      {previewDoc && (
        <div className="modal-overlay" onClick={() => setPreviewDoc(null)}>
          <div className="modal" style={{ maxWidth: 500, width: '95%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1rem' }}>Document Info</h3>
              <button className="btn btn-outline" onClick={() => setPreviewDoc(null)} style={{ padding: '4px 8px' }}>✕</button>
            </div>
            <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="detail-row"><span>Name</span><strong>{previewDoc.documentName}</strong></div>
              <div className="detail-row"><span>Type</span><span>{previewDoc.type || '—'}</span></div>
              <div className="detail-row">
                <span>Status</span>
                <span style={{
                  background: previewDoc.status === 'Signed' || previewDoc.status === 'Submitted' ? '#dcfce7' : previewDoc.status === 'Expired' ? '#fee2e2' : '#d1d5e8',
                  color:      previewDoc.status === 'Signed' || previewDoc.status === 'Submitted' ? '#16a34a' : previewDoc.status === 'Expired' ? '#dc2626' : '#292974',
                  borderRadius: 10, padding: '2px 10px', fontSize: 12, fontWeight: 600,
                }}>{previewDoc.status || '—'}</span>
              </div>
              <div className="detail-row"><span>School Year</span><span>{previewDoc.schoolYear || previewDoc.year || '—'}</span></div>
              {previewDoc.remarks && <div className="detail-row"><span>Remarks</span><span>{previewDoc.remarks}</span></div>}
            </div>
            <div className="modal-actions" style={{ padding: '0.75rem 1.5rem 1.25rem', display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              {(previewDoc.externalLink || previewDoc.filePath) && (
                <>
                  <a
                    href={previewDoc.externalLink && previewDoc.externalLink.startsWith('http')
                      ? previewDoc.externalLink
                      : `${window.location.origin}/uploads/${previewDoc.filePath?.replace(/\\/g, '/').split('/').pop()}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-outline"
                    style={{ textDecoration: 'none' }}
                  >
                    Open File
                  </a>
                  <a
                    href={previewDoc.externalLink && previewDoc.externalLink.startsWith('http')
                      ? previewDoc.externalLink
                      : `${window.location.origin}/uploads/${previewDoc.filePath?.replace(/\\/g, '/').split('/').pop()}`}
                    download={previewDoc.documentName || 'document'}
                    className="btn btn-primary"
                    style={{ textDecoration: 'none' }}
                  >
                    Download
                  </a>
                </>
              )}
              <button className="btn btn-outline" onClick={() => setPreviewDoc(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal (Multi-Step) */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal" onClick={e => e.stopPropagation()}>

            {/* Header */}
            <div className="modal-header">
              <div>
                <h3>{editTarget ? 'Edit Participant' : 'Add Participant'}</h3>
                <p style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                  Track a participant's mobility activity
                </p>
              </div>
              <button className="modal-close" onClick={() => { setShowModal(false); setSchoolYearError(''); }}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            {/* Progress bar */}
            <div className="msw-progress">
              {APPLICANT_STEPS.map((_, i) => (
                <div key={i} className={`msw-seg${step > i + 1 ? ' done' : step === i + 1 ? ' active' : ''}`} />
              ))}
            </div>

            {/* Step meta */}
            <div className="msw-meta">
              <span>Step {step} of {APPLICANT_STEPS.length}</span>
              <span className="msw-step-name">{APPLICANT_STEPS[step - 1]}</span>
            </div>

            {/* Step body */}
            <div className="msw-modal-body" style={{ paddingBottom: 4 }}>

              {/* Step 1: Participant Identity */}
              {step === 1 && (
                <>
                  <div className="msw-title">1. Participant Identity</div>
                  <div className="form-grid">
                    <div className={`form-group${stepErrors.firstName ? ' msw-input-error' : ''}`}>
                      <label>First Name *</label>
                      <input
                        placeholder="e.g. Juan"
                        value={form.firstName}
                        onChange={e => setForm({ ...form, firstName: e.target.value })}
                      />
                      {stepErrors.firstName && <span className="msw-field-error">{stepErrors.firstName}</span>}
                    </div>
                    <div className="form-group">
                      <label>Middle Name</label>
                      <input
                        placeholder="e.g. dela Cruz"
                        value={form.middleName}
                        onChange={e => setForm({ ...form, middleName: e.target.value })}
                      />
                    </div>
                    <div className={`form-group${stepErrors.lastName ? ' msw-input-error' : ''}`}>
                      <label>Last Name *</label>
                      <input
                        placeholder="e.g. Santos"
                        value={form.lastName}
                        onChange={e => setForm({ ...form, lastName: e.target.value })}
                      />
                      {stepErrors.lastName && <span className="msw-field-error">{stepErrors.lastName}</span>}
                    </div>
                    <div className="form-group">
                      <label>Suffix</label>
                      <select
                        value={form.suffix}
                        onChange={e => setForm({ ...form, suffix: e.target.value })}
                      >
                        <option value="">— None —</option>
                        <option>Jr.</option>
                        <option>Sr.</option>
                        <option>II</option>
                        <option>III</option>
                        <option>IV</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>ID Number</label>
                      <input
                        placeholder="Student ID / Employee ID / Passport No."
                        value={form.idNumber}
                        onChange={e => setForm({ ...form, idNumber: e.target.value })}
                      />
                    </div>
                    {/* Preview of composed full name */}
                    {(form.firstName || form.lastName) && (
                      <div className="form-group form-full">
                        <label style={{ color: '#9ca3af' }}>Full Name Preview</label>
                        <div style={{
                          padding: '8px 10px',
                          background: '#f9fafb',
                          border: '1px solid #e5e7eb',
                          borderRadius: 6,
                          fontSize: 13,
                          fontWeight: 600,
                          color: '#111827',
                        }}>
                          {buildFullName(form) || '—'}
                        </div>
                      </div>
                    )}
                    <div className="form-group">
                      <label>Course & Year</label>
                      <input placeholder="e.g. BS CS 3rd Year" value={form.courseAndYear}
                        onChange={e => setForm({ ...form, courseAndYear: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label>School / College</label>
                      <select
                        value={form.school}
                        onChange={e => setForm({ ...form, school: e.target.value })}
                      >
                        <option value="">— Select —</option>
                        <option>SAB</option>
                        <option>STEH</option>
                        <option>SEAIT</option>
                        <option>SHANS</option>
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
                      <label>Student Leadership Involvement</label>
                      <input value={form.studentLeadership}
                        onChange={e => setForm({ ...form, studentLeadership: e.target.value })} />
                    </div>
                    <div className={`form-group${stepErrors.mobilityType ? ' msw-input-error' : ''}`}>
                      <label>Mobility Type *</label>
                      <select
                        value={form.mobilityType}
                        onChange={e => setForm({ ...form, mobilityType: e.target.value, mobilityDirection: '' })}
                      >
                        <option value="">— Select —</option>
                        <option value="Outbound Filipino Students">Outbound SMU Students</option>
                        <option value="Inbound Foreign Students">Inbound Foreign Students</option>
                        <option value="IZN Involvement of Faculty">IZN Involvement of Faculty</option>
                        <option value="Foreign Visitors">Foreign Visitors</option>
                      </select>
                      {stepErrors.mobilityType && <span className="msw-field-error">{stepErrors.mobilityType}</span>}
                    </div>
                    {form.mobilityType === 'IZN Involvement of Faculty' && (
                      <div className="form-group">
                        <label>Faculty Direction</label>
                        <select
                          value={form.mobilityDirection || ''}
                          onChange={e => setForm({ ...form, mobilityDirection: e.target.value })}
                        >
                          <option value="">— Select —</option>
                          <option value="Inbound">Inbound (Visiting Faculty)</option>
                          <option value="Outbound">Outbound (SMU Faculty Abroad)</option>
                        </select>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Step 2: Activity & Partner */}
              {step === 2 && (
                <>
                  <div className="msw-title">2. Activity & Partner</div>
                  <div className="form-grid">
                    <div className={`form-group form-full${stepErrors.programType ? ' msw-input-error' : ''}`}>
                      <label>Activity / Program Name *</label>
                      <input placeholder="e.g. SEA Teacher Project Batch 10" value={form.programType}
                        onChange={e => setForm({ ...form, programType: e.target.value })} />
                      {stepErrors.programType && <span className="msw-field-error">{stepErrors.programType}</span>}
                    </div>
                    <div className={`form-group form-full${stepErrors.partnerInstitution ? ' msw-input-error' : ''}`}>
                      <label>Venue / Partner Institution</label>
                      <SearchableSelect
                        value={form.partnerInstitution || ''}
                        onChange={(val, label) => setForm({ ...form, partnerInstitution: val, partnerInstitutionName: label })}
                        options={partners.map(p => ({ value: p._id, label: p.institutionName }))}
                        placeholder="— Search partners —"
                      />
                      <input
                        style={{ marginTop: 6, fontSize: 13 }}
                        placeholder="Or type a name not in the list…"
                        value={form.partnerInstitutionName || ''}
                        onChange={e => setForm({ ...form, partnerInstitutionName: e.target.value, partnerInstitution: '' })}
                      />
                      {stepErrors.partnerInstitution && <span className="msw-field-error">{stepErrors.partnerInstitution}</span>}
                    </div>
                    {form.mobilityType === 'Inbound Foreign Students' && (
                      <div className="form-group form-full">
                        <label>Sending Institution</label>
                        <input placeholder="Home institution of the inbound student"
                          value={form.sendingInstitution}
                          onChange={e => setForm({ ...form, sendingInstitution: e.target.value })} />
                      </div>
                    )}
                    <div className="form-group">
                      <label>Nature of Involvement</label>
                      <select
                        value={form.natureOfInvolvement}
                        onChange={e => setForm({ ...form, natureOfInvolvement: e.target.value })}
                      >
                        <option value="">— Select —</option>
                        <option>Student Participant</option>
                        <option>Student Exchange</option>
                        <option>Participant</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Activity Type</label>
                      <select
                        value={form.activityType || ''}
                        onChange={e => setForm({ ...form, activityType: e.target.value })}
                      >
                        <option value="">— Select —</option>
                        <option>Student Exchange</option>
                        <option>Faculty Exchange</option>
                        <option>Research</option>
                        <option>Internship / Practicum</option>
                        <option>Dual Degree</option>
                        <option>Joint Program</option>
                        <option>Conference / Event</option>
                        <option>Other</option>
                      </select>
                    </div>
                    <div className={`form-group${stepErrors.activityStatus ? ' msw-input-error' : ''}`}>
                      <label>Activity Status *</label>
                      <select
                        value={form.activityStatus || ''}
                        onChange={e => setForm({ ...form, activityStatus: e.target.value })}
                      >
                        <option value="">— Select —</option>
                        <option>Planned</option>
                        <option>Ongoing</option>
                        <option>Completed</option>
                      </select>
                      {stepErrors.activityStatus && <span className="msw-field-error">{stepErrors.activityStatus}</span>}
                    </div>
                    <div className="form-group">
                      <label>Platform</label>
                      <select
                        value={form.platform}
                        onChange={e => setForm({ ...form, platform: e.target.value })}
                      >
                        <option value="">— Select —</option>
                        <option>Physical</option>
                        <option>Online Course</option>
                        <option>Online</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Start Date</label>
                      <input type="date" value={form.activityStartDate || ''}
                        onChange={e => setForm({ ...form, activityStartDate: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label>End Date</label>
                      <input type="date" value={form.activityEndDate || ''}
                        onChange={e => setForm({ ...form, activityEndDate: e.target.value })} />
                    </div>
                    <div className="form-group form-full">
                      <label>Date of Activity <span style={{ fontSize: 11, color: '#9ca3af' }}>(free-text range)</span></label>
                      <input placeholder="e.g. Jan. 30—Feb. 10, 2023" value={form.dateOfActivity}
                        onChange={e => setForm({ ...form, dateOfActivity: e.target.value })} />
                    </div>
                  </div>
                </>
              )}

              {/* Step 3: Awards & Status */}
              {step === 3 && (
                <>
                  <div className="msw-title">3. Awards & Status</div>
                  <div className="form-grid">
                    <div className="form-group">
                      <label>Award Received</label>
                      <input placeholder="e.g. Gold Prize, Top 8" value={form.awardReceived}
                        onChange={e => setForm({ ...form, awardReceived: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label>IZN Award Received</label>
                      <input placeholder="e.g. July 2025" value={form.iznAwardReceived}
                        onChange={e => setForm({ ...form, iznAwardReceived: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label>Application Status</label>
                      <select
                        value={form.status}
                        onChange={e => setForm({ ...form, status: e.target.value })}
                      >
                        <option value="">— Select —</option>
                        <option>New</option>
                        <option>Under Review</option>
                        <option>Accepted</option>
                        <option>Rejected</option>
                      </select>
                    </div>
                    <div className="form-group form-full">
                      <label>Notes</label>
                      <textarea rows={3} value={form.notes}
                        onChange={e => setForm({ ...form, notes: e.target.value })} />
                    </div>
                  </div>
                </>
              )}

              {/* Step 4: Compliance */}
              {step === 4 && (
                <>
                  <div className="msw-title">4. Compliance Checklists</div>
                  <div className="form-grid">
                    <div className="form-group form-full">
                      <label>Social Media Link</label>
                      <input type="url" placeholder="https://..." value={form.socialMediaLink}
                        onChange={e => setForm({ ...form, socialMediaLink: e.target.value })} />
                    </div>
                    <div className="form-group form-full">
                      <label style={{ marginBottom: 8 }}>Document Compliance</label>
                      <div className="msw-checkbox-grid">
                        <label className="msw-checkbox-label">
                          <input type="checkbox" checked={form.narrativeReport}
                            onChange={e => setForm({ ...form, narrativeReport: e.target.checked })} />
                          Narrative Report
                        </label>
                        <label className="msw-checkbox-label">
                          <input type="checkbox" checked={form.evaluation}
                            onChange={e => setForm({ ...form, evaluation: e.target.checked })} />
                          Evaluation
                        </label>
                        <label className="msw-checkbox-label">
                          <input type="checkbox" checked={form.socialMediaChecklist}
                            onChange={e => setForm({ ...form, socialMediaChecklist: e.target.checked })} />
                          Social Media Post
                        </label>
                        <label className="msw-checkbox-label">
                          <input type="checkbox" checked={form.chedIASRegistration}
                            onChange={e => setForm({ ...form, chedIASRegistration: e.target.checked })} />
                          CHED IAS Registration
                        </label>
                        <label className="msw-checkbox-label">
                          <input type="checkbox" checked={form.chedR02Submission}
                            onChange={e => setForm({ ...form, chedR02Submission: e.target.checked })} />
                          CHED R02 Submission
                        </label>
                        <label className="msw-checkbox-label">
                          <input type="checkbox" checked={form.chedEndorsement}
                            onChange={e => setForm({ ...form, chedEndorsement: e.target.checked })} />
                          CHED Endorsement
                        </label>
                        <label className="msw-checkbox-label">
                          <input type="checkbox" checked={form.globalMobilityAwardQualifier}
                            onChange={e => setForm({ ...form, globalMobilityAwardQualifier: e.target.checked })} />
                          Global Mobility Award Qualifier
                        </label>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer navigation */}
            <div className="msw-footer">
              {saveError && (
                <p style={{ color: '#dc2626', fontSize: 12, margin: '0 0 8px', width: '100%' }}>
                  {saveError}
                </p>
              )}
              {step > 1 && (
                <button className="msw-back" type="button"
                  onClick={() => { setStep(s => s - 1); setStepErrors({}); }}>
                  ← Back
                </button>
              )}
              {step < APPLICANT_STEPS.length ? (
                <button className="msw-next" type="button" onClick={handleApplicantNext}>
                  Next Step →
                </button>
              ) : (
                <button className="msw-submit" type="button" disabled={saving} onClick={handleSave}>
                  {saving ? 'Saving…' : editTarget ? 'Update Participant' : dupChoice === 'existing' ? 'Record Participation' : 'Add Participant'}
                </button>
              )}
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
