import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import './ApplicationFormPage.css';
import useDebounce from '../hooks/useDebounce';
import SearchIcon from '@mui/icons-material/Search';
import DialCodeSelect from '../components/DialCodeSelect';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';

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
  const { user: authUser } = useAuth(); // unused — kept in case auth check needed later
  const [events, setEvents] = useState([]);
  const [chedActivities, setChedActivities] = useState([]);
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    applicantType: formType === 'student' ? 'Student' : formType === 'faculty' ? 'Faculty/Staff' : '',
  }));
  const [selectedActivity, setSelectedActivity] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submissionQueued, setSubmissionQueued] = useState(false);
  const [errors, setErrors] = useState({});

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
    const errs = {};
    if (!form.firstName.trim() || !form.lastName.trim()) errs.name = 'Full name is required.';
    if (!form.idNumber.trim()) errs.idNumber = 'Student ID is required.';
    if (!form.internalizationActivity.trim()) errs.internalizationActivity = 'Please select or enter an Internationalization Activity.';
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      const firstKey = Object.keys(errs)[0];
      const el = document.getElementById(`afp-${firstKey}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const { data } = await api.post('/applicationforms', form);
      setSubmissionQueued(Boolean(data.offlineQueued));
      setSubmitted(true);
    } catch (err) {
      setErrors({ submit: err.message || 'Submission failed. Please try again.' });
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
          <h2>{submissionQueued ? 'Application saved on this device' : 'Application Submitted!'}</h2>
          <p>
            {submissionQueued
              ? 'This application has not reached the Internationalization Office yet. Keep this browser data; it will be submitted when the app is online again.'
              : 'Your application has been submitted successfully. You will be notified by the Internationalization Office regarding your application status.'}
          </p>
          <button className="afp-btn" onClick={() => { setSubmitted(false); setSubmissionQueued(false); setForm({ ...EMPTY_FORM, applicantType: formType === 'student' ? 'Student' : formType === 'faculty' ? 'Faculty/Staff' : '' }); setSelectedActivity(''); }}>
            Submit Another Application
          </button>
          <div style={{ marginTop: 16 }}>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="afp-root">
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
              <input
                id="afp-search-id"
                type="text"
                className="afp-search-input"
                placeholder="Student ID / Passport No."
                value={searchIdNumber}
                onChange={e => setSearchIdNumber(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="afp-search-privacy">
              Enter your Student ID to find your submitted applications.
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
              <select
                id="afp-internalizationActivity"
                className={errors.internalizationActivity && !selectedActivity ? 'afp-input-error' : ''}
                value={selectedActivity}
                onChange={e => { handleActivitySelect(e.target.value); if (e.target.value) setErrors(prev => { const n = {...prev}; delete n.internalizationActivity; return n; }); }}
              >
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
                  <input
                    className={errors.internalizationActivity ? 'afp-input-error' : ''}
                    placeholder="Activity name"
                    value={form.internalizationActivity}
                    onChange={e => { set('internalizationActivity', e.target.value); if (e.target.value.trim()) setErrors(prev => { const n = {...prev}; delete n.internalizationActivity; return n; }); }}
                  />
                </div>
              )}
              {errors.internalizationActivity && <span className="afp-field-error">{errors.internalizationActivity}</span>}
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
              <div className={`afp-name-row${errors.name ? ' afp-name-row-error' : ''}`} id="afp-name">
                <select className="afp-name-prefix" value={form.prefix} onChange={e => set('prefix', e.target.value)}>
                  <option value="">Prefix</option>
                  {PREFIXES.map(p => <option key={p}>{p}</option>)}
                </select>
                <input
                  className={`afp-name-first${errors.name ? ' afp-input-error' : ''}`}
                  placeholder="First Name *"
                  value={form.firstName}
                  onChange={e => { set('firstName', e.target.value); if (e.target.value.trim()) setErrors(prev => { const n = {...prev}; delete n.name; return n; }); }}
                />
                <input
                  className="afp-name-middle"
                  placeholder="Middle Name"
                  value={form.middleName}
                  onChange={e => set('middleName', e.target.value)}
                />
                <input
                  className={`afp-name-last${errors.name ? ' afp-input-error' : ''}`}
                  placeholder="Last Name *"
                  value={form.lastName}
                  onChange={e => { set('lastName', e.target.value); if (e.target.value.trim()) setErrors(prev => { const n = {...prev}; delete n.name; return n; }); }}
                />
                <select className="afp-name-suffix" value={form.suffix} onChange={e => set('suffix', e.target.value)}>
                  <option value="">Suffix</option>
                  {SUFFIXES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              {errors.name && <span className="afp-field-error">{errors.name}</span>}
              {/* Preview */}
              {(form.firstName || form.lastName) && (
                <div className="afp-name-preview">
                  {form.prefix && <span className="afp-name-preview-prefix">{form.prefix}</span>}
                  {buildFullName(form) || '—'}
                </div>
              )}
            </div>
            <div className="afp-group afp-full">
              <label>Student ID *</label>
              <input
                id="afp-idNumber"
                placeholder="Student ID / Employee ID / Passport No."
                className={errors.idNumber ? 'afp-input-error' : ''}
                value={form.idNumber}
                onChange={e => { set('idNumber', e.target.value); if (e.target.value.trim()) setErrors(prev => { const n = {...prev}; delete n.idNumber; return n; }); }}
              />
              {errors.idNumber && <span className="afp-field-error">{errors.idNumber}</span>}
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
              <label>Contact Number(s) *</label>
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
              <label>Email Address *</label>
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
                placeholder="List any international mobility experience in the past 2 years." />
            </div>
          </div>
        </div>

        {errors.submit && <div className="afp-error">{errors.submit}</div>}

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
