import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import './ApplicationFormPage.css';
import useDebounce from '../hooks/useDebounce';
import SearchIcon from '@mui/icons-material/Search';
import DialCodeSelect from '../components/DialCodeSelect';
import { useAuth } from '../context/AuthContext';

// get base API URL
const getBaseURL = () => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL + '/api';
  return '/api'; // use relative URL
};

const BASE_URL = getBaseURL();

const EMPTY_FORM = {
  // Applicant type
  applicantType: '',
  // Activity
  internalizationActivity: '',
  eventRef: '',
  chedActivityRef: '',
  dateOfActivity: '',
  placeOfActivity: '',
  sponsors: '',
  internationalPartners: '',
  dateOfApplication: new Date().toISOString().slice(0, 10),
  reasonForApplying: '',
  // Personal — split name fields
  studentId: '',
  idNumber: '',
  prefix: '',
  firstName: '',
  middleName: '',
  lastName: '',
  suffix: '',
  homeAddress: '',
  dateOfBirth: '',
  placeOfBirth: '',
  contactNumber: '',
  contactDialCode: '',
  email: '',
  facebookName: '',
  passportNumber: '',
  passportValidUntil: '',
  // Academic (Student)
  courseAndYear: '',
  coCurricularAffiliations: '',
  positionRole: '',
  activitiesConducted: '',
  // Extra-curricular (Student)
  extraCurricularAffiliations: '',
  extraActivitiesConducted: '',
  // Faculty/Staff professional background
  department: '',
  positionDesignation: '',
  yearsOfService: '',
  professionalAffiliations: '',
  relevantProjects: '',
  // Exposures
  internationalMobilityExperience: '',
};

const PREFIXES  = ['Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Prof.', 'Engr.', 'Atty.'];
const SUFFIXES  = ['Jr.', 'Sr.', 'II', 'III', 'IV'];

const buildFullName = (f) => {
  const parts = [
    (f.firstName  || '').trim(),
    (f.middleName || '').trim(),
    (f.lastName   || '').trim(),
  ].filter(Boolean);
  const base = parts.join(' ');
  return f.suffix ? `${base} ${f.suffix}` : base;
};

