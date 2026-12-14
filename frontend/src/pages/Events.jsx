import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { notifyMutated } from '../utils/notifyMutated';
import { useAuth } from '../context/AuthContext';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CloseIcon from '@mui/icons-material/Close';
import ConfirmDialog from '../components/ConfirmDialog';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SearchableSelect from '../components/SearchableSelect';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import ViewModuleOutlinedIcon from '@mui/icons-material/ViewModuleOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import TodayOutlinedIcon from '@mui/icons-material/TodayOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import UpcomingOutlinedIcon from '@mui/icons-material/UpcomingOutlined';
import PlayCircleOutlineOutlinedIcon from '@mui/icons-material/PlayCircleOutlineOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import useDebounce from '../hooks/useDebounce';
import useCountdown from '../hooks/useCountdown';
import './Events.css';
import { SkeletonCards } from '../components/Skeleton';

// Helpers
const fmt = (d) =>
  d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

const statusKey = (s = '') => s.toLowerCase();

const StatusBadge = ({ status }) => (
  <span className={`ev-badge ${statusKey(status)}`}>{status}</span>
);

// compact countdown for cards
const pad = (n) => String(n).padStart(2, '0');

function CardCountdown({ event }) {
  const isUpcoming = event.status === 'Upcoming';
  const isOngoing  = event.status === 'Ongoing';
  const target     = isUpcoming ? event.startDate : isOngoing ? event.endDate : null;
  const cd         = useCountdown(target);

  // Always render a row so card height is consistent
  if (!isUpcoming && !isOngoing) {
    return (
      <div className="ev-countdown ev-countdown-expired">
        <TimerOutlinedIcon sx={{ fontSize: 12 }} />
        <span>{event.status === 'Completed' ? 'Completed' : event.status === 'Cancelled' ? 'Cancelled' : '—'}</span>
      </div>
    );
  }

  if (!target) return (
    <div className="ev-countdown ev-countdown-expired">
      <TimerOutlinedIcon sx={{ fontSize: 12 }} />
      <span>No date set</span>
    </div>
  );

  if (cd?.expired) {
    return (
      <div className="ev-countdown ev-countdown-expired">
        <TimerOutlinedIcon sx={{ fontSize: 12 }} />
        {isUpcoming ? 'Starting now' : 'Ended'}
      </div>
    );
  }

  if (!cd) return (
    <div className="ev-countdown ev-countdown-expired">
      <TimerOutlinedIcon sx={{ fontSize: 12 }} />
      <span>—</span>
    </div>
  );

  return (
    <div className={`ev-countdown ${isOngoing ? 'ev-countdown-ongoing' : 'ev-countdown-upcoming'}`}>
      <TimerOutlinedIcon sx={{ fontSize: 12 }} />
      <span>{isUpcoming ? 'Starts in' : 'Ends in'}</span>
      {cd.days > 0 && <strong>{cd.days}d</strong>}
      <strong>{pad(cd.hours)}h</strong>
      <strong>{pad(cd.minutes)}m</strong>
      <strong>{pad(cd.seconds)}s</strong>
    </div>
  );
}

// full countdown for detail modal
function ModalCountdown({ event }) {
  const isUpcoming = event.status === 'Upcoming';
  const isOngoing  = event.status === 'Ongoing';
  const target     = isUpcoming ? event.startDate : isOngoing ? event.endDate : null;
  const cd         = useCountdown(target);

  if (!isUpcoming && !isOngoing) return null;
  if (!target) return null;

  const label = isUpcoming ? 'Event starts in' : 'Event ends in';
  const color = isOngoing  ? '#16a34a'          : '#292974';
  const bg    = isOngoing  ? '#dcfce7'           : '#eeeef8';
  const border= isOngoing  ? '#bbf7d0'           : '#c5c5e8';

  if (cd?.expired) {
    return (
      <div className="ev-modal-countdown" style={{ background: bg, borderColor: border }}>
        <TimerOutlinedIcon sx={{ fontSize: 18, color }} />
        <span style={{ color, fontWeight: 700 }}>
          {isUpcoming ? 'Starting now!' : 'Event has ended'}
        </span>
      </div>
    );
  }

  if (!cd) return null;

  return (
    <div className="ev-modal-countdown" style={{ background: bg, borderColor: border }}>
      <TimerOutlinedIcon sx={{ fontSize: 18, color }} />
      <span style={{ color: '#6b7280', fontSize: 13 }}>{label}</span>
      <div className="ev-modal-countdown-units">
        {cd.days > 0 && (
          <div className="ev-cd-unit" style={{ borderColor: border }}>
            <span className="ev-cd-num" style={{ color }}>{cd.days}</span>
            <span className="ev-cd-lbl">days</span>
          </div>
        )}
        <div className="ev-cd-unit" style={{ borderColor: border }}>
          <span className="ev-cd-num" style={{ color }}>{pad(cd.hours)}</span>
          <span className="ev-cd-lbl">hrs</span>
        </div>
        <div className="ev-cd-unit" style={{ borderColor: border }}>
          <span className="ev-cd-num" style={{ color }}>{pad(cd.minutes)}</span>
          <span className="ev-cd-lbl">min</span>
        </div>
        <div className="ev-cd-unit" style={{ borderColor: border }}>
          <span className="ev-cd-num" style={{ color }}>{pad(cd.seconds)}</span>
          <span className="ev-cd-lbl">sec</span>
        </div>
      </div>
    </div>
  );
}

