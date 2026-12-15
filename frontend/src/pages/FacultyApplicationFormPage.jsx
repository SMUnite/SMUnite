import React, { useEffect, useState } from 'react';
import './ApplicationFormPage.css';
import useDebounce from '../hooks/useDebounce';
import SearchIcon from '@mui/icons-material/Search';
import DialCodeSelect from '../components/DialCodeSelect';
import api from '../api/axios';

// get base API URL
const getBaseURL = () => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL + '/api';
  return '/api';
};

const BASE_URL = getBaseURL();

const PREFIXES = ['Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Prof.', 'Engr.', 'Atty.'];
const SUFFIXES = ['Jr.', 'Sr.', 'II', 'III', 'IV'];
const buildFullName = (f) => [f.prefix, f.firstName, f.middleName, f.lastName, f.suffix].filter(Boolean).join(' ');

const EMPTY_FACULTY_FORM = {
  // Activity
  internalizationActivity: '',
  eventRef: '',
  dateOfActivityStart: '',
  dateOfActivityEnd: '',
  placeOfActivity: '',
  sponsors: '',
  internationalPartners: '',
  dateOfApplication: new Date().toISOString().slice(0, 10),
  reasonForApplying: '',
  // Personal
  prefix: '',
  firstName: '',
  middleName: '',
  lastName: '',
  suffix: '',
  completeName: '',
  currentAddress: '',
  homeAddress: '',
  dateOfBirth: '',
  placeOfBirth: '',
  contactNumber: '',
  contactDialCode: '+63',
  email: '',
  facebookName: '',
  passportNumber: '',
  passportValidUntil: '',
  // Professional Background
  currentDesignation: '',
  officeUnit: '',
  yearsInService: '',
  employmentStatus: '',
  educationalAttainment: '',
  professionalAffiliation: '',
  // Exposures
  internationalMobilityExperience: '',
  // Meta
  applicantType: 'Faculty/Staff',
  formType: 'faculty',
  mobilityType: 'IZN Involvement of Faculty',
  idNumber: '',
};

const EMPLOYMENT_STATUSES = ['Regular', 'Contractual', 'Part-time', 'Visiting', 'Other'];
const EDUCATIONAL_ATTAINMENTS = ["Bachelor's", "Master's", 'Doctorate', 'Other'];

const truncate = (str, max = 50) =>
  str.length > max ? str.slice(0, max) + '…' : str;