export default function ApplicationFormPage({ formType }) {
  const { user: authUser } = useAuth();
  const [events, setEvents] = useState([]);
  const [chedActivities, setChedActivities] = useState([]);
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    applicantType: formType === 'student' ? 'Student' : formType === 'faculty' ? 'Faculty/Staff' : '',
  }));
  const [selectedActivity, setSelectedActivity] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery]     = useState('');
  const [searchIdNumber, setSearchIdNumber] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [widgetOpen, setWidgetOpen]       = useState(false);
  const debouncedQuery = useDebounce(searchQuery, 400);
  const debouncedIdNumber = useDebounce(searchIdNumber, 400);

  useEffect(() => {
    fetch(`${BASE_URL}/applicationforms/public-events`)
      .then(r => r.json())
      .then(data => {
        setEvents(data.events || []);
        setChedActivities(data.chedActivities || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (debouncedIdNumber.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setSearchLoading(true);
    const params = new URLSearchParams({ idNumber: debouncedIdNumber.trim() });
    if (debouncedQuery.trim().length >= 2) params.set('name', debouncedQuery.trim());
    fetch(`${BASE_URL}/applicationforms/search?${params.toString()}`)
      .then(r => r.json())
      .then(data => {
        setSearchResults(Array.isArray(data) ? data : []);
      })
      .catch(() => setSearchResults([]))
      .finally(() => setSearchLoading(false));
  }, [debouncedIdNumber, debouncedQuery]);

  const handleActivitySelect = (val) => {
    setSelectedActivity(val);
    if (!val) return;

    const [type, id] = val.split('::');
    if (type === 'event') {
      const ev = events.find(e => e._id === id);
      if (ev) {
        setForm(f => ({
          ...f,
          internalizationActivity: ev.eventName,
          eventRef: ev._id,
          chedActivityRef: '',
          dateOfActivity: ev.startDate ? ev.startDate.slice(0, 10) : '',
          placeOfActivity: ev.venue || '',
          sponsors: '',
          internationalPartners: (ev.collaborators || []).map(c => c.partnerName).filter(Boolean).join(', '),
        }));
      }
    } else if (type === 'ched') {
      const ca = chedActivities.find(c => c._id === id);
      if (ca) {
        setForm(f => ({
          ...f,
          internalizationActivity: ca.activityName,
          chedActivityRef: ca._id,
          eventRef: '',
          dateOfActivity: (ca.deadline || ca.dateSubmitted || '').slice(0, 10),
          placeOfActivity: ca.implementingUnit || '',
          sponsors: '',
          internationalPartners: (ca.relatedPartners || []).map(p => p.partnerName).filter(Boolean).join(', '),
        }));
      }
    }
  };

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const truncate = (str, max = 50) =>
    str.length > max ? str.slice(0, max) + '…' : str;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.applicantType) { setError('Please select whether you are applying as a Student or Faculty / Staff.'); return; }
    if (!form.firstName.trim() || !form.lastName.trim()) { setError('First name and last name are required.'); return; }
    if (!form.idNumber.trim()) { setError('ID Number is required.'); return; }
    if (!form.internalizationActivity.trim()) { setError('Please select or enter an Internationalization Activity.'); return; }
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch(`${BASE_URL}/applicationforms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error('Submission failed');
      setSubmitted(true);
    } catch (err) {
      setError('Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="afp-root">
        <div className="afp-header">
          <div className="afp-brand">
            <img src="/SMUnite_PublicForm_Logo.png" alt="SMUnite" className="afp-brand-logo" />
          </div>
        </div>
        <div className="afp-success">
          <div className="afp-success-icon">✓</div>
          <h2>Application Submitted!</h2>
          <p>Your application has been submitted successfully. You will be notified by the Internationalization Office regarding your application status.</p>
          <button className="afp-btn" onClick={() => { setSubmitted(false); setForm({ ...EMPTY_FORM, applicantType: formType === 'student' ? 'Student' : formType === 'faculty' ? 'Faculty/Staff' : '' }); setSelectedActivity(''); }}>
            Submit Another Application
          </button>
          <div style={{ marginTop: 16 }}>
            <Link to="/login" style={{ fontSize: 13, color: '#6b7280', textDecoration: 'underline' }}>
              ← Back to Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="afp-root">
      {/* Auth banner — shown to logged-in users who navigate to a public form */}
      {authUser && (
        <div style={{
          background: '#fffbeb', borderBottom: '2px solid #fcd34d',
          padding: '10px 24px', display: 'flex', alignItems: 'center', gap: 12,
          fontSize: 13, color: '#92400e',
        }}>
          <span>⚠️ You are logged in as <strong>{authUser.name || authUser.email}</strong>.</span>
          <Link to="/dashboard" style={{ color: '#292974', fontWeight: 700, textDecoration: 'underline' }}>
            Go to Dashboard →
          </Link>
        </div>
      )}
      {/* Back to Login link — always visible */}
      <div style={{ background: '#f8fafc', borderBottom: '1px solid #e5e7eb', padding: '8px 24px' }}>
        <Link to="/login" style={{ fontSize: 12, color: '#6b7280', textDecoration: 'none' }}>
          ← Back to Login
        </Link>
      </div>
      {/* Floating name-search widget */}
      <div className="afp-search-widget">
        <button
          type="button"
          className="afp-search-toggle"
          onClick={() => setWidgetOpen(v => !v)}
          aria-label={widgetOpen ? 'Close application search' : 'Search my applications'}
        >
          <SearchIcon fontSize="small" sx={{mr: 1, verticalAlign: 'middle'}} />
          <span className="afp-search-label">{widgetOpen ? 'Close' : 'Find My Applications'}</span>
        </button>

        {widgetOpen && (
          <div className="afp-search-body">
            <div className="afp-search-field-group">
              <label className="afp-search-field-label" htmlFor="afp-search-name">Name</label>
              <input
                id="afp-search-name"
                type="text"
                className="afp-search-input"
                placeholder="Enter your full name"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="afp-search-field-group">
              <label className="afp-search-field-label" htmlFor="afp-search-id">ID Number</label>
              <input
                id="afp-search-id"
                type="text"
                className="afp-search-input"
                placeholder="Student ID / Employee ID / Passport No."
                value={searchIdNumber}
                onChange={e => setSearchIdNumber(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="afp-search-privacy">
              Enter your ID number to find your submitted applications.
            </div>
            {searchLoading && <div className="afp-search-loading">Searching…</div>}
            {searchIdNumber.trim().length >= 2 && !searchLoading && searchResults.length === 0 && (
              <div className="afp-search-empty">No applications found.</div>
            )}
            {searchResults.length > 0 && (
              <ul className="afp-search-results">
                {searchResults.map(r => (
                  <li key={r._id} className="afp-search-result-item">
                    <div className="afp-sri-name">{r.name || `${r.firstName || ''} ${r.lastName || ''}`.trim()}</div>
                    <div className="afp-sri-activity">{r.internalizationActivity || '—'}</div>
                    <div className="afp-sri-meta">
                      <span className={`afp-sri-status afp-sri-status--${(r.status || 'pending').toLowerCase()}`}>
                        {r.status || 'Pending'}
                      </span>
                      <span className="afp-sri-date">
                        {r.dateOfApplication
                          ? new Date(r.dateOfApplication).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' })
                          : r.createdAt
                          ? new Date(r.createdAt).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' })
                          : '—'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Header */}
      <div className="afp-header">
        <div className="afp-brand">
          <img src="/SMUnite_PublicForm_Logo.png" alt="SMUnite" className="afp-brand-logo" />
        </div>
        <div className="afp-header-title">
          <div className="afp-doc-code">EOMS-IZN-FO-005 · Rev. 01</div>
          <h1>
            {formType === 'faculty'
              ? 'Internationalization Activity Application Form for Faculty / Staff'
              : 'Internationalization Activity Application Form for Students'}
          </h1>
        </div>
      </div>

      <form className="afp-form" onSubmit={handleSubmit}>

        {/* Applicant Type Selector — only shown on the generic /apply form */}
        {!formType && (
        <div className="afp-section afp-type-selector">
          <div className="afp-section-title">Applicant Type</div>
          <div className="afp-grid">
            <div className="afp-group afp-full">
              <label>I am applying as: *</label>
              <div className="afp-type-options">
                <label className={`afp-type-option${form.applicantType === 'Student' ? ' selected' : ''}`}>
                  <input
                    type="radio"
                    name="applicantType"
                    value="Student"
                    checked={form.applicantType === 'Student'}
                    onChange={e => set('applicantType', e.target.value)}
                  />
                  <span>Student</span>
                </label>
                <label className={`afp-type-option${form.applicantType === 'Faculty/Staff' ? ' selected' : ''}`}>
                  <input
                    type="radio"
                    name="applicantType"
                    value="Faculty/Staff"
                    checked={form.applicantType === 'Faculty/Staff'}
                    onChange={e => set('applicantType', e.target.value)}
                  />
                  <span>Faculty / Staff</span>
                </label>
              </div>
            </div>
          </div>
        </div>
        )}

        {/* Section 1 — Activity Details */}
        <div className="afp-section">
          <div className="afp-section-title">Internationalization Activity Details</div>
          <div className="afp-grid">
            <div className="afp-group afp-full">
              <label>Internationalization Activity *</label>
              <select value={selectedActivity} onChange={e => handleActivitySelect(e.target.value)}>
                <option value="">— Select an Activity or Event —</option>
                {events.length > 0 && (
                  <optgroup label="Events">
                    {events.map(ev => (
                      <option key={ev._id} value={`event::${ev._id}`}>{truncate(ev.eventName)}</option>
                    ))}
                  </optgroup>
                )}

              </select>
              {!selectedActivity && (
                <div className="afp-group afp-full" style={{ marginTop: 8 }}>
                  <label>Or type activity name manually *</label>
                  <input placeholder="Activity name" value={form.internalizationActivity}
                    onChange={e => set('internalizationActivity', e.target.value)} />
                </div>
              )}
            </div>
            <div className="afp-group">
              <label>Date of Activity</label>
              <input type="date" value={form.dateOfActivity} onChange={e => set('dateOfActivity', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Place of Activity</label>
              <input value={form.placeOfActivity} onChange={e => set('placeOfActivity', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Sponsors / Organizers</label>
              <input value={form.sponsors} onChange={e => set('sponsors', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>International Partners</label>
              <input value={form.internationalPartners} onChange={e => set('internationalPartners', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Date of Application</label>
              <input type="date" value={form.dateOfApplication} onChange={e => set('dateOfApplication', e.target.value)} />
            </div>
            <div className="afp-group afp-full">
              <label>Reason for Applying / Motivation Statement</label>
              <textarea rows={4} value={form.reasonForApplying} onChange={e => set('reasonForApplying', e.target.value)}
                placeholder="State your reason and motivation for applying to this activity…" />
            </div>
          </div>
        </div>

        {/* Section 2 — Personal Details */}
        <div className="afp-section">
          <div className="afp-section-title">Personal Details</div>
          <div className="afp-grid">

            {/* Name row: Prefix | First | Middle | Last | Suffix */}
            <div className="afp-group afp-full">
              <label>Full Name *</label>
              <div className="afp-name-row">
                <select className="afp-name-prefix" value={form.prefix} onChange={e => set('prefix', e.target.value)}>
                  <option value="">Prefix</option>
                  {PREFIXES.map(p => <option key={p}>{p}</option>)}
                </select>
                <input
                  className="afp-name-first"
                  placeholder="First Name *"
                  required
                  value={form.firstName}
                  onChange={e => set('firstName', e.target.value)}
                />
                <input
                  className="afp-name-middle"
                  placeholder="Middle Name"
                  value={form.middleName}
                  onChange={e => set('middleName', e.target.value)}
                />
                <input
                  className="afp-name-last"
                  placeholder="Last Name *"
                  required
                  value={form.lastName}
                  onChange={e => set('lastName', e.target.value)}
                />
                <select className="afp-name-suffix" value={form.suffix} onChange={e => set('suffix', e.target.value)}>
                  <option value="">Suffix</option>
                  {SUFFIXES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              {/* Preview */}
              {(form.firstName || form.lastName) && (
                <div className="afp-name-preview">
                  {form.prefix && <span className="afp-name-preview-prefix">{form.prefix}</span>}
                  {buildFullName(form) || '—'}
                </div>
              )}
            </div>
            <div className="afp-group afp-full">
              <label>ID Number *</label>
              <input
                placeholder="Student ID / Employee ID / Passport No."
                required
                value={form.idNumber}
                onChange={e => set('idNumber', e.target.value)}
              />
              <span className="afp-field-hint">Student ID / Employee ID / Passport No.</span>
            </div>
            <div className="afp-group afp-full">
              <label>Home Address</label>
              <input value={form.homeAddress} onChange={e => set('homeAddress', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Date of Birth</label>
              <input type="date" value={form.dateOfBirth} onChange={e => set('dateOfBirth', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Place of Birth</label>
              <input value={form.placeOfBirth} onChange={e => set('placeOfBirth', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Contact Number(s)</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <DialCodeSelect
                  value={form.contactDialCode || '+63'}
                  onChange={v => set('contactDialCode', v)}
                />
                <input
                  type="tel"
                  style={{ flex: 1 }}
                  value={form.contactNumber}
                  onChange={e => set('contactNumber', e.target.value.replace(/[^0-9\-() ]/g, ''))}
                />
              </div>
            </div>
            <div className="afp-group">
              <label>Email Address</label>
              <input type="email" value={form.email} onChange={e => set('email', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Facebook Name</label>
              <input value={form.facebookName} onChange={e => set('facebookName', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Passport Number</label>
              <input value={form.passportNumber} onChange={e => set('passportNumber', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Passport Valid Until</label>
              <input type="date" value={form.passportValidUntil} onChange={e => set('passportValidUntil', e.target.value)} />
            </div>
          </div>
        </div>

        {/* Section 3 — Academic Background (Student only) */}
        {form.applicantType === 'Student' && (
        <div className="afp-section">
          <div className="afp-section-title">Academic Background</div>
          <div className="afp-grid">
            <div className="afp-group">
              <label>Course and Year</label>
              <input placeholder="e.g. BS Computer Science, 3rd Year" value={form.courseAndYear}
                onChange={e => set('courseAndYear', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Co-Curricular Affiliations</label>
              <input value={form.coCurricularAffiliations} onChange={e => set('coCurricularAffiliations', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Position / Role</label>
              <input placeholder="e.g. Member, Officer, Student Leader" value={form.positionRole}
                onChange={e => set('positionRole', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Activities Conducted</label>
              <input value={form.activitiesConducted} onChange={e => set('activitiesConducted', e.target.value)} />
            </div>
          </div>
        </div>
        )}

        {/* Section 3 — Professional Background (Faculty/Staff only) */}
        {form.applicantType === 'Faculty/Staff' && (
        <div className="afp-section">
          <div className="afp-section-title">Professional Background</div>
          <div className="afp-grid">
            <div className="afp-group">
              <label>Department / College</label>
              <input placeholder="e.g. College of Engineering" value={form.department}
                onChange={e => set('department', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Position / Designation</label>
              <input placeholder="e.g. Assistant Professor, Staff" value={form.positionDesignation}
                onChange={e => set('positionDesignation', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Years of Service</label>
              <input type="number" min="0" placeholder="e.g. 5" value={form.yearsOfService}
                onChange={e => set('yearsOfService', e.target.value)} />
            </div>
            <div className="afp-group afp-full">
              <label>Professional Affiliations</label>
              <textarea rows={2} value={form.professionalAffiliations}
                onChange={e => set('professionalAffiliations', e.target.value)}
                placeholder="List professional memberships and affiliations" />
            </div>
            <div className="afp-group afp-full">
              <label>Relevant Activities or Projects Conducted</label>
              <textarea rows={2} value={form.relevantProjects}
                onChange={e => set('relevantProjects', e.target.value)}
                placeholder="List relevant activities or projects" />
            </div>
          </div>
        </div>
        )}

        {/* Section 4 — Extra-Curricular (Student only) */}
        {form.applicantType === 'Student' && (
        <div className="afp-section">
          <div className="afp-section-title">Extra-Curricular Activities</div>
          <div className="afp-grid">
            <div className="afp-group afp-full">
              <label>Extra-Curricular Affiliations</label>
              <textarea rows={2} value={form.extraCurricularAffiliations}
                onChange={e => set('extraCurricularAffiliations', e.target.value)} />
            </div>
            <div className="afp-group afp-full">
              <label>Activities Conducted</label>
              <textarea rows={2} value={form.extraActivitiesConducted}
                onChange={e => set('extraActivitiesConducted', e.target.value)} />
            </div>
          </div>
        </div>
        )}

        {/* Section 5 — Internationalization Exposures */}
        <div className="afp-section">
          <div className="afp-section-title">Internationalization Exposures</div>
          <div className="afp-grid">
            <div className="afp-group afp-full">
              <label>International Mobility Experience</label>
              <textarea rows={3} value={form.internationalMobilityExperience}
                onChange={e => set('internationalMobilityExperience', e.target.value)}
                placeholder="List any international mobility experience. Attach photocopies of certificates received." />
            </div>
          </div>
          <p className="afp-note">* Attach a photocopy of certificates received from international mobility attended.</p>
        </div>

        {error && <div className="afp-error">{error}</div>}

        <div className="afp-submit-row">
          <button type="submit" className="afp-btn" disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit Application'}
          </button>
        </div>

        <div className="afp-footer">
          <span>Office of Internationalization &amp; Linkages · Saint Mary's University</span>
          <span>EOMS-IZN-FO-005, Rev. 01 · Effectivity: 2025/08/01</span>
        </div>
      </form>
    </div>
  );
}
