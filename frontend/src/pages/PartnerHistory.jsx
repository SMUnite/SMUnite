import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CloseIcon from '@mui/icons-material/Close';
import ConfirmDialog from '../components/ConfirmDialog';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import useDebounce from '../hooks/useDebounce';
import './PartnerHistory.css';
import { SkeletonPartnerHistory, SkeletonTimeline } from '../components/Skeleton';

// ── Helpers ──────────────────────────────────────────────────────────────
const statusBadge = (s) => {
  const map = {
    Active:         'badge-active',
    Pending:        'badge-pending',
    Expired:        'badge-expired',
    'No Agreement': 'badge-expired',
    'No Activity':  'badge-pending',
  };
  return <span className={`badge ${map[s] || ''}`}>{s || '—'}</span>;
};

const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—');

const dotClass = (status) => {
  if (status === 'Expired' || status === 'No Agreement') return 'ph-tl-dot expired';
  if (status === 'Pending' || status === 'No Activity') return 'ph-tl-dot pending';
  return 'ph-tl-dot';
};

const EMPTY_RENEWAL = {
  titleOfAgreement: '',
  mouStatus: 'Active',
  dateSigned: '',
  expirationDate: '',
  recordedDate: '',
  notes: '',
};

// ── Component ─────────────────────────────────────────────────────────────
export default function PartnerHistory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [partners,  setPartners]  = useState([]);
  const [confirmDlg, setConfirmDlg] = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [region,    setRegion]    = useState('All');
  const [sort,      setSort]      = useState('name-asc');

  // Timeline modal
  const [selected,       setSelected]       = useState(null);   // partner object (live-fetched)
  const [renewals,       setRenewals]       = useState([]);
  const [renewalLoading, setRenewalLoading] = useState(false);

  // Year filter for timeline
  const [yearFilter, setYearFilter] = useState('All');

  // Log-renewal inline form
  const [showForm,  setShowForm]  = useState(false);
  const [form,      setForm]      = useState(EMPTY_RENEWAL);
  const [saving,    setSaving]    = useState(false);
  const [formError, setFormError] = useState('');

  // ── Fetch all partners ──
  const fetchPartners = async () => {
    setLoading(true);
    try {
      const params = {};
      if (region !== 'All') params.region = region;
      if (debouncedSearch) params.search = debouncedSearch;
      params.sort = sort;
      const res = await api.get('/partners', { params });
      setPartners(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPartners(); }, [region, debouncedSearch, sort]);

  // ── Fetch renewals for a partner (also re-fetches partner for live status) ──
  const openTimeline = async (partner) => {
    setSelected(partner);
    setRenewals([]);
    setShowForm(false);
    setForm(EMPTY_RENEWAL);
    setFormError('');
    setYearFilter('All');
    setRenewalLoading(true);
    try {
      const [renewalRes, partnerRes] = await Promise.all([
        api.get(`/partners/${partner._id}/renewals`),
        api.get(`/partners/${partner._id}`),
      ]);
      setRenewals(renewalRes.data);
      // Use live partner data so status always reflects latest changes
      setSelected(partnerRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setRenewalLoading(false);
    }
  };

  const closeTimeline = () => {
    setSelected(null);
    setRenewals([]);
    setShowForm(false);
    setForm(EMPTY_RENEWAL);
    setFormError('');
    setYearFilter('All');
  };

  // ── Auto-open from notification bell (?partnerId=<id> in URL) ──
  const _autoOpenFired = useRef(false);
  useLayoutEffect(() => {
    if (_autoOpenFired.current) return;
    _autoOpenFired.current = true;
    const partnerId = searchParams.get('partnerId');
    if (!partnerId) return;
    setSearchParams({}, { replace: true });
    api.get(`/partners/${partnerId}`)
      .then(res => openTimeline(res.data))
      .catch(() => {});
  });

  // ── Pre-fill form with partner's current agreement when opening ──
  const handleOpenForm = () => {
    setForm({
      titleOfAgreement: selected.titleOfAgreement || '',
      mouStatus:        selected.mouStatus        || 'Active',
      dateSigned:       selected.dateSigned       ? selected.dateSigned.slice(0, 10) : '',
      expirationDate:   selected.expirationDate   ? selected.expirationDate.slice(0, 10) : '',
      recordedDate:     '',
      notes:            '',
    });
    setFormError('');
    setShowForm(true);
  };

  // ── Save renewal ──
  const handleSaveRenewal = async () => {
    if (!form.dateSigned && !form.expirationDate && !form.recordedDate) {
      setFormError('Please enter at least a Date Signed, Expiration Date, or Record Date.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post(`/partners/${selected._id}/renewals`, form);
      setRenewals(prev => [res.data, ...prev]);
      // Re-fetch partner so header status reflects the update immediately
      const partnerRes = await api.get(`/partners/${selected._id}`);
      setSelected(partnerRes.data);
      // Also update the card in the list
      setPartners(prev => prev.map(p => p._id === partnerRes.data._id
        ? { ...p, ...partnerRes.data, renewalCount: (renewals.length + 1) }
        : p
      ));
      setShowForm(false);
      setForm(EMPTY_RENEWAL);
      setFormError('');
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  // ── Delete renewal ──
  const handleDeleteRenewal = async (renewalId) => {
    setConfirmDlg({
      message: 'Are you sure you want to delete this renewal record?',
      onConfirm: async () => {
        setConfirmDlg(null);
        try {
          await api.delete(`/partners/${selected._id}/renewals/${renewalId}`);
          setRenewals(renewals.filter(r => r._id !== renewalId));
        } catch (err) { console.error(err); }
      },
    });
  };

  // ── Derive available years from renewals for the year filter ──
  const renewalYears = [...new Set(
    renewals.map(r => {
      const d = r.recordedDate || r.dateSigned || r.createdAt;
      return d ? new Date(d).getFullYear() : null;
    }).filter(Boolean)
  )].sort((a, b) => b - a);

  // ── Apply year filter ──
  const filteredRenewals = yearFilter === 'All'
    ? renewals
    : renewals.filter(r => {
        const d = r.recordedDate || r.dateSigned || r.createdAt;
        return d && new Date(d).getFullYear() === parseInt(yearFilter);
      });

  // ── Filtered partners list ──
  const filtered = partners.filter(p =>
    !search || p.institutionName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="ph-page">
      <ConfirmDialog open={!!confirmDlg} title="Delete Record" message={confirmDlg?.message} onConfirm={confirmDlg?.onConfirm} onCancel={() => setConfirmDlg(null)} />
      {/* ── Page Header ── */}
      <div className="ph-header">
        <div>
          <h2 className="ph-title">Partner Renewal History</h2>
          <p className="ph-sub">Track agreement cycles and renewal timelines for every partner institution.</p>
        </div>
      </div>

      {/* ── Toolbar ── */}
      <div className="ph-toolbar">
        <div className="ph-search">
          <SearchOutlinedIcon sx={{ fontSize: 15, color: '#9ca3af' }} />
          <input
            placeholder="Search institution…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select value={region} onChange={e => setRegion(e.target.value)}>
          <option value="All">Region: All</option>
          <option>Asia</option>
          <option>Europe</option>
          <option>Americas</option>
          <option>Africa</option>
          <option>Oceania</option>
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="name-asc">Sort: Name A→Z</option>
          <option value="name-desc">Sort: Name Z→A</option>
          <option value="dateSigned-desc">Date Signed (Newest)</option>
          <option value="dateSigned-asc">Date Signed (Oldest)</option>
          <option value="added-desc">Date Added (Newest)</option>
          <option value="added-asc">Date Added (Oldest)</option>
        </select>
        <span className="ph-count">{filtered.length} partners</span>
      </div>

      {/* ── Card Grid ── */}
      {loading ? (
        <SkeletonPartnerHistory count={8} />
      ) : filtered.length === 0 ? (
        <div className="ph-empty">No partners found.</div>
      ) : (
        <div className="ph-grid">
          {filtered.map(p => (
            <div className="ph-card" key={p._id} onClick={() => openTimeline(p)}>
              <div className="ph-card-top">
                <div>
                  <div className="ph-card-name">{p.institutionName}</div>
                  <div className="ph-card-country">{p.country} · {p.region}</div>
                </div>
                <span className={`ph-renewal-count${!p.renewalCount ? ' zero' : ''}`}>
                  {p.renewalCount ?? 0} renewal{(p.renewalCount ?? 0) !== 1 ? 's' : ''}
                </span>
              </div>

              <div className="ph-card-meta">
                <div className="ph-card-meta-row">
                  <span className="ph-card-meta-label">Status</span>
                  {statusBadge(p.mouStatus)}
                </div>
                <div className="ph-card-meta-row">
                  <span className="ph-card-meta-label">Signed</span>
                  {fmt(p.dateSigned)}
                </div>
                <div className="ph-card-meta-row">
                  <span className="ph-card-meta-label">Expires</span>
                  {fmt(p.expirationDate)}
                </div>
              </div>

              <div className="ph-card-footer">
                <span>
                  <HistoryOutlinedIcon sx={{ fontSize: 12, verticalAlign: 'middle', marginRight: 3 }} />
                  View Timeline
                </span>
                <span className="ph-view-link">Open →</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Timeline Modal ── */}
      {selected && (
        <div className="ph-modal-overlay" onClick={closeTimeline}>
          <div className="ph-modal" onClick={e => e.stopPropagation()}>

            {/* Modal Header */}
            <div className="ph-modal-header">
              <div>
                <h3>{selected.institutionName}</h3>
                <p>{selected.country} · {selected.region} · Current status: {selected.mouStatus || selected.mou_status || '—'}</p>
              </div>
              <button className="ph-modal-close" onClick={closeTimeline}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            <div className="ph-modal-body">

              {/* ── Log New Renewal ── */}
              {!showForm ? (
                <button
                  className="btn btn-primary"
                  style={{ marginBottom: 20, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  onClick={handleOpenForm}
                >
                  <AddOutlinedIcon sx={{ fontSize: 15 }} /> Log Renewal
                </button>
              ) : (
                <div className="ph-log-form">
                  <div className="ph-log-form-title">Log a Renewal</div>
                  {formError && (
                    <p style={{ color: '#dc2626', fontSize: 12, marginBottom: 10 }}>{formError}</p>
                  )}
                  <div className="ph-log-grid">
                    <div className="ph-log-group ph-log-full">
                      <label>Title of Agreement</label>
                      <input
                        placeholder="e.g. MOU between SMU and…"
                        value={form.titleOfAgreement}
                        onChange={e => setForm({ ...form, titleOfAgreement: e.target.value })}
                      />
                    </div>
                    <div className="ph-log-group">
                      <label>Status</label>
                      <select value={form.mouStatus} onChange={e => setForm({ ...form, mouStatus: e.target.value })}>
                        <option>Active</option>
                        <option>Pending</option>
                        <option>Expired</option>
                        <option>No Agreement</option>
                        <option>No Activity</option>
                      </select>
                    </div>
                    <div className="ph-log-group" />
                    <div className="ph-log-group">
                      <label>Date Signed</label>
                      <input
                        type="date"
                        value={form.dateSigned}
                        onChange={e => setForm({ ...form, dateSigned: e.target.value })}
                      />
                    </div>
                    <div className="ph-log-group">
                      <label>Expiration Date</label>
                      <input
                        type="date"
                        value={form.expirationDate}
                        onChange={e => setForm({ ...form, expirationDate: e.target.value })}
                      />
                    </div>
                    <div className="ph-log-group">
                      <label>Record Date <span style={{ fontWeight: 400, color: '#9ca3af' }}>(for past history)</span></label>
                      <input
                        type="date"
                        value={form.recordedDate}
                        onChange={e => setForm({ ...form, recordedDate: e.target.value })}
                      />
                    </div>
                    <div className="ph-log-group" />
                    <div className="ph-log-group ph-log-full">
                      <label>Notes</label>
                      <textarea
                        placeholder="Optional notes about this renewal…"
                        value={form.notes}
                        onChange={e => setForm({ ...form, notes: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="ph-log-actions" style={{ gap: 8 }}>
                    <button
                      className="btn btn-outline"
                      onClick={() => { setShowForm(false); setFormError(''); }}
                    >
                      Cancel
                    </button>
                    <button
                      className="btn btn-primary"
                      disabled={saving}
                      onClick={handleSaveRenewal}
                    >
                      {saving ? 'Saving…' : 'Save Renewal'}
                    </button>
                  </div>
                </div>
              )}

              {/* ── Timeline header + year filter ── */}
              <div className="ph-timeline-header">
                <div className="ph-timeline-label">
                  Renewal History ({renewalLoading ? '…' : filteredRenewals.length}{yearFilter !== 'All' ? ` in ${yearFilter}` : ` total`})
                </div>
                {renewalYears.length > 0 && (
                  <select
                    className="ph-year-filter"
                    value={yearFilter}
                    onChange={e => setYearFilter(e.target.value)}
                  >
                    <option value="All">All Years</option>
                    {renewalYears.map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                )}
              </div>

              {renewalLoading ? (
                <SkeletonTimeline rows={3} />
              ) : renewals.length === 0 ? (
                <div className="ph-timeline-empty">
                  No renewals logged yet. Click "Log Renewal" to add the first entry.
                </div>
              ) : filteredRenewals.length === 0 ? (
                <div className="ph-timeline-empty">No records for {yearFilter}.</div>
              ) : (
                <div className="ph-timeline">
                  {filteredRenewals.map((r, idx) => (
                    <div className="ph-tl-item" key={r._id}>
                      <div className={dotClass(r.mouStatus)} />
                      <div className="ph-tl-card">
                        <div className="ph-tl-card-top">
                          <span className="ph-tl-title">
                            {r.titleOfAgreement || `Entry #${filteredRenewals.length - idx}`}
                          </span>
                          {statusBadge(r.mouStatus)}
                        </div>

                        <div className="ph-tl-meta">
                          {r.recordedDate && <span><strong>Record Date:</strong> {fmt(r.recordedDate)}</span>}
                          <span><strong>Signed:</strong> {fmt(r.dateSigned)}</span>
                          <span><strong>Expires:</strong> {fmt(r.expirationDate)}</span>
                        </div>

                        {(r.documents || []).length > 0 && (
                          <div className="ph-tl-tags">
                            {r.documents.map(d => (
                              <span key={d} className="ph-tl-tag">
                                {d.replace('Memorandum of ', '').replace(' (MOU)', ' MOU').replace(' (MOA)', ' MOA')}
                              </span>
                            ))}
                          </div>
                        )}

                        {r.notes && (
                          <div className="ph-tl-notes">{r.notes}</div>
                        )}

                        <div className="ph-tl-footer">
                          <span>
                            Logged {fmt(r.createdAt)}
                            {r.renewedByName ? ` by ${r.renewedByName}` : ''}
                          </span>
                          <button
                            className="ph-tl-delete"
                            title="Delete this record"
                            onClick={() => handleDeleteRenewal(r._id)}
                          >
                            <DeleteForeverOutlinedIcon sx={{ fontSize: 14 }} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="ph-modal-footer">
              <button className="btn btn-primary" onClick={closeTimeline}>Close</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
