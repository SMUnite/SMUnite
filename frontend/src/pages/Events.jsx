import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CloseIcon from '@mui/icons-material/Close';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import useDebounce from '../hooks/useDebounce';
import './Events.css';

// ── Helpers ───────────────────────────────────────────────────────────────
const fmt = (d) =>
  d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

const statusKey = (s = '') => s.toLowerCase();

const StatusBadge = ({ status }) => (
  <span className={`ev-badge ${statusKey(status)}`}>{status}</span>
);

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

// ── Component ─────────────────────────────────────────────────────────────
export default function Events() {
  const [events,    setEvents]    = useState([]);
  const [stats,     setStats]     = useState({ total: 0, upcoming: 0, ongoing: 0, completed: 0, cancelled: 0 });
  const [partners,  setPartners]  = useState([]);
  const [applicants,setApplicants]= useState([]);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [filter,    setFilter]    = useState('All');
  const [sort,      setSort]      = useState('name-asc');

  // Add / Edit modal
  const [showModal,  setShowModal]  = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [saving,     setSaving]     = useState(false);

  // View details modal
  const [viewEvent, setViewEvent] = useState(null);

  // ── Fetch ──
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

  useEffect(() => {
    api.get('/partners').then(r => setPartners(r.data)).catch(() => {});
    api.get('/applicants').then(r => setApplicants(r.data)).catch(() => {});
  }, []);

  // ── Open Add ──
  const openAdd = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  // ── Open Edit ──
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
  };

  // ── Save ──
  const handleSave = async () => {
    if (!form.eventName.trim() || !form.startDate) return;
    setSaving(true);
    try {
      // Denormalise names before save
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
    } catch (err) { console.error(err); }
    finally { setSaving(false); }
  };

  // ── Delete ──
  const handleDelete = async (id) => {
    if (!window.confirm('Delete this event?')) return;
    await api.delete(`/events/${id}`);
    setViewEvent(null);
    fetchEvents();
  };

  // ── Collaborator helpers ──
  const addCollab = () =>
    setForm(f => ({ ...f, collaborators: [...f.collaborators, { ...EMPTY_COLLABORATOR }] }));
  const updateCollab = (i, key, val) =>
    setForm(f => {
      const updated = f.collaborators.map((c, idx) => idx === i ? { ...c, [key]: val } : c);
      return { ...f, collaborators: updated };
    });
  const removeCollab = (i) =>
    setForm(f => ({ ...f, collaborators: f.collaborators.filter((_, idx) => idx !== i) }));

  // ── Participant helpers ──
  const addParticipant = () =>
    setForm(f => ({ ...f, participants: [...f.participants, { ...EMPTY_PARTICIPANT }] }));
  const updateParticipant = (i, key, val) =>
    setForm(f => {
      const updated = f.participants.map((p, idx) => idx === i ? { ...p, [key]: val } : p);
      return { ...f, participants: updated };
    });
  const removeParticipant = (i) =>
    setForm(f => ({ ...f, participants: f.participants.filter((_, idx) => idx !== i) }));

  // ── Filtered list ──
  const displayed = events.filter(ev =>
    !search || ev.eventName.toLowerCase().includes(search.toLowerCase())
  );

  // ────────────────────────────────────────────────────────────────────────
  return (
    <div className="ev-page">

      {/* Stat Cards */}
      <div className="ev-stat-grid">
        {[
          { label: 'Total',     value: stats.total     },
          { label: 'Upcoming',  value: stats.upcoming  },
          { label: 'Ongoing',   value: stats.ongoing   },
          { label: 'Completed', value: stats.completed },
          { label: 'Cancelled', value: stats.cancelled },
        ].map(s => (
          <div className="stat-card" key={s.label}>
            <div className="stat-label">{s.label}</div>
            <div className="stat-value">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Header */}
      <div className="ev-header">
        <div>
          <h2 className="ev-title">Events</h2>
          <p className="ev-sub">Manage international events, collaborators, and participants.</p>
        </div>
        <button className="btn btn-primary" onClick={openAdd}>
          <AddOutlinedIcon sx={{ fontSize: 15 }} /> Add Event
        </button>
      </div>

      {/* Toolbar */}
      <div className="ev-toolbar">
        <div className="ev-search">
          <SearchOutlinedIcon sx={{ fontSize: 15, color: '#9ca3af' }} />
          <input
            placeholder="Search events…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="All">Status: All</option>
          <option>Upcoming</option>
          <option>Ongoing</option>
          <option>Completed</option>
          <option>Cancelled</option>
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="name-asc">Sort: Name A→Z</option>
          <option value="name-desc">Sort: Name Z→A</option>
          <option value="date-asc">Start Date (Soonest)</option>
          <option value="date-desc">Start Date (Latest)</option>
          <option value="added-desc">Date Added (Newest)</option>
          <option value="added-asc">Date Added (Oldest)</option>
        </select>
        <span className="ev-count">{displayed.length} event{displayed.length !== 1 ? 's' : ''}</span>
      </div>

      {/* Card Grid */}
      {loading ? (
        <div className="ev-loading">Loading events…</div>
      ) : displayed.length === 0 ? (
        <div className="ev-empty">No events found. Click "Add Event" to create one.</div>
      ) : (
        <div className="ev-grid">
          {displayed.map(ev => (
            <div className="ev-card" key={ev._id} onClick={() => setViewEvent(ev)}>
              <div className={`ev-card-strip ${statusKey(ev.status)}`} />
              <div className="ev-card-body">
                <div className="ev-card-top">
                  <div className="ev-card-name">{ev.eventName}</div>
                  <StatusBadge status={ev.status} />
                </div>

                <div className="ev-card-meta">
                  <div className="ev-card-meta-row">
                    <span className="ev-card-meta-label">Date</span>
                    <span>
                      {fmt(ev.startDate)}
                      {ev.endDate && ev.endDate !== ev.startDate ? ` – ${fmt(ev.endDate)}` : ''}
                    </span>
                  </div>
                  {ev.venue && (
                    <div className="ev-card-meta-row">
                      <span className="ev-card-meta-label">
                        <PlaceOutlinedIcon sx={{ fontSize: 13, verticalAlign: 'middle', marginRight: 2 }} />
                        Venue
                      </span>
                      <span>{ev.venue}</span>
                    </div>
                  )}
                  <div className="ev-card-meta-row">
                    <span className="ev-card-meta-label">
                      <HandshakeOutlinedIcon sx={{ fontSize: 13, verticalAlign: 'middle', marginRight: 2 }} />
                      Collabs
                    </span>
                    <span>{(ev.collaborators || []).length || '—'}</span>
                  </div>
                  <div className="ev-card-meta-row">
                    <span className="ev-card-meta-label">
                      <PeopleOutlinedIcon sx={{ fontSize: 13, verticalAlign: 'middle', marginRight: 2 }} />
                      Participants
                    </span>
                    <span>{(ev.participants || []).length || '—'}</span>
                  </div>
                </div>

                {(ev.collaborators || []).length > 0 && (
                  <div className="ev-card-chips">
                    {ev.collaborators.slice(0, 3).map((c, i) => (
                      <span key={i} className="ev-chip blue">{c.partnerName || 'Partner'}</span>
                    ))}
                    {ev.collaborators.length > 3 && (
                      <span className="ev-chip">+{ev.collaborators.length - 3}</span>
                    )}
                  </div>
                )}
              </div>

              <div className="ev-card-footer" onClick={e => e.stopPropagation()}>
                <span>Created {fmt(ev.createdAt)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── View Details Modal ── */}
      {viewEvent && (
        <div className="ev-modal-overlay" onClick={() => setViewEvent(null)}>
          <div className="ev-modal ev-modal-view" onClick={e => e.stopPropagation()}>
            <div className="ev-modal-header">
              <div>
                <h3>{viewEvent.eventName}</h3>
                <p>
                  {fmt(viewEvent.startDate)}
                  {viewEvent.endDate ? ` – ${fmt(viewEvent.endDate)}` : ''}
                  {viewEvent.venue ? ` · ${viewEvent.venue}` : ''}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button className="action-btn" title="Edit" onClick={() => openEdit(viewEvent)}>
                  <EditOutlinedIcon sx={{ fontSize: 15 }} />
                </button>
                <button className="action-btn danger" title="Delete" onClick={() => handleDelete(viewEvent._id)}>
                  <DeleteForeverOutlinedIcon sx={{ fontSize: 15 }} />
                </button>
              </div>
            </div>

            <div className="ev-modal-body">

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
                        <span>{c.partnerName || '—'}</span>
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
                        <span>{p.participantName || '—'}</span>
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

            </div>

            <div className="ev-modal-footer">
              <button className="btn btn-primary" onClick={() => setViewEvent(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Add / Edit Modal ── */}
      {showModal && (
        <div className="ev-modal-overlay" onClick={() => setShowModal(false)}>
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

              {/* ── Basic Info ── */}
              <div>
                <div className="ev-form-section-title">Basic Information</div>
                <div className="ev-form-grid">
                  <div className="ev-form-group ev-form-full">
                    <label>Event Name *</label>
                    <input
                      placeholder="e.g. International Week 2025"
                      value={form.eventName}
                      onChange={e => setForm(f => ({ ...f, eventName: e.target.value }))}
                    />
                  </div>
                  <div className="ev-form-group ev-form-full">
                    <label>Description</label>
                    <textarea
                      placeholder="Brief description of the event…"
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
                      type="date"
                      value={form.startDate}
                      onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))}
                    />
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

              {/* ── Collaborators ── */}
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
                    <div className="ev-list-row" key={i}>
                      <select
                        value={c.partner}
                        onChange={e => {
                          const p = partners.find(x => x._id === e.target.value);
                          updateCollab(i, 'partner', e.target.value);
                          if (p) updateCollab(i, 'partnerName', p.institutionName);
                        }}
                      >
                        <option value="">— Select Partner —</option>
                        {partners.map(p => (
                          <option key={p._id} value={p._id}>{p.institutionName}</option>
                        ))}
                      </select>
                      <input
                        placeholder="Role (e.g. Co-organiser)"
                        value={c.role}
                        onChange={e => updateCollab(i, 'role', e.target.value)}
                      />
                      <button className="ev-list-remove" onClick={() => removeCollab(i)} title="Remove">
                        <CloseIcon sx={{ fontSize: 14 }} />
                      </button>
                    </div>
                  ))}
                </div>
                <button className="ev-add-row-btn" onClick={addCollab}>
                  <AddOutlinedIcon sx={{ fontSize: 14 }} /> Add Collaborator
                </button>
              </div>

              {/* ── Participants ── */}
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
                    <div className="ev-list-row" key={i}>
                      <select
                        value={p.applicant}
                        onChange={e => {
                          const a = applicants.find(x => x._id === e.target.value);
                          updateParticipant(i, 'applicant', e.target.value);
                          if (a) updateParticipant(i, 'participantName', a.studentName);
                        }}
                      >
                        <option value="">— Select Participant —</option>
                        {applicants.map(a => (
                          <option key={a._id} value={a._id}>{a.studentName}</option>
                        ))}
                      </select>
                      <input
                        placeholder="Role (e.g. Delegate)"
                        value={p.role}
                        onChange={e => updateParticipant(i, 'role', e.target.value)}
                      />
                      <button className="ev-list-remove" onClick={() => removeParticipant(i)} title="Remove">
                        <CloseIcon sx={{ fontSize: 14 }} />
                      </button>
                    </div>
                  ))}
                </div>
                <button className="ev-add-row-btn" onClick={addParticipant}>
                  <AddOutlinedIcon sx={{ fontSize: 14 }} /> Add Participant
                </button>
              </div>

              {/* ── Notes ── */}
              <div>
                <div className="ev-form-section-title">Notes</div>
                <div className="ev-form-group">
                  <textarea
                    placeholder="Any additional notes…"
                    value={form.notes}
                    onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  />
                </div>
              </div>

            </div>

            <div className="ev-modal-footer">
              <button className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
              <button
                className="btn btn-primary"
                disabled={saving || !form.eventName.trim() || !form.startDate}
                onClick={handleSave}
              >
                {saving ? 'Saving…' : editTarget ? 'Update Event' : 'Create Event'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