export default function FacultyApplicationFormPage() {
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState({ ...EMPTY_FACULTY_FORM });
  const [selectedActivity, setSelectedActivity] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submissionQueued, setSubmissionQueued] = useState(false);
  const [errors, setErrors] = useState({});

  // Floating name-search widget
  const [searchIdNumber, setSearchIdNumber] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [widgetOpen, setWidgetOpen] = useState(false);
  const debouncedIdNumber = useDebounce(searchIdNumber, 400);

  useEffect(() => {
    fetch(`${BASE_URL}/applicationforms/public-events`)
      .then(r => r.json())
      .then(data => setEvents(data.events || []))
      .catch(() => {});
  }, []);

  // Search by Faculty/Staff ID
  useEffect(() => {
    if (debouncedIdNumber.trim().length < 2) { setSearchResults([]); return; }
    setSearchLoading(true);
    const params = new URLSearchParams({ idNumber: debouncedIdNumber.trim(), applicantType: 'Faculty/Staff' });
    fetch(`${BASE_URL}/applicationforms/search?${params.toString()}`)
      .then(r => r.json())
      .then(data => setSearchResults(Array.isArray(data) ? data : []))
      .catch(() => setSearchResults([]))
      .finally(() => setSearchLoading(false));
  }, [debouncedIdNumber]);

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
          dateOfActivityStart: ev.startDate ? ev.startDate.slice(0, 10) : '',
          dateOfActivityEnd: ev.endDate ? ev.endDate.slice(0, 10) : '',
          placeOfActivity: ev.venue || '',
          internationalPartners: (ev.collaborators || []).map(c => c.partnerName).filter(Boolean).join(', '),
        }));
      }
    }
  };

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));

  // Pre-fill from a previous application found in the search widget
  const handlePrefill = (record) => {
    setForm(f => ({
      ...f,
      firstName:  record.firstName  || f.firstName,
      middleName: record.middleName || f.middleName,
      lastName:   record.lastName   || f.lastName,
      completeName: record.completeName || record.name ||
        [record.firstName, record.middleName, record.lastName].filter(Boolean).join(' '),
      email: record.email || f.email,
      contactNumber: record.contactNumber || f.contactNumber,
      contactDialCode: record.contactDialCode || f.contactDialCode,
      currentDesignation: record.currentDesignation || record.positionDesignation || f.currentDesignation,
      officeUnit: record.officeUnit || record.department || f.officeUnit,
      idNumber: record.idNumber || f.idNumber,
    }));
    setWidgetOpen(false);
  };

  const validate = () => {
    const errs = {};
    if (!form.internalizationActivity.trim()) errs.internalizationActivity = 'Internationalization Activity is required.';
    if (!form.firstName.trim() || !form.lastName.trim()) errs.name = 'Full name is required.';
    if (!form.idNumber.trim()) errs.idNumber = 'Faculty / Staff ID is required.';
    if (!form.contactNumber.trim()) errs.contactNumber = 'Contact Number is required.';
    if (!form.email.trim()) errs.email = 'Email Address is required.';
    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      // scroll to first error
      const firstKey = Object.keys(errs)[0];
      const el = document.getElementById(`faf-${firstKey}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      // Compose dateOfActivity as range string for storage
      const dateOfActivity = form.dateOfActivityStart
        ? (form.dateOfActivityEnd && form.dateOfActivityEnd !== form.dateOfActivityStart
            ? `${form.dateOfActivityStart} to ${form.dateOfActivityEnd}`
            : form.dateOfActivityStart)
        : '';

      // Build completeName from split fields
      const completeName = buildFullName(form);

      const payload = {
        ...form,
        dateOfActivity,
        completeName,
        name: completeName,
        firstName: form.firstName,
        middleName: form.middleName,
        lastName: form.lastName,
        // map new fields to existing schema fields where possible
        positionDesignation: form.currentDesignation,
        department: form.officeUnit,
        yearsOfService: form.yearsInService,
        professionalAffiliations: form.professionalAffiliation,
      };

      const { data } = await api.post('/applicationforms', payload);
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
          <div className="afp-header-title">
            <div className="afp-doc-code">EOMS-IZN-FO-004 · Rev. 01</div>
            <h1>Internationalization Activity Application Form for Faculty / Staff</h1>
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
          <button className="afp-btn" onClick={() => { setSubmitted(false); setSubmissionQueued(false); setForm({ ...EMPTY_FACULTY_FORM }); setSelectedActivity(''); }}>
            Submit Another Application
          </button>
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
          aria-label={widgetOpen ? 'Close search' : 'Find my previous applications'}
        >
          <SearchIcon fontSize="small" sx={{ mr: 1, verticalAlign: 'middle' }} />
          <span className="afp-search-label">{widgetOpen ? 'Close' : 'Find My Applications'}</span>
        </button>

        {widgetOpen && (
          <div className="afp-search-body">
            <div className="afp-search-field-group">
              <input
                id="faf-search-id"
                type="text"
                className="afp-search-input"
                placeholder="Faculty / Staff ID (e.g. 2021-00123)"
                value={searchIdNumber}
                onChange={e => setSearchIdNumber(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="afp-search-privacy">
              Enter your Faculty/Staff ID to check your application status or auto-fill your details.
            </div>
            {searchLoading && <div className="afp-search-loading">Searching…</div>}
            {searchIdNumber.trim().length >= 2 && !searchLoading && searchResults.length === 0 && (
              <div className="afp-search-empty">No applications found.</div>
            )}
            {searchResults.length > 0 && (
              <ul className="afp-search-results">
                {searchResults.map(r => (
                  <li
                    key={r._id}
                    className="afp-search-result-item"
                    style={{ cursor: 'pointer' }}
                    onClick={() => handlePrefill(r)}
                    title="Click to pre-fill your details"
                  >
                    <div className="afp-sri-name">
                      {r.completeName || r.name || `${r.firstName || ''} ${r.lastName || ''}`.trim()}
                    </div>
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
                    <div style={{ fontSize: 11, color: '#16a34a', marginTop: 2 }}>Click to pre-fill your details</div>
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
          <div className="afp-doc-code">EOMS-IZN-FO-004 · Rev. 01</div>
          <h1>Internationalization Activity Application Form for Faculty / Staff</h1>
        </div>
      </div>

      <form className="afp-form" onSubmit={handleSubmit}>

        {/* Section 1 — Internationalization Activity Details */}
        <div className="afp-section">
          <div className="afp-section-title">Section 1 — Internationalization Activity Details</div>
          <div className="afp-grid">

            {/* Activity dropdown or manual entry */}
            <div className="afp-group afp-full">
              <label>Internationalization Activity *</label>
              <select
                id="faf-internalizationActivity"
                value={selectedActivity}
                onChange={e => handleActivitySelect(e.target.value)}
                className={errors.internalizationActivity && !selectedActivity ? 'afp-input-error' : ''}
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
                    id="faf-internalizationActivity-manual"
                    placeholder="Activity name"
                    value={form.internalizationActivity}
                    onChange={e => { set('internalizationActivity', e.target.value); if (e.target.value) setErrors(errs => { const n = { ...errs }; delete n.internalizationActivity; return n; }); }}
                    className={errors.internalizationActivity ? 'afp-input-error' : ''}
                  />
                  {errors.internalizationActivity && <span className="afp-field-error">{errors.internalizationActivity}</span>}
                </div>
              )}
            </div>

            {/* Date of Activity — start + end */}
            <div className="afp-group">
              <label>Date of Activity — Start</label>
              <input type="date" value={form.dateOfActivityStart} onChange={e => set('dateOfActivityStart', e.target.value)} />
            </div>
            <div className="afp-group">
              <label>Date of Activity — End</label>
              <input type="date" value={form.dateOfActivityEnd} onChange={e => set('dateOfActivityEnd', e.target.value)} />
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
              <textarea
                rows={4}
                value={form.reasonForApplying}
                onChange={e => set('reasonForApplying', e.target.value)}
                placeholder="State your reason and motivation for applying to this activity…"
              />
            </div>
          </div>
        </div>

        {/* Section 2 — Personal Details */}
        <div className="afp-section">
          <div className="afp-section-title">Section 2 — Personal Details</div>
          <div className="afp-grid">

            <div className="afp-group afp-full">
              <label>Full Name *</label>
              <div className={`afp-name-row${errors.name ? ' afp-name-row-error' : ''}`} id="faf-name">
                <select className="afp-name-prefix" value={form.prefix} onChange={e => set('prefix', e.target.value)}>
                  <option value="">Prefix</option>
                  {PREFIXES.map(p => <option key={p}>{p}</option>)}
                </select>
                <input
                  className={`afp-name-first${errors.name ? ' afp-input-error' : ''}`}
                  placeholder="First Name *"
                  value={form.firstName}
                  onChange={e => { set('firstName', e.target.value); if (e.target.value.trim()) setErrors(errs => { const n = { ...errs }; delete n.name; return n; }); }}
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
                  onChange={e => { set('lastName', e.target.value); if (e.target.value.trim()) setErrors(errs => { const n = { ...errs }; delete n.name; return n; }); }}
                />
                <select className="afp-name-suffix" value={form.suffix} onChange={e => set('suffix', e.target.value)}>
                  <option value="">Suffix</option>
                  {SUFFIXES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              {errors.name && <span className="afp-field-error">{errors.name}</span>}
              {(form.firstName || form.lastName) && (
                <div className="afp-name-preview">
                  {form.prefix && <span className="afp-name-preview-prefix">{form.prefix}</span>}
                  {buildFullName(form) || '—'}
                </div>
              )}
            </div>

            <div className="afp-group afp-full">
              <label>Faculty / Staff ID *</label>
              <input
                id="faf-idNumber"
                placeholder="e.g. 2021-00123"
                className={errors.idNumber ? 'afp-input-error' : ''}
                value={form.idNumber}
                onChange={e => { set('idNumber', e.target.value); if (e.target.value.trim()) setErrors(errs => { const n = { ...errs }; delete n.idNumber; return n; }); }}
              />
              {errors.idNumber && <span className="afp-field-error">{errors.idNumber}</span>}
            </div>

            <div className="afp-group">
              <label>Current Address</label>
              <input value={form.currentAddress} onChange={e => set('currentAddress', e.target.value)} />
            </div>
            <div className="afp-group">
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
              <label>Contact Number/s *</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <DialCodeSelect
                  value={form.contactDialCode}
                  onChange={v => set('contactDialCode', v)}
                />
                <input
                  id="faf-contactNumber"
                  type="tel"
                  style={{ flex: 1 }}
                  value={form.contactNumber}
                  onChange={e => {
                    set('contactNumber', e.target.value.replace(/[^0-9\-() ]/g, ''));
                    if (e.target.value.trim()) setErrors(errs => { const n = { ...errs }; delete n.contactNumber; return n; });
                  }}
                  className={errors.contactNumber ? 'afp-input-error' : ''}
                />
              </div>
              {errors.contactNumber && <span className="afp-field-error">{errors.contactNumber}</span>}
            </div>

            <div className="afp-group">
              <label>Email Address *</label>
              <input
                id="faf-email"
                type="email"
                value={form.email}
                onChange={e => { set('email', e.target.value); if (e.target.value.trim()) setErrors(errs => { const n = { ...errs }; delete n.email; return n; }); }}
                className={errors.email ? 'afp-input-error' : ''}
              />
              {errors.email && <span className="afp-field-error">{errors.email}</span>}
            </div>

            <div className="afp-group">
              <label>Facebook Name</label>
              <input value={form.facebookName} onChange={e => set('facebookName', e.target.value)} />
            </div>

            {/* Passport row — number and valid until side by side */}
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

        {/* Section 3 — Professional Background */}
        <div className="afp-section">
          <div className="afp-section-title">Section 3 — Professional Background</div>
          <div className="afp-grid">
            <div className="afp-group">
              <label>Current Designation</label>
              <input
                id="faf-currentDesignation"
                placeholder="e.g. Assistant Professor"
                value={form.currentDesignation}
                onChange={e => set('currentDesignation', e.target.value)}
              />
            </div>
            <div className="afp-group">
              <label>Office / Unit</label>
              <input
                id="faf-officeUnit"
                placeholder="e.g. College of Engineering"
                value={form.officeUnit}
                onChange={e => set('officeUnit', e.target.value)}
              />
            </div>
            <div className="afp-group">
              <label>Years in Service</label>
              <input
                id="faf-yearsInService"
                type="number"
                min="0"
                placeholder="e.g. 5"
                value={form.yearsInService}
                onChange={e => set('yearsInService', e.target.value)}
              />
            </div>
            <div className="afp-group">
              <label>Employment Status</label>
              <select value={form.employmentStatus} onChange={e => set('employmentStatus', e.target.value)}>
                <option value="">— Select —</option>
                {EMPLOYMENT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="afp-group">
              <label>Highest Educational Attainment</label>
              <select value={form.educationalAttainment} onChange={e => set('educationalAttainment', e.target.value)}>
                <option value="">— Select —</option>
                {EDUCATIONAL_ATTAINMENTS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="afp-group">
              <label>Affiliation to Professional Organization</label>
              <input
                id="faf-professionalAffiliation"
                placeholder="e.g. Philippine Society of Mechanical Engineers"
                value={form.professionalAffiliation}
                onChange={e => set('professionalAffiliation', e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Section 4 — Internationalization Exposures */}
        <div className="afp-section">
          <div className="afp-section-title">Section 4 — Internationalization Exposures</div>
          <div className="afp-grid">
            <div className="afp-group afp-full">
              <label>International Mobility Experience <span className="afp-field-hint">For the past 2 years</span></label>
              <textarea
                rows={4}
                value={form.internationalMobilityExperience}
                onChange={e => set('internationalMobilityExperience', e.target.value)}
                placeholder="List any international mobility experience in the past 2 years. Attach photocopies of certificates received."
              />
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
          <span>EOMS-IZN-FO-004, Rev. 01 · Effectivity: 2025/08/01</span>
        </div>
      </form>
    </div>
  );
}