const EMPTY_COLLABORATOR = { partner: '', partnerName: '', role: '' };
const EMPTY_PARTICIPANT  = { applicant: '', participantName: '', role: '' };

const EMPTY_FORM = {
  eventName: '', description: '', venue: '',
  startDate: '', endDate: '',
  status: 'Upcoming',
  collaborators: [],
  participants: [],
  notes: '',
};

// calendar helpers
const MONTH_NAMES = ['January','February','March','April','May','June',
                     'July','August','September','October','November','December'];
const DAY_NAMES   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

const STATUS_DOT = {
  upcoming:  '#292974',
  ongoing:   '#16a34a',
  completed: '#9ca3af',
  cancelled: '#dc2626',
};

const STATUS_ABBR = {
  upcoming:  'UP',
  ongoing:   'ON',
  completed: 'DONE',
  cancelled: 'OFF',
};

// Returns true if `date` falls within [start, end] inclusive (day precision)
const dayInRange = (date, start, end) => {
  const d = date.getTime();
  const s = new Date(start).setHours(0,0,0,0);
  const e = new Date(end || start).setHours(23,59,59,999);
  return d >= s && d <= e;
};

function CalendarView({ events, onEventClick }) {
  const today   = new Date();
  const [calYear,  setCalYear]  = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());  // 0-indexed
  const [selectedDay, setSelectedDay] = useState(null); // Date object
  const popoverRef = useRef(null);

  // Close popover on outside click
  useEffect(() => {
    const h = (e) => { if (popoverRef.current && !popoverRef.current.contains(e.target)) setSelectedDay(null); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const prevMonth = () => {
    if (calMonth === 0) { setCalYear(y => y - 1); setCalMonth(11); }
    else setCalMonth(m => m - 1);
    setSelectedDay(null);
  };
  const nextMonth = () => {
    if (calMonth === 11) { setCalYear(y => y + 1); setCalMonth(0); }
    else setCalMonth(m => m + 1);
    setSelectedDay(null);
  };
  const goToday = () => { setCalYear(today.getFullYear()); setCalMonth(today.getMonth()); setSelectedDay(null); };

  // Build grid: 6 rows — 7 cols
  const firstDay = new Date(calYear, calMonth, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const daysInPrev  = new Date(calYear, calMonth, 0).getDate();

  const cells = [];
  // Prev month padding
  for (let i = firstDay - 1; i >= 0; i--) {
    cells.push({ date: new Date(calYear, calMonth - 1, daysInPrev - i), outside: true });
  }
  // Current month
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(calYear, calMonth, d), outside: false });
  }
  // Next month padding
  const remaining = 42 - cells.length;
  for (let d = 1; d <= remaining; d++) {
    cells.push({ date: new Date(calYear, calMonth + 1, d), outside: true });
  }

  // Events for a given day
  const eventsOnDay = (date) =>
    events.filter(ev => dayInRange(date, ev.startDate, ev.endDate || ev.startDate));

  const isToday = (date) =>
    date.getDate()     === today.getDate() &&
    date.getMonth()    === today.getMonth() &&
    date.getFullYear() === today.getFullYear();

  const isSelected = (date) =>
    selectedDay &&
    date.getDate()     === selectedDay.getDate() &&
    date.getMonth()    === selectedDay.getMonth() &&
    date.getFullYear() === selectedDay.getFullYear();

  const selectedEvents = selectedDay ? eventsOnDay(selectedDay) : [];

  return (
    <div className="ev-calendar">
      {/* Calendar header */}
      <div className="ev-cal-header">
        <div className="ev-cal-nav">
          <button className="ev-cal-nav-btn" onClick={prevMonth} title="Previous month">
            <ChevronLeftIcon sx={{ fontSize: 20 }} />
          </button>
          <span className="ev-cal-month-label">
            {MONTH_NAMES[calMonth]} {calYear}
          </span>
          <button className="ev-cal-nav-btn" onClick={nextMonth} title="Next month">
            <ChevronRightIcon sx={{ fontSize: 20 }} />
          </button>
        </div>
        <button className="ev-cal-today-btn" onClick={goToday}>
          <TodayOutlinedIcon sx={{ fontSize: 14 }} /> Today
        </button>
      </div>

      {/* Day-of-week header */}
      <div className="ev-cal-grid ev-cal-dow-row">
        {DAY_NAMES.map(d => <div key={d} className="ev-cal-dow">{d}</div>)}
      </div>

      {/* Date cells */}
      <div className="ev-cal-grid ev-cal-cells">
        {cells.map(({ date, outside }, idx) => {
          const dayEvents = eventsOnDay(date);
          const dots = [...new Map(dayEvents.map(e => [statusKey(e.status), e])).values()];
          return (
            <div
              key={idx}
              className={[
                'ev-cal-cell',
                outside    ? 'ev-cal-cell-outside'   : '',
                isToday(date)    ? 'ev-cal-cell-today'    : '',
                isSelected(date) ? 'ev-cal-cell-selected' : '',
                dayEvents.length ? 'ev-cal-cell-has-events' : '',
              ].join(' ')}
              onClick={() => !outside && setSelectedDay(date)}
            >
              <span className="ev-cal-cell-num">{date.getDate()}</span>
              {/* Up to 3 event bars */}
              <div className="ev-cal-cell-events">
                {dayEvents.slice(0, 3).map((ev, i) => (
                  <div
                    key={i}
                    className="ev-cal-event-bar"
                    style={{ background: STATUS_DOT[statusKey(ev.status)] || '#9ca3af' }}
                    title={ev.eventName}
                    onClick={e => { e.stopPropagation(); onEventClick(ev); }}
                  >
                    <span className="ev-cal-bar-label">{STATUS_ABBR[statusKey(ev.status)] || ''}</span>
                    {ev.eventName}
                  </div>
                ))}
                {dayEvents.length > 3 && (
                  <div className="ev-cal-event-more">+{dayEvents.length - 3} more</div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Day modal — centered overlay */}
      {selectedDay && (
        <div className="modal-overlay" onClick={() => setSelectedDay(null)}>
          <div className="ev-cal-modal" onClick={e => e.stopPropagation()} ref={popoverRef}>
            <div className="ev-cal-popover-header">
              <span>
                {selectedDay.toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
              </span>
              <button className="ev-cal-popover-close" onClick={() => setSelectedDay(null)}>
                <CloseIcon sx={{ fontSize: 16 }} />
              </button>
            </div>
            {selectedEvents.length === 0 ? (
              <p className="ev-cal-popover-empty">No events on this day.</p>
            ) : (
              <div className="ev-cal-popover-list">
                {selectedEvents.map(ev => (
                  <div
                    key={ev._id}
                    className="ev-cal-popover-item"
                    style={{ borderLeftColor: STATUS_DOT[statusKey(ev.status)] || '#9ca3af' }}
                    onClick={() => { setSelectedDay(null); onEventClick(ev); }}
                  >
                    <div className="ev-cal-popover-item-name">{ev.eventName}</div>
                    <div className="ev-cal-popover-item-meta">
                      {ev.venue && <span><PlaceOutlinedIcon sx={{ fontSize: 12, verticalAlign: 'middle' }} /> {ev.venue}</span>}
                      <span className={`ev-badge ${statusKey(ev.status)}`} style={{ fontSize: 11 }}>{ev.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="ev-cal-legend">
        {Object.entries(STATUS_DOT).map(([status, color]) => (
          <div key={status} className="ev-cal-legend-item">
            <span className="ev-cal-legend-dot" style={{ background: color }} />
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </div>
        ))}
      </div>
    </div>
  );
}

// Component
export default function Events() {
  const [events,    setEvents]    = useState([]);
  const [stats,     setStats]     = useState({ total: 0, upcoming: 0, ongoing: 0, completed: 0, cancelled: 0 });
  const [partners,  setPartners]  = useState([]);
  const [applicants,setApplicants]= useState([]);
  const [loading,   setLoading]   = useState(true);
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isViewer = user?.role === 'viewer';
  const [search,    setSearch]    = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [filter,    setFilter]    = useState('Active');
  const [sort,      setSort]      = useState('name-asc');
  const [viewMode,  setViewMode]  = useState('card'); // 'card' | 'calendar'

  // Add / Edit modal
  const [showModal,  setShowModal]  = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [saving,     setSaving]     = useState(false);
  const [saveError, setSaveError] = useState('');
  const [formErrors, setFormErrors] = useState({});
  const [collabDupErrors,      setCollabDupErrors]      = useState({}); // { rowIndex: message }
  const [participantDupErrors, setParticipantDupErrors] = useState({}); // { rowIndex: message }

  // View details modal
  const [viewEvent, setViewEvent] = useState(null);
  const [confirmDlg, setConfirmDlg] = useState(null); // { message, onConfirm }

  // Event applications (from application forms)
  const [eventApplications, setEventApplications] = useState([]);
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

  const fetchEventApplications = async (eventId) => {
    setAppsLoading(true);
    try {
      const res = await api.get('/applicationforms', { params: { eventRef: eventId } });
      setEventApplications(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setAppsLoading(false);
    }
  };

  const openViewEvent = async (ev) => {
    setViewEvent(ev);
    await fetchEventApplications(ev._id);
  };

  const handleApplicationStatus = async (appId, status) => {
    try {
      await api.put(`/applicationforms/${appId}`, { status });
      setEventApplications(prev => prev.map(a => a._id === appId ? { ...a, status } : a));
      // Refresh event to get updated participants list
      const res = await api.get(`/events/${viewEvent._id}`);
      setViewEvent(res.data);
      fetchEvents();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteApplication = (appId, name) => {
    setConfirmDlg({
      message: `Delete the application from ${name}? This cannot be undone.`,
      onConfirm: async () => {
        setConfirmDlg(null);
        try {
          await api.delete(`/applicationforms/${appId}`);
          setEventApplications(prev => prev.filter(a => a._id !== appId));
        } catch (err) { console.error(err); }
      },
    });
  };

  // fetch events
  const fetchEvents = async () => {
    setLoading(true);
    try {
      const params = {};
      if (filter !== 'All') params.status = filter;
      if (debouncedSearch) params.search = debouncedSearch;
      params.sort = sort;
      const [evRes, statsRes] = await Promise.all([
        api.get('/events', { params }),
        api.get('/events/stats'),
      ]);
      setEvents(evRes.data);
      setStats(statsRes.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchEvents(); }, [filter, debouncedSearch, sort]);

  // auto-open from notification link
  useEffect(() => {
    if (loading || events.length === 0) return;
    const params = new URLSearchParams(location.search);
    const openId = params.get('open');
    if (!openId) return;
    const match = events.find(e => e._id === openId);
    if (match) {
      openViewEvent(match);
      navigate(window.location.pathname, { replace: true });
    }
  }, [loading, events, location.search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api.get('/partners').then(r => setPartners(r.data)).catch(() => {});
    api.get('/applicants').then(r => setApplicants(r.data)).catch(() => {});
  }, []);

  // open add modal
  const openAdd = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setCollabDupErrors({});
    setParticipantDupErrors({});
    setShowModal(true);
    setSaveError('');
    setFormErrors({});
  };

  // open edit modal
  const openEdit = (ev) => {
    setViewEvent(null);
    setEditTarget(ev);
    setForm({
      eventName:    ev.eventName    || '',
      description:  ev.description  || '',
      venue:        ev.venue        || '',
      startDate:    ev.startDate    ? ev.startDate.slice(0, 10) : '',
      endDate:      ev.endDate      ? ev.endDate.slice(0, 10)   : '',
      status:       ev.status       || 'Upcoming',
      collaborators: (ev.collaborators || []).map(c => ({
        partner:     c.partner || '',
        partnerName: c.partnerName || '',
        role:        c.role || '',
      })),
      participants: (ev.participants || []).map(p => ({
        applicant:       p.applicant || '',
        participantName: p.participantName || '',
        role:            p.role || '',
      })),
      notes: ev.notes || '',
    });
    setShowModal(true);
    setSaveError('');
    setFormErrors({});
    setCollabDupErrors({});
    setParticipantDupErrors({});
  };
  const handleSave = async () => {
    // Validate required fields and show red glow
    const errors = {};
    if (!form.eventName.trim()) errors.eventName = 'Event name is required.';
    if (!form.startDate)        errors.startDate = 'Start date is required.';
    if (Object.keys(errors).length) { setFormErrors(errors); return; }
    if (Object.keys(collabDupErrors).length || Object.keys(participantDupErrors).length) return;
    setFormErrors({});
    setSaving(true);
    try {
      // denormalize names before save
      const collaborators = form.collaborators
        .filter(c => c.partner || c.partnerName.trim())
        .map(c => {
          const found = partners.find(p => p._id === c.partner);
          return { ...c, partnerName: found?.institutionName || c.partnerName };
        });
      const participants = form.participants
        .filter(p => p.applicant || p.participantName.trim())
        .map(p => {
          const found = applicants.find(a => a._id === p.applicant);
          return { ...p, participantName: found?.studentName || p.participantName };
        });
      const payload = { ...form, collaborators, participants };

      if (editTarget) {
        await api.put(`/events/${editTarget._id}`, payload);
      } else {
        await api.post('/events', payload);
      }
      setShowModal(false);
      fetchEvents();
      notifyMutated();
    } catch (err) { setSaveError(err.response?.data?.message || 'Save failed. Please try again.'); }
    finally { setSaving(false); }
  };

  // delete event
  const handleDelete = async (id) => {
    setConfirmDlg({
      message: 'Are you sure you want to delete this event? This cannot be undone.',
      onConfirm: async () => {
        setConfirmDlg(null);
        await api.delete(`/events/${id}`);
        setViewEvent(null);
        fetchEvents();
        notifyMutated();
      },
    });
  };

  // collaborator helpers
  const addCollab = () =>
    setForm(f => ({ ...f, collaborators: [...f.collaborators, { ...EMPTY_COLLABORATOR }] }));

  // select collaborator partner
  const selectCollab = (i, partnerId, partnerName) => {
    const isDup = form.collaborators.some((c, idx) => idx !== i && c.partner === partnerId && partnerId !== '');
    if (isDup) {
      setCollabDupErrors(prev => ({ ...prev, [i]: 'This partner is already added.' }));
      return; // block duplicate
    }
    setCollabDupErrors(prev => { const n = { ...prev }; delete n[i]; return n; });
    setForm(f => ({
      ...f,
      collaborators: f.collaborators.map((c, idx) =>
        idx === i ? { ...c, partner: partnerId, partnerName } : c
      ),
    }));
  };

  const updateCollabRole = (i, val) =>
    setForm(f => ({
      ...f,
      collaborators: f.collaborators.map((c, idx) =>
        idx === i ? { ...c, role: val } : c
      ),
    }));

  const removeCollab = (i) => {
    setCollabDupErrors(prev => {
      const next = {};
      Object.entries(prev).forEach(([k, v]) => {
        const ki = Number(k);
        if (ki === i) return;
        next[ki > i ? ki - 1 : ki] = v;
      });
      return next;
    });
    setForm(f => ({ ...f, collaborators: f.collaborators.filter((_, idx) => idx !== i) }));
  };

  // participant helpers
  const addParticipant = () =>
    setForm(f => ({ ...f, participants: [...f.participants, { ...EMPTY_PARTICIPANT }] }));

  // select participant
  const selectParticipant = (i, applicantId, participantName) => {
    const isDup = form.participants.some((p, idx) => idx !== i && p.applicant === applicantId && applicantId !== '');
    if (isDup) {
      setParticipantDupErrors(prev => ({ ...prev, [i]: 'This participant is already added.' }));
      return; // block duplicate
    }
    setParticipantDupErrors(prev => { const n = { ...prev }; delete n[i]; return n; });
    setForm(f => ({
      ...f,
      participants: f.participants.map((p, idx) =>
        idx === i ? { ...p, applicant: applicantId, participantName } : p
      ),
    }));
  };

  const updateParticipantRole = (i, val) =>
    setForm(f => ({
      ...f,
      participants: f.participants.map((p, idx) =>
        idx === i ? { ...p, role: val } : p
      ),
    }));

  const removeParticipant = (i) => {
    setParticipantDupErrors(prev => {
      const next = {};
      Object.entries(prev).forEach(([k, v]) => {
        const ki = Number(k);
        if (ki === i) return;
        next[ki > i ? ki - 1 : ki] = v;
      });
      return next;
    });
    setForm(f => ({ ...f, participants: f.participants.filter((_, idx) => idx !== i) }));
  };

  // filtered event list
  const displayed = events.filter(ev =>
    !search || ev.eventName.toLowerCase().includes(search.toLowerCase())
  );

  // ------------------------------------------------------------------------
  return (
    <div className="ev-page">
      <ConfirmDialog
        open={!!confirmDlg}
        title="Delete Event"
        message={confirmDlg?.message}
        onConfirm={confirmDlg?.onConfirm}
        onCancel={() => setConfirmDlg(null)}
      />

      {/* Stat Cards — hidden in calendar view to give maximum space */}
      {viewMode !== 'calendar' && (
        <div className="ev-stat-grid">
          {[
            { label: 'Total',     value: stats.total,     icon: <EventOutlinedIcon sx={{ fontSize: 20 }} /> },
            { label: 'Upcoming',  value: stats.upcoming,  icon: <UpcomingOutlinedIcon sx={{ fontSize: 20 }} /> },
            { label: 'Ongoing',   value: stats.ongoing,   icon: <PlayCircleOutlineOutlinedIcon sx={{ fontSize: 20 }} /> },
            { label: 'Completed', value: stats.completed, icon: <EventAvailableOutlinedIcon sx={{ fontSize: 20 }} /> },
            { label: 'Cancelled', value: stats.cancelled, icon: <CancelOutlinedIcon sx={{ fontSize: 20 }} /> },
          ].map(s => (
            <div className="stat-card" key={s.label}>
              <div className="stat-icon">{s.icon}</div>
              <div className="stat-label">{s.label}</div>
              <div className="stat-value">{s.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Header */}
      {/* Toolbar */}
      <div className="ev-toolbar">
        <div className="ev-search">
          <SearchOutlinedIcon sx={{ fontSize: 15, color: '#9ca3af' }} />
          <input
            placeholder="Search events—"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="All">Status: All</option>
          <option value="Active">Active (Upcoming + Ongoing)</option>
          <option>Upcoming</option>
          <option>Ongoing</option>
          <option>Completed</option>
          <option>Cancelled</option>
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="name-asc">Sort: Name A?Z</option>
          <option value="name-desc">Sort: Name Z?A</option>
          <option value="date-asc">Start Date (Soonest)</option>
          <option value="date-desc">Start Date (Latest)</option>
          <option value="added-desc">Date Added (Newest)</option>
          <option value="added-asc">Date Added (Oldest)</option>
        </select>
        <span className="ev-count">{displayed.length} event{displayed.length !== 1 ? 's' : ''}</span>
        <div className="ev-view-toggle" style={{ marginLeft: 'auto' }}>
          <button className={`ev-view-btn${viewMode === 'card' ? ' active' : ''}`} onClick={() => setViewMode('card')} title="Card view">
            <ViewModuleOutlinedIcon sx={{ fontSize: 16 }} /> Cards
          </button>
          <button className={`ev-view-btn${viewMode === 'calendar' ? ' active' : ''}`} onClick={() => setViewMode('calendar')} title="Calendar view">
            <CalendarMonthOutlinedIcon sx={{ fontSize: 16 }} /> Calendar
          </button>
        </div>
        <button className="btn btn-outline btn-sm" onClick={() => window.open('/apply/student', '_blank')}>
          <OpenInNewOutlinedIcon sx={{ fontSize: 15 }} /> Student Form
        </button>
        <button className="btn btn-outline btn-sm" onClick={() => window.open('/apply/faculty', '_blank')}>
          <OpenInNewOutlinedIcon sx={{ fontSize: 15 }} /> Faculty/Staff Form
        </button>
        {!isViewer && (
          <button className="btn btn-primary btn-sm" onClick={openAdd}>
            <AddOutlinedIcon sx={{ fontSize: 15 }} /> Add Event
          </button>
        )}
      </div>

      {/* Card Grid / Calendar */}
      {loading ? (
        <SkeletonCards count={6} />
      ) : viewMode === 'calendar' ? (
        <div className="ev-calendar-wrapper">
          <CalendarView events={displayed} onEventClick={openViewEvent} />
        </div>
      ) : displayed.length === 0 ? (
        <div className="ev-empty">No events found. Click "Add Event" to create one.</div>
      ) : (
        <div className="ev-grid">
          {displayed.map(ev => (
            <div className="ev-card" key={ev._id} onClick={() => openViewEvent(ev)}>
              <div className={`ev-card-strip ${statusKey(ev.status)}`} />
              <div className="ev-card-body">

                {/* Name + badge */}
                <div className="ev-card-top">
                  <div className="ev-card-name">{ev.eventName}</div>
                  <StatusBadge status={ev.status} />
                </div>

                {/* Summary rows */}
                <div className="ev-card-meta">
                  <div className="ev-card-meta-row">
                    <TodayOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="ev-card-meta-label">Date</span>
                    <span className="ev-card-meta-val">
                      {fmt(ev.startDate)}{ev.endDate && ev.endDate !== ev.startDate ? ` — ${fmt(ev.endDate)}` : ''}
                    </span>
                  </div>
                  <div className="ev-card-meta-row">
                    <PlaceOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="ev-card-meta-label">Venue</span>
                    <span className="ev-card-meta-val ev-card-meta-truncate">{ev.venue || '—'}</span>
                  </div>
                  <div className="ev-card-meta-row">
                    <HandshakeOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="ev-card-meta-label">Collabs</span>
                    <span className="ev-card-meta-val">{(ev.collaborators || []).length || '—'}</span>
                  </div>
                  <div className="ev-card-meta-row">
                    <PeopleOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af', flexShrink: 0 }} />
                    <span className="ev-card-meta-label">Participants</span>
                    <span className="ev-card-meta-val">{(ev.participants || []).length || '—'}</span>
                  </div>
                </div>

                {/* Countdown */}
                <CardCountdown event={ev} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* View Details Modal */}
      {viewEvent && (
        <div className="ev-modal-overlay" onClick={() => setViewEvent(null)}>
          <div className="ev-modal ev-modal-view" onClick={e => e.stopPropagation()}>
            <div className="ev-modal-header">
              <div>
                <h3>{viewEvent.eventName}</h3>
                <p>
                  {fmt(viewEvent.startDate)}
                  {viewEvent.endDate ? ` — ${fmt(viewEvent.endDate)}` : ''}
                  {viewEvent.venue ? ` — ${viewEvent.venue}` : ''}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {!isViewer && (
                  <button className="action-btn" title="Edit" onClick={() => openEdit(viewEvent)}>
                    <EditOutlinedIcon sx={{ fontSize: 15 }} />
                  </button>
                )}
                {!isViewer && (
                  <button className="action-btn danger" title="Delete" onClick={() => handleDelete(viewEvent._id)}>
                    <DeleteForeverOutlinedIcon sx={{ fontSize: 15 }} />
                  </button>
                )}
              </div>
            </div>

            <div className="ev-modal-body">

              {/* Countdown */}
              <ModalCountdown event={viewEvent} />

              {/* Basic Info */}
              <div className="ev-detail-section">
                <div className="ev-detail-section-title">Event Details</div>
                <div className="ev-detail-grid">
                  <div className="ev-detail-row"><span>Status</span><StatusBadge status={viewEvent.status} /></div>
                  <div className="ev-detail-row"><span>Start Date</span>{fmt(viewEvent.startDate)}</div>
                  <div className="ev-detail-row"><span>End Date</span>{fmt(viewEvent.endDate)}</div>
                  <div className="ev-detail-row"><span>Venue</span>{viewEvent.venue || '—'}</div>
                </div>
                {viewEvent.description && (
                  <p style={{ fontSize: 13, color: '#374151', marginTop: 10, lineHeight: 1.6 }}>
                    {viewEvent.description}
                  </p>
                )}
              </div>

              {/* Collaborators */}
              <div className="ev-detail-section">
                <div className="ev-detail-section-title">
                  Collaborators ({(viewEvent.collaborators || []).length})
                </div>
                {(viewEvent.collaborators || []).length === 0 ? (
                  <p style={{ fontSize: 13, color: '#9ca3af', fontStyle: 'italic' }}>No collaborators listed.</p>
                ) : (
                  <div className="ev-detail-people">
                    {viewEvent.collaborators.map((c, i) => (
                      <div className="ev-detail-person-row" key={i}>
                        <HandshakeOutlinedIcon sx={{ fontSize: 15, color: '#9ca3af' }} />
                        <span
                          style={c.partner ? { cursor: 'pointer', color: '#292974', fontWeight: 500 } : {}}
                          onClick={c.partner ? () => { setViewEvent(null); navigate(`/partners?open=${c.partner}`); } : undefined}
                          onMouseEnter={c.partner ? (e => e.currentTarget.style.textDecoration = 'underline') : undefined}
                          onMouseLeave={c.partner ? (e => e.currentTarget.style.textDecoration = 'none') : undefined}
                          title={c.partner ? 'View partner record' : undefined}
                        >{c.partnerName || '—'}</span>
                        {c.role && <span className="ev-detail-person-role">{c.role}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Participants */}
              <div className="ev-detail-section">
                <div className="ev-detail-section-title">
                  Participants ({(viewEvent.participants || []).length})
                </div>
                {(viewEvent.participants || []).length === 0 ? (
                  <p style={{ fontSize: 13, color: '#9ca3af', fontStyle: 'italic' }}>No participants listed.</p>
                ) : (
                  <div className="ev-detail-people">
                    {viewEvent.participants.map((p, i) => (
                      <div className="ev-detail-person-row" key={i}>
                        <PeopleOutlinedIcon sx={{ fontSize: 15, color: '#9ca3af' }} />
                        <span
                          style={p.applicant ? { cursor: 'pointer', color: '#292974', fontWeight: 500 } : {}}
                          onClick={p.applicant ? () => { setViewEvent(null); navigate(`/applicants?open=${p.applicant}`); } : undefined}
                          onMouseEnter={p.applicant ? (e => e.currentTarget.style.textDecoration = 'underline') : undefined}
                          onMouseLeave={p.applicant ? (e => e.currentTarget.style.textDecoration = 'none') : undefined}
                          title={p.applicant ? 'View participant record' : undefined}
                        >{p.participantName || '—'}</span>
                        {p.role && <span className="ev-detail-person-role">{p.role}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Notes */}
              {viewEvent.notes && (
                <div className="ev-detail-section">
                  <div className="ev-detail-section-title">Notes</div>
                  <p style={{ fontSize: 13, color: '#374151', lineHeight: 1.6 }}>{viewEvent.notes}</p>
                </div>
              )}

              {/* Applications from Form */}
              <div className="ev-detail-section">
                <div className="ev-detail-section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AssignmentOutlinedIcon sx={{ fontSize: 15 }} />
                  Pending Applications
                  {eventApplications.filter(a => a.status === 'Pending').length > 0 && (
                    <span style={{
                      background: '#fef3c7', color: '#d97706',
                      fontSize: 10, fontWeight: 700, padding: '1px 7px',
                      borderRadius: 10, marginLeft: 2,
                    }}>
                      {eventApplications.filter(a => a.status === 'Pending').length} pending
                    </span>
                  )}
                </div>

                {appsLoading ? (
                  <p style={{ fontSize: 13, color: '#9ca3af', fontStyle: 'italic' }}>Loading applications—</p>
                ) : eventApplications.length === 0 ? (
                  <p style={{ fontSize: 13, color: '#9ca3af', fontStyle: 'italic' }}>No applications submitted for this event yet.</p>
                ) : (
                  <div className="ev-apps-list">
                    {eventApplications.map(app => (
                      <div key={app._id} className="ev-app-row">
                        <div className="ev-app-info">
                          <div className="ev-app-name">
                            {formalFormName(app)}
                            {app.applicantType && (
                              <span style={{
                                marginLeft: 6,
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: 10,
                                background: app.applicantType === 'Faculty/Staff' ? '#e0e7ff' : '#d1fae5',
                                color: app.applicantType === 'Faculty/Staff' ? '#3730a3' : '#065f46',
                              }}>{app.applicantType}</span>
                            )}
                          </div>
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
                            <button
                              className="action-btn ev-app-accept"
                              title="Accept"
                              onClick={() => handleApplicationStatus(app._id, 'Accepted')}
                            >
                              <CheckCircleOutlinedIcon sx={{ fontSize: 16 }} />
                            </button>
                          )}
                          {app.status !== 'Rejected' && (
                            <button
                              className="action-btn ev-app-reject"
                              title="Reject"
                              onClick={() => handleApplicationStatus(app._id, 'Rejected')}
                            >
                              <CancelOutlinedIcon sx={{ fontSize: 16 }} />
                            </button>
                          )}
                          <button
                            className="action-btn danger"
                            title="Delete application"
                            onClick={() => handleDeleteApplication(app._id, formalFormName(app))}
                          >
                            <DeleteForeverOutlinedIcon sx={{ fontSize: 16 }} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

            <div className="ev-modal-footer">
              {saveError && <div className="form-save-error">{saveError}</div>}
              <button className="btn btn-primary" onClick={() => setViewEvent(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="ev-modal-overlay">
          <div className="ev-modal" onClick={e => e.stopPropagation()}>

            <div className="ev-modal-header">
              <div>
                <h3>{editTarget ? 'Edit Event' : 'Add New Event'}</h3>
                <p>Fill in the event details below</p>
              </div>
              <button className="ev-modal-close" onClick={() => setShowModal(false)}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            <div className="ev-modal-body">

              {/* Basic Info */}
              <div>
                <div className="ev-form-section-title">Basic Information</div>
                <div className="ev-form-grid">
                  <div className="ev-form-group ev-form-full">
                    <label>Event Name *</label>
                    <input
                      className={formErrors.eventName ? 'ev-field-error' : ''}
                      placeholder="e.g. International Week 2025"
                      value={form.eventName}
                      onChange={e => { setForm(f => ({ ...f, eventName: e.target.value })); setFormErrors(p => ({ ...p, eventName: '' })); }}
                    />
                    {formErrors.eventName && <span className="ev-field-error-msg">{formErrors.eventName}</span>}
                  </div>
                  <div className="ev-form-group ev-form-full">
                    <label>Description</label>
                    <textarea
                      placeholder="Brief description of the event—"
                      value={form.description}
                      onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    />
                  </div>
                  <div className="ev-form-group ev-form-full">
                    <label>Venue</label>
                    <input
                      placeholder="e.g. SMU Main Campus, Auditorium"
                      value={form.venue}
                      onChange={e => setForm(f => ({ ...f, venue: e.target.value }))}
                    />
                  </div>
                  <div className="ev-form-group">
                    <label>Start Date *</label>
                    <input
                      className={formErrors.startDate ? 'ev-field-error' : ''}
                      type="date"
                      value={form.startDate}
                      onChange={e => { setForm(f => ({ ...f, startDate: e.target.value })); setFormErrors(p => ({ ...p, startDate: '' })); }}
                    />
                    {formErrors.startDate && <span className="ev-field-error-msg">{formErrors.startDate}</span>}
                  </div>
                  <div className="ev-form-group">
                    <label>End Date</label>
                    <input
                      type="date"
                      value={form.endDate}
                      onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))}
                    />
                  </div>
                  <div className="ev-form-group">
                    <label>Status</label>
                    <select
                      value={form.status}
                      onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
                    >
                      <option>Upcoming</option>
                      <option>Ongoing</option>
                      <option>Completed</option>
                      <option>Cancelled</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Collaborators */}
              <div>
                <div className="ev-form-section-title">
                  Collaborators
                  <span style={{ fontSize: 11, color: '#9ca3af', fontWeight: 400, textTransform: 'none', letterSpacing: 0, marginLeft: 6 }}>
                    (partner institutions involved)
                  </span>
                </div>
                {form.collaborators.length === 0 && (
                  <p className="ev-list-empty">No collaborators added yet.</p>
                )}
                <div className="ev-list-rows">
                  {form.collaborators.map((c, i) => (
                    <div className="ev-list-row-wrap" key={i}>
                      <div className="ev-list-row">
                        <SearchableSelect
                          value={c.partner}
                          placeholder="— Select Partner —"
                          options={partners.map(p => ({ value: p._id, label: p.institutionName }))}
                          onChange={(val, label) => selectCollab(i, val, label)}
                        />
                        <input
                          placeholder="Role (e.g. Co-organiser)"
                          value={c.role}
                          onChange={e => updateCollabRole(i, e.target.value)}
                        />
                        <button className="ev-list-remove" onClick={() => removeCollab(i)} title="Remove">
                          <CloseIcon sx={{ fontSize: 14 }} />
                        </button>
                      </div>
                      {collabDupErrors[i] && (
                        <p className="ev-dup-inline">{collabDupErrors[i]}</p>
                      )}
                    </div>
                  ))}
                </div>
                <button className="ev-add-row-btn" onClick={addCollab}>
                  <AddOutlinedIcon sx={{ fontSize: 14 }} /> Add Collaborator
                </button>
              </div>

              {/* Participants */}
              <div>
                <div className="ev-form-section-title">
                  Participants
                  <span style={{ fontSize: 11, color: '#9ca3af', fontWeight: 400, textTransform: 'none', letterSpacing: 0, marginLeft: 6 }}>
                    (students / faculty involved)
                  </span>
                </div>
                {form.participants.length === 0 && (
                  <p className="ev-list-empty">No participants added yet.</p>
                )}
                <div className="ev-list-rows">
                  {form.participants.map((p, i) => (
                    <div className="ev-list-row-wrap" key={i}>
                      <div className="ev-list-row">
                        <SearchableSelect
                          value={p.applicant}
                          placeholder="— Select Participant —"
                          options={applicants.map(a => ({ value: a._id, label: a.studentName }))}
                          onChange={(val, label) => selectParticipant(i, val, label)}
                        />
                        <input
                          placeholder="Role (e.g. Delegate)"
                          value={p.role}
                          onChange={e => updateParticipantRole(i, e.target.value)}
                        />
                        <button className="ev-list-remove" onClick={() => removeParticipant(i)} title="Remove">
                          <CloseIcon sx={{ fontSize: 14 }} />
                        </button>
                      </div>
                      {participantDupErrors[i] && (
                        <p className="ev-dup-inline">{participantDupErrors[i]}</p>
                      )}
                    </div>
                  ))}
                </div>
                <button className="ev-add-row-btn" onClick={addParticipant}>
                  <AddOutlinedIcon sx={{ fontSize: 14 }} /> Add Participant
                </button>
              </div>

              {/* Notes */}
              <div>
                <div className="ev-form-section-title">Notes</div>
                <div className="ev-form-group">
                  <textarea
                    placeholder="Any additional notes—"
                    value={form.notes}
                    onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  />
                </div>
              </div>

            </div>

            <div className="ev-modal-footer">
              {saveError && <div className="form-save-error">{saveError}</div>}
              <button className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
              <button
                className="btn btn-primary"
                disabled={
                  saving ||
                  Object.keys(collabDupErrors).length > 0 ||
                  Object.keys(participantDupErrors).length > 0
                }
                onClick={handleSave}
              >
                {saving ? 'Saving—' : editTarget ? 'Update Event' : 'Create Event'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
