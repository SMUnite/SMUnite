import React, { useEffect, useState, useMemo } from 'react';
import api from '../api/axios';
import {
  BarChart, Bar, PieChart, Pie, Cell,
  LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  ReferenceLine, Brush,
} from 'recharts';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import CardMembershipOutlinedIcon from '@mui/icons-material/CardMembershipOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined';
import TrendingUpOutlinedIcon from '@mui/icons-material/TrendingUpOutlined';
import TrendingDownOutlinedIcon from '@mui/icons-material/TrendingDownOutlined';
import TrendingFlatOutlinedIcon from '@mui/icons-material/TrendingFlatOutlined';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import LeaderboardOutlinedIcon from '@mui/icons-material/LeaderboardOutlined';
import './Reports.css';
import downloadCSV from '../utils/downloadCSV';
import { Skeleton } from '../components/Skeleton';
import Ranking from './Ranking';

// ── Decision Insights engine ──────────────────────────────────────────────────
// Rule-based DSS: reads summary data + trend and produces action-oriented insights.
function generateInsights(data, trend) {
  if (!data) return [];
  const insights = [];
  const total    = data.totalPartners    || 0;
  const active   = data.activePartners   || 0;
  const pending  = data.pendingPartners  || 0;
  const expired  = data.expiredCount     || 0;

  // ── Partners ──
  if (total > 0) {
    const expiredPct = Math.round((expired / total) * 100);
    if (expiredPct >= 30) {
      insights.push({
        severity: 'danger',
        area: 'Partners',
        finding: `${expiredPct}% of partnerships (${expired} of ${total}) are expired.`,
        action: 'Prioritize MOU renewal outreach. Contact expired partners to assess renewal feasibility and update records.',
      });
    } else if (expired > 0) {
      insights.push({
        severity: 'warning',
        area: 'Partners',
        finding: `${expired} partnership${expired > 1 ? 's have' : ' has'} expired.`,
        action: 'Schedule renewal negotiations with expired partners before academic year ends.',
      });
    }

    if (pending >= 3) {
      insights.push({
        severity: 'warning',
        area: 'Partners',
        finding: `${pending} partnership${pending > 1 ? 's are' : ' is'} pending finalization.`,
        action: 'Follow up on pending MOUs to convert them to active status and expand the collaboration network.',
      });
    }

    const activePct = Math.round((active / total) * 100);
    if (activePct >= 70 && active >= 5) {
      insights.push({
        severity: 'good',
        area: 'Partners',
        finding: `${activePct}% of partnerships (${active}) are currently active.`,
        action: 'Leverage active partnerships by scheduling joint programs, events, or exchange opportunities.',
      });
    }
  }

  // ── Participation Trend ──
  if (trend.length >= 2) {
    const latest  = trend[trend.length - 1];
    const prev    = trend[trend.length - 2];
    const pct     = latest.pctChange;
    if (pct != null && pct <= -10) {
      insights.push({
        severity: 'danger',
        area: 'Participation',
        finding: `Participant participation dropped ${Math.abs(pct)}% in ${latest.schoolYear} (${latest.total} vs ${prev.total} prev year).`,
        action: 'Investigate barriers to participation. Consider targeted campaigns, scholarship incentives, or new program offerings to reverse the decline.',
      });
    } else if (pct != null && pct < 0) {
      insights.push({
        severity: 'warning',
        area: 'Participation',
        finding: `Participation dipped ${Math.abs(pct)}% in ${latest.schoolYear}.`,
        action: 'Monitor the trend closely and promote internationalization programs to students and faculty.',
      });
    } else if (pct != null && pct >= 10) {
      insights.push({
        severity: 'good',
        area: 'Participation',
        finding: `Participation grew ${pct}% in ${latest.schoolYear} (${latest.total} participants).`,
        action: 'Build on this momentum — document best practices and scale successful programs.',
      });
    }

    // Outbound vs Inbound balance
    if (latest.Outbound > 0 || latest.Inbound > 0) {
      const ratio = latest.Inbound > 0 ? (latest.Outbound / latest.Inbound).toFixed(1) : null;
      if (ratio && parseFloat(ratio) > 5) {
        insights.push({
          severity: 'info',
          area: 'Mobility Balance',
          finding: `Outbound participants (${latest.Outbound}) far exceed inbound (${latest.Inbound}) in ${latest.schoolYear}.`,
          action: 'Attract more inbound foreign students to diversify campus internationalization and comply with CHED internationalization indicators.',
        });
      }
    }
  }

  // ── Events ──
  const upcoming  = data.upcomingEvents  || 0;
  const ongoing   = data.ongoingEvents   || 0;
  const completed = data.completedEvents || 0;
  if (upcoming === 0 && ongoing === 0 && completed > 0) {
    insights.push({
      severity: 'warning',
      area: 'Events',
      finding: 'No upcoming or ongoing events are currently scheduled.',
      action: 'Plan and schedule new internationalization events or joint activities with partner institutions.',
    });
  } else if (upcoming >= 3) {
    insights.push({
      severity: 'info',
      area: 'Events',
      finding: `${upcoming} event${upcoming > 1 ? 's are' : ' is'} upcoming.`,
      action: 'Ensure logistics, collaborator confirmations, and participant slots are finalized ahead of schedule.',
    });
  }

  // ── Memberships ──
  const expiringMemb = (data.expiringMemberships || []).length;
  if (expiringMemb > 0) {
    insights.push({
      severity: 'warning',
      area: 'Memberships',
      finding: `${expiringMemb} membership${expiringMemb > 1 ? 's expire' : ' expires'} within 90 days.`,
      action: 'Process renewal fees and update membership records before expiry to maintain network standing.',
    });
  }

  // ── CHED ──
  const pendingChed = data.pendingChed || 0;
  if (pendingChed >= 3) {
    insights.push({
      severity: 'warning',
      area: 'CHED Activities',
      finding: `${pendingChed} CHED activities are still pending submission or approval.`,
      action: 'Review and fast-track pending CHED activity submissions to avoid compliance delays.',
    });
  }

  // ── Positive summary if all clear ──
  if (insights.filter(i => i.severity === 'danger' || i.severity === 'warning').length === 0 && total > 0) {
    insights.push({
      severity: 'good',
      area: 'Overall',
      finding: 'All key internationalization indicators are in good standing.',
      action: 'Continue monitoring and explore new partnership opportunities to sustain growth.',
    });
  }

  return insights;
}

// Severity sort order — most critical first
const SEVERITY_ORDER = { danger: 0, warning: 1, info: 2, good: 3 };

const SEVERITY_META = {
  danger:  { bg: '#fef2f2', border: '#fca5a5', badge: '#dc2626', label: 'Action Required' },
  warning: { bg: '#fffbeb', border: '#fcd34d', badge: '#d97706', label: 'Attention Needed' },
  good:    { bg: '#f0fdf4', border: '#86efac', badge: '#16a34a', label: 'On Track'         },
  info:    { bg: '#eff6ff', border: '#93c5fd', badge: '#2563eb', label: 'Note'              },
};

// Palette
const COLORS = ['#292974', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2'];

const fmt = (d) =>
  d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

// Stat Tile
const Tile = ({ label, value, color = '#292974' }) => (
  <div className="rpt-tile" style={{ borderTopColor: color }}>
    <div className="rpt-tile-value" style={{ color }}>{value ?? '—'}</div>
    <div className="rpt-tile-label">{label}</div>
  </div>
);

// Empty Chart Placeholder
const Empty = () => (
  <div className="rpt-empty">No data available yet</div>
);

// Tab Definitions
const TABS = [
  { key: 'trend',        label: 'Participation Trend', Icon: TrendingUpOutlinedIcon },
  { key: 'partners',     label: 'Partners',            Icon: HandshakeOutlinedIcon },
  { key: 'applicants',   label: 'Participants',         Icon: PeopleOutlinedIcon },
  { key: 'events',       label: 'Events',               Icon: EventOutlinedIcon },
  { key: 'memberships',  label: 'Memberships',          Icon: CardMembershipOutlinedIcon },
  { key: 'ranking',      label: 'Ranking',              Icon: LeaderboardOutlinedIcon },
  { key: 'insights',     label: 'Insights',             Icon: AutoAwesomeOutlinedIcon },
];

// Component
export default function Reports() {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab,     setTab]     = useState('trend');
  const [trend,      setTrend]      = useState([]);
  const [trendLoad,  setTrendLoad]  = useState(true);
  const [trendYear,  setTrendYear]  = useState('All');  // year filter for Participation Trend tab
  const [showOlderCards, setShowOlderCards] = useState(false); // collapse toggle for old year cards

  // events by school year
  const [eventsYear,     setEventsYear]     = useState('All');
  const [eventsByYear,   setEventsByYear]   = useState(null);
  const [eventsByYearLoad, setEventsByYearLoad] = useState(false);

  const fetchEventsByYear = (sy) => {
    setEventsByYearLoad(true);
    api.get('/reports/events-by-year', { params: sy !== 'All' ? { schoolYear: sy } : {} })
      .then(r => setEventsByYear(r.data))
      .catch(console.error)
      .finally(() => setEventsByYearLoad(false));
  };

  // Partners tab year filter
  const [partnersTabYear, setPartnersTabYear] = useState('All');
  const [partnersTabData, setPartnersTabData] = useState(null);
  const [partnersTabLoad, setPartnersTabLoad] = useState(false);

  const fetchPartnersTab = (sy) => {
    setPartnersTabLoad(true);
    const params = {};
    if (sy !== 'All') params.partnersYear = sy;
    api.get('/reports/summary', params ? { params } : {})
      .then(r => setPartnersTabData(r.data))
      .catch(console.error)
      .finally(() => setPartnersTabLoad(false));
  };

  // Participants tab year filter
  const [participantsYear, setParticipantsYear] = useState('All');
  const [participantsData, setParticipantsData] = useState(null);
  const [participantsLoad, setParticipantsLoad] = useState(false);

  const fetchParticipantsTab = (sy) => {
    setParticipantsLoad(true);
    const params = {};
    if (sy !== 'All') params.schoolYear = sy;
    api.get('/reports/summary', { params })
      .then(r => setParticipantsData(r.data))
      .catch(console.error)
      .finally(() => setParticipantsLoad(false));
  };

  // Per-institution table
  const [instData, setInstData] = useState(null);
  const [instLoad, setInstLoad] = useState(false);

  const fetchInstData = (sy) => {
    setInstLoad(true);
    api.get('/reports/participants-by-institution', { params: sy !== 'All' ? { schoolYear: sy } : {} })
      .then(r => setInstData(r.data))
      .catch(console.error)
      .finally(() => setInstLoad(false));
  };

  // partners by school year (Partners by Year tab) — now used for global filter on Partners tab
  const [globalPartnersByYear, setGlobalPartnersByYear] = useState(null);
  const [globalPartnersByYearLoad, setGlobalPartnersByYearLoad] = useState(false);

  const fetchGlobalPartnersByYear = (sy) => {
    setGlobalPartnersByYearLoad(true);
    api.get('/reports/partners-by-year', { params: sy !== 'All' ? { schoolYear: sy } : {} })
      .then(r => setGlobalPartnersByYear(r.data))
      .catch(console.error)
      .finally(() => setGlobalPartnersByYearLoad(false));
  };

  // Global school year filter
  const [globalYear, setGlobalYear] = useState('All');
  const [membershipsYear, setMembershipsYear] = useState('All');

  // Cross-chart filter state
  const [selectedRegion,   setSelectedRegion]   = useState(null);
  const [selectedMobility, setSelectedMobility] = useState(null);

  useEffect(() => {
    api.get('/reports/summary')
      .then(r => setData(r.data))
      .catch(console.error)
      .finally(() => setLoading(false));
    api.get('/reports/enrollment-trend')
      .then(r => {
        // Filter out malformed school years (must be YYYY-YYYY with consecutive years)
        const valid = (r.data || []).filter(row => {
          const m = (row.schoolYear || '').match(/^(\d{4})-(\d{4})$/);
          return m && parseInt(m[2]) === parseInt(m[1]) + 1;
        });
        setTrend(valid);
      })
      .catch(console.error)
      .finally(() => setTrendLoad(false));
  }, []);

  // Fetch events-by-year whenever the events tab is active or school year changes
  useEffect(() => {
    if (tab === 'events') fetchEventsByYear(eventsYear);
  }, [tab, eventsYear]);

  // Fetch partners tab data when partners tab is active or year changes
  useEffect(() => {
    if (tab === 'partners') fetchPartnersTab(partnersTabYear);
  }, [tab, partnersTabYear]);

  // Fetch participants tab data + per-institution when participants tab is active or year changes
  useEffect(() => {
    if (tab === 'applicants') {
      fetchParticipantsTab(participantsYear);
      fetchInstData(participantsYear);
    }
  }, [tab, participantsYear]);

  // Fetch partners-by-year when Partners tab is active and globalYear is set
  useEffect(() => {
    if (tab === 'partners') fetchGlobalPartnersByYear(globalYear);
  }, [tab, globalYear]);

  // Sync all per-tab year states when globalYear changes
  useEffect(() => {
    setTrendYear(globalYear);
    setPartnersTabYear(globalYear);
    setParticipantsYear(globalYear);
    setEventsYear(globalYear);
    setMembershipsYear(globalYear);
  }, [globalYear]);

  // derived chart datasets — Partners tab uses partnersTabData (year-filtered), others use data
  const pData         = partnersTabData || data;
  const partData      = participantsData || data;
  const regionData     = (pData?.partnersByRegion    || []).map(r => ({ name: r._id,  value: r.count }));
  const statusData     = (pData?.partnersByStatus    || []).map(s => ({ name: s._id,  value: s.count }));
  const mobilityData   = (partData?.applicantsByMobility|| []).map(m => ({
    name: m._id === 'Outbound Filipino Students' ? 'Outbound SMU Students'
        : m._id === 'Inbound Foreign Students'   ? 'Inbound'
        : m._id === 'IZN Involvement of Faculty' ? 'Faculty'
        : m._id === 'Foreign Visitors'           ? 'Visitors' : (m._id || 'Other'),
    count: m.count,
  }));
  const programData    = (partData?.applicantsByProgram  || []).slice(0,8).map(p => ({
    name:  ((p._id || 'Other').length > 22 ? (p._id || 'Other').slice(0,20)+'…' : (p._id || 'Other')),
    count: p.count,
  }));
  const eventStatusData  = (data?.eventsByStatus     || []).map(e => ({ name: e._id,  count: e.count }));
  const memberTypeData   = (data?.membershipsByType  || []).map(m => ({ name: m._id,  value: m.count }));

  // Global year options computed from already-fetched data (no extra API call)
  const globalYearOptions = useMemo(() => {
    const years = new Set();
    trend.forEach(r => r.schoolYear && years.add(r.schoolYear));
    (data?.partnerSchoolYears || []).forEach(sy => years.add(sy));
    (data?.participantSchoolYears || []).forEach(sy => years.add(sy));
    (eventsByYear?.schoolYears || []).forEach(sy => years.add(sy));
    return [...years].filter(sy => {
      const m = sy.match(/^(\d{4})-(\d{4})$/);
      return m && parseInt(m[2]) === parseInt(m[1]) + 1;
    }).sort().reverse();
  }, [trend, data, eventsByYear]);

  // trend tooltip
  const TrendTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    const row = trend.find(r => r.schoolYear === label);
    return (
      <div className="rpt-trend-tooltip">
        <div className="rpt-trend-tooltip-title">{label}</div>
        {payload.map(p => (
          <div key={p.dataKey} className="rpt-trend-tooltip-row">
            <span style={{ color: p.color }}>●</span>
            <span>{p.name}</span>
            <strong>{p.value}</strong>
          </div>
        ))}
        <div className="rpt-trend-tooltip-divider" />
        <div className="rpt-trend-tooltip-row">
          <span>Total</span>
          <strong>{row?.total ?? 0}</strong>
        </div>
        {row?.pctChange != null && (
          <div className={`rpt-trend-tooltip-change ${row.pctChange > 0 ? 'up' : row.pctChange < 0 ? 'down' : 'flat'}`}>
            {row.pctChange > 0 ? '▲' : row.pctChange < 0 ? '▼' : '—'} {Math.abs(row.pctChange)}% vs prev year
          </div>
        )}
      </div>
    );
  };

  // tab panels
  const panels = {

    // Participation Trend
    trend: (
      <div className="rpt-panel" id="rpt-panel-trend">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">Participation Trend by School Year</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label style={{ fontSize: 12, color: '#6b7280' }}>School Year:</label>
            <select
              className="rpt-year-select"
              value={trendYear}
              onChange={e => { setTrendYear(e.target.value); setShowOlderCards(false); }}
            >
              <option value="All">All Years</option>
              {[...trend].sort((a, b) => {
                const ay = parseInt((a.schoolYear || '').split('-')[0]) || 0;
                const by = parseInt((b.schoolYear || '').split('-')[0]) || 0;
                return by - ay;
              }).map(r => (
                <option key={r.schoolYear} value={r.schoolYear}>{r.schoolYear}</option>
              ))}
            </select>
            <button className="btn btn-outline btn-sm" onClick={() => {
              const rows = [
                ['School Year','Outbound','Inbound','Faculty (IZN)','Foreign Visitors','Total','YoY Change (%)'],
                ...trend.map(r => [
                  r.schoolYear, r.Outbound, r.Inbound, r.Faculty, r.Visitors, r.total,
                  r.pctChange != null ? r.pctChange : '—',
                ]),
              ];
              const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
              const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
              a.download = 'participation-trend.csv'; a.click();
            }}>
              <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
            </button>
            <button className="btn btn-outline btn-sm" disabled={tabPdfLoading === 'trend'} onClick={() => exportTabPDF('trend', 'Participation-Trend', 'rpt-panel-trend')}>
              <PrintOutlinedIcon sx={{ fontSize: 13 }} /> {tabPdfLoading === 'trend' ? 'Generating…' : 'Export PDF'}
            </button>
          </div>
        </div>

        {trendLoad ? (
          <div className="rpt-loading" style={{ padding: '40px 0' }}>Loading trend data…</div>
        ) : trend.length === 0 ? (
          <div className="rpt-chart-box" style={{ minHeight: 260 }}>
            <div className="rpt-empty" style={{ minHeight: 200 }}>
              No participants with a School Year value found. Add a School Year when recording participants to see the trend.
            </div>
          </div>
        ) : (() => {
          // Client-side filter: when a specific year is selected, show only that year's data
          // For charts we need at least 2 points for YoY context, so include the previous year too
          const sortedTrend = [...trend].sort((a, b) => {
            const ay = parseInt((a.schoolYear || '').split('-')[0]) || 0;
            const by = parseInt((b.schoolYear || '').split('-')[0]) || 0;
            return ay - by;
          });
          const filteredTrend = trendYear === 'All'
            ? sortedTrend
            : (() => {
                const idx = sortedTrend.findIndex(r => r.schoolYear === trendYear);
                if (idx === -1) return sortedTrend;
                // include previous year for YoY context (if it exists)
                const start = Math.max(0, idx - 1);
                return sortedTrend.slice(start, idx + 1);
              })();

          // Cards: show 2 most recent by default; older ones collapsible
          // For the cards we always use the full sorted trend (descending) but filter by trendYear if set
          const cardsSource = trendYear === 'All'
            ? [...sortedTrend].reverse() // most recent first
            : filteredTrend.slice().reverse();
          const recentCards = cardsSource.slice(0, 2);
          const olderCards  = trendYear === 'All' ? cardsSource.slice(2) : [];

          const renderCard = (row) => {
            const pct = row.pctChange;
            const Icon = pct > 0 ? TrendingUpOutlinedIcon : pct < 0 ? TrendingDownOutlinedIcon : TrendingFlatOutlinedIcon;
            const color = pct > 0 ? '#16a34a' : pct < 0 ? '#dc2626' : '#6b7280';
            const bg    = pct > 0 ? '#dcfce7' : pct < 0 ? '#fee2e2' : '#f3f4f6';
            return (
              <div key={row.schoolYear} className="rpt-trend-change-card" style={{ borderTopColor: color }}>
                <div className="rpt-trend-change-year">{row.schoolYear}</div>
                <div className="rpt-trend-change-total">{row.total} participants</div>
                <div className="rpt-trend-change-pill" style={{ background: bg, color }}>
                  <Icon sx={{ fontSize: 14 }} />
                  {pct != null ? `${pct > 0 ? '+' : ''}${pct}%` : '—'}
                </div>
                <div className="rpt-trend-change-label" style={{ color: '#9ca3af' }}>vs prev year</div>
              </div>
            );
          };

          return (
            <>
              {/* YoY Change Cards */}
              {filteredTrend.length >= 1 && (
                <div>
                  {/* Older years (collapsible) */}
                  {olderCards.length > 0 && (
                    <>
                      {showOlderCards && (
                        <div className="rpt-trend-changes" style={{ marginBottom: 8 }}>
                          {olderCards.map(renderCard)}
                        </div>
                      )}
                      <div style={{ marginBottom: 8 }}>
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => setShowOlderCards(v => !v)}
                        >
                          {showOlderCards ? `Hide older years (${olderCards.length})` : `Show older years (${olderCards.length})`}
                        </button>
                      </div>
                    </>
                  )}
                  {/* 2 most recent cards */}
                  <div className="rpt-trend-changes">
                    {recentCards.map(renderCard)}
                  </div>
                </div>
              )}

              {/* Main Line Chart */}
              <div className="rpt-chart-box">
                <div className="rpt-chart-label">Participants per School Year by Mobility Type</div>
                <ResponsiveContainer width="100%" height={340}>
                  <LineChart data={filteredTrend} syncId="izn-trend" margin={{ top: 8, right: 24, left: 0, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                    <XAxis dataKey="schoolYear" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip content={<TrendTooltip />} />
                    <Legend iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                    <ReferenceLine y={0} stroke="#e5e7eb" />
                    <Line type="monotone" dataKey="Outbound" name="Outbound"
                      stroke="#292974" strokeWidth={2.5} dot={{ r: 4, fill: '#292974' }} activeDot={{ r: 6 }}
                      isAnimationActive={true} animationDuration={400} />
                    <Line type="monotone" dataKey="Inbound"  name="Inbound"
                      stroke="#16a34a" strokeWidth={2.5} dot={{ r: 4, fill: '#16a34a' }} activeDot={{ r: 6 }}
                      isAnimationActive={true} animationDuration={400} />
                    <Line type="monotone" dataKey="Faculty"  name="Faculty (IZN)"
                      stroke="#7c3aed" strokeWidth={2.5} dot={{ r: 4, fill: '#7c3aed' }} activeDot={{ r: 6 }}
                      isAnimationActive={true} animationDuration={400} />
                    <Line type="monotone" dataKey="Visitors" name="Foreign Visitors"
                      stroke="#0891b2" strokeWidth={2.5} dot={{ r: 4, fill: '#0891b2' }} activeDot={{ r: 6 }}
                      isAnimationActive={true} animationDuration={400} />
                    <Brush dataKey="schoolYear" height={20} stroke="#292974"
                      fill="#f0f0ff" travellerWidth={8}
                      startIndex={Math.max(0, filteredTrend.length - 6)}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Total Participation Chart */}
              <div className="rpt-chart-box">
                <div className="rpt-chart-label">Total Participation per School Year (All Types)</div>
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={filteredTrend} syncId="izn-trend" margin={{ top: 8, right: 24, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                    <XAxis dataKey="schoolYear" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip
                      formatter={(val, name, props) => {
                        const row = filteredTrend.find(r => r.schoolYear === props.payload.schoolYear);
                        const pct = row?.pctChange;
                        return [
                          `${val}${pct != null ? `  (${pct > 0 ? '+' : ''}${pct}%)` : ''}`,
                          'Total Participants',
                        ];
                      }}
                    />
                    <Line type="monotone" dataKey="total" name="Total"
                      stroke="#292974" strokeWidth={3}
                      isAnimationActive={true} animationDuration={400}
                      dot={({ cx, cy, payload }) => {
                        const pct = payload.pctChange;
                        const fill = pct == null ? '#292974' : pct > 0 ? '#16a34a' : pct < 0 ? '#dc2626' : '#6b7280';
                        return <circle key={cx} cx={cx} cy={cy} r={5} fill={fill} stroke="#fff" strokeWidth={2} />;
                      }}
                      activeDot={{ r: 7 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
                <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 8, textAlign: 'center' }}>
                  Dots colored <span style={{ color: '#16a34a', fontWeight: 600 }}>green ▲</span> for increase,&nbsp;
                  <span style={{ color: '#dc2626', fontWeight: 600 }}>red ▼</span> for decrease vs previous year
                </div>
              </div>

              {/* Data Table */}
              <div className="rpt-table-section">
                <div className="rpt-table-label">Year-over-Year Summary</div>
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>School Year</th>
                        <th>Outbound</th>
                        <th>Inbound</th>
                        <th>Faculty</th>
                        <th>Visitors</th>
                        <th>Total</th>
                        <th>YoY Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTrend.map((row) => {
                        const pct = row.pctChange;
                        return (
                          <tr key={row.schoolYear}>
                            <td style={{ fontWeight: 600 }}>{row.schoolYear}</td>
                            <td>{row.Outbound}</td>
                            <td>{row.Inbound}</td>
                            <td>{row.Faculty}</td>
                            <td>{row.Visitors}</td>
                            <td style={{ fontWeight: 700 }}>{row.total}</td>
                            <td>
                              {pct == null ? (
                                <span style={{ color: '#9ca3af', fontSize: 12 }}>—</span>
                              ) : (
                                <span style={{
                                  display: 'inline-flex', alignItems: 'center', gap: 3,
                                  fontSize: 12, fontWeight: 700,
                                  color: pct > 0 ? '#16a34a' : pct < 0 ? '#dc2626' : '#6b7280',
                                }}>
                                  {pct > 0
                                    ? <TrendingUpOutlinedIcon sx={{ fontSize: 14 }} />
                                    : pct < 0
                                    ? <TrendingDownOutlinedIcon sx={{ fontSize: 14 }} />
                                    : <TrendingFlatOutlinedIcon sx={{ fontSize: 14 }} />}
                                  {pct > 0 ? '+' : ''}{pct}%
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          );
        })()}
      </div>
    ),

    // Partners
    partners: (
      <div className="rpt-panel" id="rpt-panel-partners">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">Partners Overview</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button className="btn btn-outline btn-sm" onClick={() => downloadCSV('reports/export/partners','partners.csv')}>
              <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
            </button>
            <button className="btn btn-outline btn-sm" disabled={tabPdfLoading === 'partners'} onClick={() => exportTabPDF('partners', 'Partners', 'rpt-panel-partners')}>
              <PrintOutlinedIcon sx={{ fontSize: 13 }} /> {tabPdfLoading === 'partners' ? 'Generating…' : 'Export PDF'}
            </button>
          </div>
        </div>

        {partnersTabLoad ? (
          <div className="rpt-loading">Loading…</div>
        ) : (
          <>
        <div className="rpt-tiles">
          <Tile label="Total Partners"  value={pData?.totalPartners}   color="#292974" />
          <Tile label="Active"          value={pData?.activePartners}  color="#16a34a" />
          <Tile label="Pending"         value={pData?.pendingPartners} color="#d97706" />
          <Tile label="Expired"         value={pData?.expiredCount}    color="#dc2626" />
        </div>

        <div className="rpt-charts-row">
          <div className="rpt-chart-box">
            <div className="rpt-chart-label" style={{ display:'flex', alignItems:'center', gap:8 }}>
              Partners by Region
              {selectedRegion && (
                <button className="btn btn-outline btn-sm" style={{marginLeft:8}} onClick={() => setSelectedRegion(null)}>Clear filter</button>
              )}
            </div>
            {regionData.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={regionData} dataKey="value" nameKey="name"
                    cx="50%" cy="50%" outerRadius={80} innerRadius={36}
                    paddingAngle={3}
                    isAnimationActive={true} animationDuration={400}
                    label={({ name, percent }) => `${name} ${(percent*100).toFixed(0)}%`}
                    labelLine={true}
                    onClick={(_, index) => { const name = regionData[index]?.name; setSelectedRegion(prev => prev === name ? null : name); }}>
                    {regionData.map((entry, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]}
                        stroke={selectedRegion === entry.name ? '#292974' : 'none'}
                        strokeWidth={selectedRegion === entry.name ? 3 : 0} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value, name) => [`${value} (${((value / regionData.reduce((s,d) => s+d.value,0))*100).toFixed(1)}%)`, name]} />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="rpt-chart-box">
            <div className="rpt-chart-label">
              {`Partners by Status${selectedRegion ? ` — ${selectedRegion}` : ''}`}
            </div>
            {statusData.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={statusData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis dataKey="name" type="category" tick={{ fontSize: 12 }} width={70} />
                  <Tooltip formatter={(value, name) => [value, name === 'value' ? 'Count' : name]} />
                  <Bar dataKey="value" radius={[0,6,6,0]} maxBarSize={32} isAnimationActive={true} animationDuration={400}>
                    {statusData.map((s, i) => (
                      <Cell key={i} fill={s.name==='Active'?'#16a34a':s.name==='Pending'?'#d97706':'#dc2626'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Partners by Year filtered list when globalYear is set */}
        {globalYear !== 'All' && (
          <div className="rpt-table-section">
            <div className="rpt-table-label">
              Partners Active in {globalYear}
              {globalPartnersByYearLoad && <span style={{fontSize:12,color:'#9ca3af',marginLeft:8}}>Loading…</span>}
            </div>
            {!globalPartnersByYearLoad && globalPartnersByYear && (
              <div className="table-wrapper" style={{ maxHeight: 320 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Institution</th>
                      <th>Country</th>
                      <th>Region</th>
                      <th>MOU Start</th>
                      <th>MOU Expiry</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {globalPartnersByYear.partners.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center', color: '#6b7280', padding: 20 }}>No partners found for {globalYear}.</td></tr>
                    ) : globalPartnersByYear.partners.map(p => (
                      <tr key={p._id}>
                        <td style={{ fontWeight: 600 }}>{p.institutionName}</td>
                        <td>{p.country}</td>
                        <td>{p.region}</td>
                        <td>{p.dateSigned ? p.dateSigned.slice(0,10) : '—'}</td>
                        <td>{p.expirationDate ? p.expirationDate.slice(0,10) : '—'}</td>
                        <td>
                          <span style={{
                            padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600,
                            background: p.mouStatus === 'Active' ? '#dcfce7' : p.mouStatus === 'Expired' ? '#fee2e2' : '#fef9c3',
                            color:      p.mouStatus === 'Active' ? '#16a34a' : p.mouStatus === 'Expired' ? '#dc2626' : '#a16207',
                          }}>{p.mouStatus}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {(() => {
          const filteredExpired = selectedRegion
            ? (pData?.expiredPartners||[]).filter(p => p.region === selectedRegion)
            : (pData?.expiredPartners||[]);
          if (filteredExpired.length === 0) return null;
          return (
            <div className="rpt-table-section">
              <div className="rpt-table-label" style={{ color: '#dc2626' }}>
                {selectedRegion ? `Filtered by: ${selectedRegion} — ` : ''}
                Expired Partnerships — {filteredExpired.length} record{filteredExpired.length!==1?'s':''}
              </div>
              <div className="table-wrapper" style={{ maxHeight: 220 }}>
                <table>
                  <thead><tr><th>Institution</th><th>Country</th><th>Region</th><th>Expired On</th></tr></thead>
                  <tbody>
                    {filteredExpired.map(p => (
                      <tr key={p._id}>
                        <td style={{ fontWeight: 600 }}>{p.institutionName}</td>
                        <td>{p.country}</td>
                        <td>{p.region}</td>
                        <td style={{ color: '#dc2626' }}>{p.expirationDate?.slice(0,10)||'—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}
          </>
        )}
      </div>
    ),

    // Applicants
    applicants: (
      <div className="rpt-panel" id="rpt-panel-applicants">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">Participants & Global Mobility</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button className="btn btn-outline btn-sm" onClick={() => downloadCSV('reports/export/applicants','applicants.csv')}>
              <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
            </button>
            <button className="btn btn-outline btn-sm" disabled={tabPdfLoading === 'applicants'} onClick={() => exportTabPDF('applicants', 'Participants', 'rpt-panel-applicants')}>
              <PrintOutlinedIcon sx={{ fontSize: 13 }} /> {tabPdfLoading === 'applicants' ? 'Generating…' : 'Export PDF'}
            </button>
          </div>
        </div>

        {participantsLoad ? (
          <div className="rpt-loading">Loading…</div>
        ) : (
          <>
        <div className="rpt-tiles">
          <Tile label="Outbound"         value={partData?.outbound}        color="#292974" />
          <Tile label="Inbound"          value={partData?.inbound}         color="#16a34a" />
          <Tile label="Faculty (IZN)"    value={partData?.faculty}         color="#7c3aed" />
          <Tile label="Foreign Visitors" value={partData?.foreignVisitors} color="#0891b2" />
          <Tile label="Award Qualifiers" value={partData?.awardQualifiers} color="#d97706" />
        </div>

        {partData?.awardQualifiers > 0 && (
          <div className="rpt-callout">
            <EmojiEventsOutlinedIcon sx={{ fontSize: 18, color: '#d97706' }} />
            <span><strong>{partData.awardQualifiers}</strong> participant{partData.awardQualifiers!==1?'s':''} qualified for the Global Mobility Award</span>
          </div>
        )}

        <div className="rpt-charts-row">
          <div className="rpt-chart-box">
            <div className="rpt-chart-label">By Mobility Type</div>
            {mobilityData.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={mobilityData} margin={{ bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip formatter={(value, name) => [value, name === 'count' ? 'Count' : name]} />
                  <Bar dataKey="count" radius={[6,6,0,0]} maxBarSize={40} isAnimationActive={true} animationDuration={400}
                    onClick={(data) => { setSelectedMobility(prev => prev === data.name ? null : data.name); }}>
                    {mobilityData.map((entry, i) => {
                      const mobilityColorMap = {
                        'Outbound': '#292974',
                        'Inbound':  '#16a34a',
                        'Faculty':  '#7c3aed',
                        'Visitors': '#0891b2',
                      };
                      return <Cell key={i} fill={mobilityColorMap[entry.name] || COLORS[i % COLORS.length]}
                        opacity={selectedMobility && selectedMobility !== entry.name ? 0.4 : 1} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
            {selectedMobility && (
              <div style={{fontSize:12,color:'#6b7280',marginTop:4}}>
                Filtered by mobility type: <strong>{selectedMobility}</strong>{' '}
                <button className="btn btn-outline btn-sm" onClick={() => setSelectedMobility(null)}>Clear</button>
              </div>
            )}
          </div>

          <div className="rpt-chart-box">
            <div className="rpt-chart-label">Top Activity / Programs</div>
            {programData.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={programData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis dataKey="name" type="category" tick={{ fontSize: 10 }} width={130} />
                  <Tooltip formatter={(value, name) => [value, name === 'count' ? 'Count' : name]} />
                  <Bar dataKey="count" fill="#292974" radius={[0,6,6,0]} maxBarSize={20} isAnimationActive={true} animationDuration={400} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Per Institution Table */}
        <div className="rpt-table-section">
          <div className="rpt-panel-header" style={{ marginBottom: 8 }}>
            <span className="rpt-table-label">Per Institution</span>
            <button className="btn btn-outline btn-sm" onClick={() => {
              const rows = [
                ['Institution','Students','Faculty','Visitors','Total'],
                ...(instData || []).map(r => [r.institutionName, r.students, r.faculty, r.visitors, r.total]),
              ];
              const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
              const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
              a.download = 'participants-by-institution.csv'; a.click();
            }}>
              <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
            </button>
          </div>
          {instLoad ? (
            <div className="rpt-loading">Loading…</div>
          ) : (
            <div className="table-wrapper" style={{ maxHeight: 320 }}>
              <table>
                <thead>
                  <tr>
                    <th>Institution</th>
                    <th>Students</th>
                    <th>Faculty</th>
                    <th>Visitors</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(!instData || instData.length === 0) ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', color: '#9ca3af', padding: 20 }}>No data</td></tr>
                  ) : instData.map((row, i) => (
                    <tr key={i}>
                      <td style={{ fontWeight: 600 }}>{row.institutionName}</td>
                      <td>{row.students}</td>
                      <td>{row.faculty}</td>
                      <td>{row.visitors}</td>
                      <td style={{ fontWeight: 700 }}>{row.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
          </>
        )}
      </div>
    ),

    // Events
    events: (
      <div className="rpt-panel" id="rpt-panel-events">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">Events</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button className="btn btn-outline btn-sm" onClick={() => downloadCSV('reports/export/events','events.csv')}>
              <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
            </button>
            <button className="btn btn-outline btn-sm" disabled={tabPdfLoading === 'events'} onClick={() => exportTabPDF('events', 'Events', 'rpt-panel-events')}>
              <PrintOutlinedIcon sx={{ fontSize: 13 }} /> {tabPdfLoading === 'events' ? 'Generating…' : 'Export PDF'}
            </button>
          </div>
        </div>

        {/* Overall stat tiles (always from summary) */}
        <div className="rpt-tiles">
          <Tile label="Total Events"    value={data?.totalEvents}     color="#292974" />
          <Tile label="Upcoming"        value={data?.upcomingEvents}  color="#d97706" />
          <Tile label="Ongoing"         value={data?.ongoingEvents}   color="#16a34a" />
          <Tile label="Completed"       value={data?.completedEvents} color="#6b7280" />
        </div>

        {/* Events by Status chart — overall */}
        <div className="rpt-charts-row">
          <div className="rpt-chart-box">
            <div className="rpt-chart-label">Events by Status (All Years)</div>
            {eventStatusData.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={eventStatusData} margin={{ bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6,6,0,0]} maxBarSize={40} isAnimationActive={true} animationDuration={400}>
                    {eventStatusData.map((e, i) => (
                      <Cell key={i} fill={
                        e.name==='Upcoming'?'#292974':e.name==='Ongoing'?'#16a34a':e.name==='Completed'?'#9ca3af':'#dc2626'
                      } />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Events per school year bar chart */}
          {(eventsByYear?.summary || []).length > 0 && (
            <div className="rpt-chart-box">
              <div className="rpt-chart-label">Events per School Year</div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={eventsByYear.summary} margin={{ bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                  <XAxis dataKey="schoolYear" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="completed" name="Completed" stackId="a" fill="#9ca3af" radius={[0,0,0,0]} isAnimationActive={true} animationDuration={400} />
                  <Bar dataKey="ongoing"   name="Ongoing"   stackId="a" fill="#16a34a" isAnimationActive={true} animationDuration={400} />
                  <Bar dataKey="upcoming"  name="Upcoming"  stackId="a" fill="#292974" isAnimationActive={true} animationDuration={400} />
                  <Bar dataKey="cancelled" name="Cancelled" stackId="a" fill="#dc2626" radius={[6,6,0,0]} isAnimationActive={true} animationDuration={400} />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Filtered event list by school year */}
        <div className="rpt-table-section">
          <div className="rpt-table-label">
            {eventsYear === 'All'
              ? `All Events (${eventsByYear?.total ?? 0})`
              : `Events for SY ${eventsYear} (${eventsByYear?.total ?? 0})`}
          </div>

          {eventsByYearLoad ? (
            <div style={{ padding: '12px 0' }}>
              <Skeleton height={13} width="40%" style={{ marginBottom: 8 }} />
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} height={13} width={i % 2 === 0 ? '100%' : '80%'} style={{ marginBottom: 6 }} />
              ))}
            </div>
          ) : (eventsByYear?.events || []).length === 0 ? (
            <div className="rpt-empty">No events found{eventsYear !== 'All' ? ` for SY ${eventsYear}` : ''}.</div>
          ) : (
            <div className="table-wrapper" style={{ maxHeight: 340 }}>
              <table>
                <thead>
                  <tr>
                    <th>Event Name</th>
                    <th>School Year</th>
                    <th>Start Date</th>
                    <th>End Date</th>
                    <th>Venue</th>
                    <th>Collaborators</th>
                    <th>Participants</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(eventsByYear?.events || []).map(e => (
                    <tr key={e._id}>
                      <td style={{ fontWeight: 600 }}>{e.eventName}</td>
                      <td>
                        <span style={{ fontSize: 11, fontWeight: 600, background: '#eeeef8', color: '#292974', padding: '2px 8px', borderRadius: 8 }}>
                          {e.schoolYear || '—'}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', color: '#6b7280' }}>{fmt(e.startDate)}</td>
                      <td style={{ whiteSpace: 'nowrap', color: '#6b7280' }}>{fmt(e.endDate)}</td>
                      <td>{e.venue || '—'}</td>
                      <td style={{ fontSize: 12 }}>{(e.collaborators || []).length || '—'}</td>
                      <td style={{ fontSize: 12 }}>{(e.participants  || []).length || '—'}</td>
                      <td>
                        <span style={{
                          fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 8,
                          background: e.status==='Upcoming'?'#d1d5e8':e.status==='Ongoing'?'#dcfce7':e.status==='Completed'?'#f3f4f6':'#fee2e2',
                          color:      e.status==='Upcoming'?'#292974':e.status==='Ongoing'?'#16a34a':e.status==='Completed'?'#6b7280':'#dc2626',
                        }}>{e.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    ),

    // Memberships
    memberships: (
      <div className="rpt-panel" id="rpt-panel-memberships">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">Memberships</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{fontSize:12,color:'#9ca3af'}}>{globalYear !== 'All' ? 'Note: Memberships shown for all years (no school year field on memberships)' : ''}</span>
            <button className="btn btn-outline btn-sm" onClick={() => downloadCSV('reports/export/memberships','memberships.csv')}>
              <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
            </button>
            <button className="btn btn-outline btn-sm" disabled={tabPdfLoading === 'memberships'} onClick={() => exportTabPDF('memberships', 'Memberships', 'rpt-panel-memberships')}>
              <PrintOutlinedIcon sx={{ fontSize: 13 }} /> {tabPdfLoading === 'memberships' ? 'Generating…' : 'Export PDF'}
            </button>
          </div>
        </div>

        <div className="rpt-tiles">
          <Tile label="Total Memberships"  value={data?.totalMemberships}  color="#292974" />
          <Tile label="Active"             value={data?.activeMemberships} color="#16a34a" />
          <Tile label="Expiring (90 days)" value={(data?.expiringMemberships||[]).length} color="#d97706" />
        </div>

        <div className="rpt-charts-row">
          <div className="rpt-chart-box">
            <div className="rpt-chart-label">By Organization Type</div>
            {memberTypeData.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={memberTypeData} dataKey="value" nameKey="name"
                    cx="50%" cy="50%" outerRadius={80} innerRadius={36} paddingAngle={3}
                    isAnimationActive={true} animationDuration={400}>
                    {memberTypeData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(value, name) => [`${value} (${((value / memberTypeData.reduce((s,d) => s+d.value,0))*100).toFixed(1)}%)`, name]} />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          {(data?.expiringMemberships||[]).length > 0 && (
            <div className="rpt-chart-box" style={{ flex: '1.3' }}>
              <div className="rpt-chart-label" style={{ color: '#d97706' }}>Expiring Soon</div>
              <div className="table-wrapper" style={{ maxHeight: 220 }}>
                <table>
                  <thead><tr><th>Organization</th><th>Expiry</th><th>Status</th></tr></thead>
                  <tbody>
                    {data.expiringMemberships.map(m => (
                      <tr key={m._id}>
                        <td style={{ fontWeight: 500 }}>{m.organizationName}{m.acronym?` (${m.acronym})`:''}</td>
                        <td style={{ color: '#d97706', fontWeight: 600, whiteSpace: 'nowrap' }}>{fmt(m.expiryDate)}</td>
                        <td><span style={{ fontSize: 11, fontWeight: 600, padding: '2px 7px', borderRadius: 8, background: '#fef9c3', color: '#a16207' }}>{m.membershipStatus}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    ),

    // Ranking
    ranking: (
      <div className="rpt-panel">
        {globalYear !== 'All' && (
          <div style={{padding:'8px 16px',background:'#f8f9ff',borderRadius:8,marginBottom:12,fontSize:12,color:'#6b7280',border:'1px solid #e5e7eb'}}>
            Ranking and Insights always show all-time data regardless of the year filter.
          </div>
        )}
        <Ranking embedded={true} />
      </div>
    ),

    // Insights — Decision Support
    insights: (
      <div className="rpt-panel">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">
            <AutoAwesomeOutlinedIcon sx={{ fontSize: 16, verticalAlign: 'middle', marginRight: '6px', color: '#292974' }} />
            Decision Insights
          </span>
          <span style={{ fontSize: 11, color: '#9ca3af', marginLeft: 8 }}>
            Rule-based analysis of current internationalization data
          </span>
          <button className="btn btn-outline btn-sm" style={{ marginLeft: 'auto' }} onClick={() => {
            const insights = generateInsights(data, trend)
              .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
            const rows = [
              ['Severity','Area','Finding','Recommended Action'],
              ...insights.map(i => [SEVERITY_META[i.severity].label, i.area, i.finding, i.action]),
            ];
            const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
            const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
            a.download = 'decision-insights.csv'; a.click();
          }}>
            <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
          </button>
        </div>

        {(loading || trendLoad) ? (
          <div className="rpt-loading">Analyzing data…</div>
        ) : (
          <div className="rpt-insights-list">
            {globalYear !== 'All' && (
              <div style={{padding:'8px 16px',background:'#f8f9ff',borderRadius:8,marginBottom:12,fontSize:12,color:'#6b7280',border:'1px solid #e5e7eb'}}>
                Ranking and Insights always show all-time data regardless of the year filter.
              </div>
            )}
            {generateInsights(data, trend)
              .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
              .map((ins, i) => {
              const meta = SEVERITY_META[ins.severity];
              return (
                <div key={i} className="rpt-insight-row" style={{ borderLeftColor: meta.badge, background: meta.bg }}>
                  <div className="rpt-insight-top">
                    <span className="rpt-insight-badge" style={{ background: meta.badge }}>{meta.label}</span>
                    <span className="rpt-insight-area">{ins.area}</span>
                  </div>
                  <div className="rpt-insight-finding">{ins.finding}</div>
                  <div className="rpt-insight-action">
                    <span className="rpt-insight-action-label">Recommended Action: </span>
                    {ins.action}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    ),
  };

  // ── PDF generation ──────────────────────────────────────────────────────────
  const [pdfBtnLabel, setPdfBtnLabel] = useState('Print / Save PDF');
  const [tabPdfLoading, setTabPdfLoading] = useState(''); // key of tab currently generating

  // Wait for a panel to fully render: no loading spinners and charts settled
  const waitForRender = async (panelEl, ms = 1800) => {
    // First fixed wait for React state to flush
    await new Promise(r => setTimeout(r, 400));
    // Then poll until no loading text visible or max wait elapsed
    const start = Date.now();
    while (Date.now() - start < ms) {
      const loadingEl = panelEl.querySelector('.rpt-loading');
      if (!loadingEl) break;
      await new Promise(r => setTimeout(r, 150));
    }
    // Final settle wait for chart animations (Recharts default 400ms)
    await new Promise(r => setTimeout(r, 600));
  };

  // Capture a single panel as a jsPDF page
  const capturePanelToPDF = async (pdf, html2canvas, panelId, panelName, pageNum, totalPages, addFooterFn) => {
    const A4_W_MM  = 210;
    const MARGIN   = 15;
    const CONTENT_W = A4_W_MM - MARGIN * 2;

    const panelEl = document.getElementById(panelId);
    if (!panelEl) return;

    const imgCanvas = await html2canvas(panelEl, {
      scale: 2,
      useCORS: true,
      logging: false,
      allowTaint: false,
      backgroundColor: '#ffffff',
    });

    pdf.addPage();

    // Section header
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.setTextColor(41, 41, 116);
    pdf.text(panelName, MARGIN, 15);
    pdf.setDrawColor(41, 41, 116);
    pdf.setLineWidth(0.4);
    pdf.line(MARGIN, 20, A4_W_MM - MARGIN, 20);

    const imgW    = imgCanvas.width;
    const imgH    = imgCanvas.height;
    const pdfImgW = CONTENT_W;
    const pdfImgH = (imgH / imgW) * pdfImgW;
    const maxH    = 255; // mm available below header + above footer

    if (pdfImgH <= maxH) {
      pdf.addImage(imgCanvas.toDataURL('image/png'), 'PNG', MARGIN, 24, pdfImgW, pdfImgH);
    } else {
      // Split across pages
      const pxPerMm  = imgW / pdfImgW;
      const pxPerPage = maxH * pxPerMm;
      let yPx = 0;
      let isFirstSlice = true;
      let pg = pageNum;
      while (yPx < imgH) {
        const sliceH    = Math.min(pxPerPage, imgH - yPx);
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width  = imgW;
        sliceCanvas.height = sliceH;
        sliceCanvas.getContext('2d').drawImage(imgCanvas, 0, -yPx);
        const sliceMmH = (sliceH / imgW) * pdfImgW;
        if (!isFirstSlice) { pdf.addPage(); pg++; }
        pdf.addImage(sliceCanvas.toDataURL('image/png'), 'PNG', MARGIN, isFirstSlice ? 24 : MARGIN, pdfImgW, sliceMmH);
        addFooterFn(pg, totalPages);
        yPx += sliceH;
        isFirstSlice = false;
      }
      return;
    }
    addFooterFn(pageNum, totalPages);
  };

  // Build a cover page and return helpers
  const buildCoverPage = async (pdf, syLabel) => {
    const A4_W_MM = 210;
    const MARGIN  = 15;
    const centerX = A4_W_MM / 2;

    const addFooter = (pageNum, totalPages) => {
      pdf.setDrawColor(200, 200, 200);
      pdf.setLineWidth(0.3);
      pdf.line(MARGIN, 285, A4_W_MM - MARGIN, 285);
      pdf.setFontSize(8);
      pdf.setTextColor(136, 136, 136);
      pdf.setFont('helvetica', 'normal');
      pdf.text('SMUnite IZN Data Analytics', MARGIN, 290);
      pdf.text(`Page ${pageNum} of ${totalPages}`, A4_W_MM - MARGIN, 290, { align: 'right' });
    };

    try {
      const imgEl = new Image();
      imgEl.crossOrigin = 'anonymous';
      await new Promise((res, rej) => { imgEl.onload = res; imgEl.onerror = rej; imgEl.src = '/SMUnite_Sidebar_Logo.png'; });
      const c = document.createElement('canvas');
      c.width = imgEl.naturalWidth; c.height = imgEl.naturalHeight;
      c.getContext('2d').drawImage(imgEl, 0, 0);
      const logoData = c.toDataURL('image/png');
      const logoW = 60; const logoH = logoW / (imgEl.naturalWidth / imgEl.naturalHeight);
      pdf.addImage(logoData, 'PNG', centerX - logoW / 2, 20, logoW, logoH);
      let y = 20 + logoH + 12;
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(22); pdf.setTextColor(41, 41, 116);
      pdf.text('IZN Data Analytics Report', centerX, y, { align: 'center' });
      y += 10; pdf.setFont('helvetica', 'normal'); pdf.setFontSize(12);
      pdf.text("Saint Mary's University — Office of Internationalization & Linkages", centerX, y, { align: 'center' });
      y += 10; pdf.setFontSize(10); pdf.setTextColor(85, 85, 85);
      pdf.text(new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: '2-digit' }), centerX, y, { align: 'center' });
      y += 6; pdf.text(`School Year: ${syLabel}`, centerX, y, { align: 'center' });
    } catch (_) {
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(22); pdf.setTextColor(41, 41, 116);
      pdf.text('IZN Data Analytics Report', centerX, 50, { align: 'center' });
    }
    return addFooter;
  };

  // Export a single tab as PDF
  const exportTabPDF = async (tabKey, tabName, panelId) => {
    setTabPdfLoading(tabKey);
    try {
      const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'), import('html2canvas')
      ]);
      const prevTab = tab;
      if (tab !== tabKey) { setTab(tabKey); }
      const panelEl = document.getElementById(panelId);
      if (panelEl) await waitForRender(panelEl);

      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const syLabel = globalYear !== 'All' ? globalYear : 'All Years';
      const addFooter = await buildCoverPage(pdf, syLabel);
      addFooter(1, 2);
      await capturePanelToPDF(pdf, html2canvas, panelId, tabName.toUpperCase(), 2, 2, addFooter);

      const dateTag = new Date().toISOString().slice(0, 10);
      const syTag   = globalYear !== 'All' ? globalYear.replace('/', '-') : 'all';
      pdf.save(`SMUnite-${tabName}-${syTag}-${dateTag}.pdf`);
      if (tab !== prevTab) setTab(prevTab);
    } catch (err) {
      console.error('Tab PDF error:', err);
      window.print();
    } finally {
      setTabPdfLoading('');
    }
  };

  const generatePDF = async () => {
    setPdfBtnLabel('Generating PDF…');
    try {
      const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'), import('html2canvas')
      ]);
      const A4_W_MM = 210;
      const A4_H_MM = 297;
      const MARGIN  = 15;
      const CONTENT_W = A4_W_MM - MARGIN * 2; // 180mm

      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

      // Helper: add footer to current page
      const addFooter = (pageNum, totalPages) => {
        pdf.setDrawColor(200, 200, 200);
        pdf.setLineWidth(0.3);
        pdf.line(MARGIN, 285, A4_W_MM - MARGIN, 285);
        pdf.setFontSize(8);
        pdf.setTextColor(136, 136, 136);
        pdf.setFont('helvetica', 'normal');
        pdf.text('SMUnite IZN Data Analytics', MARGIN, 290);
        pdf.text(`Page ${pageNum} of ${totalPages}`, A4_W_MM - MARGIN, 290, { align: 'right' });
      };

      // ── Cover page ───────────────────────────────────────────────────────────
      const centerX = A4_W_MM / 2;

      // Load logo
      try {
        const logoUrl = '/SMUnite_Sidebar_Logo.png';
        const imgEl = new Image();
        imgEl.crossOrigin = 'anonymous';
        await new Promise((resolve, reject) => {
          imgEl.onload = resolve;
          imgEl.onerror = reject;
          imgEl.src = logoUrl;
        });
        const canvas = document.createElement('canvas');
        canvas.width  = imgEl.naturalWidth;
        canvas.height = imgEl.naturalHeight;
        canvas.getContext('2d').drawImage(imgEl, 0, 0);
        const logoData = canvas.toDataURL('image/png');

        const logoMaxW = 60; // mm
        const aspect   = imgEl.naturalWidth / imgEl.naturalHeight;
        const logoW    = logoMaxW;
        const logoH    = logoW / aspect;
        const logoX    = centerX - logoW / 2;
        pdf.addImage(logoData, 'PNG', logoX, 20, logoW, logoH);

        // Position text below logo
        let textY = 20 + logoH + 12;
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(22);
        pdf.setTextColor(41, 41, 116); // #292974
        pdf.text('IZN Data Analytics Report', centerX, textY, { align: 'center' });

        textY += 10;
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(12);
        pdf.setTextColor(41, 41, 116);
        pdf.text('Saint Mary\'s University — Office of Internationalization & Linkages', centerX, textY, { align: 'center' });

        const now    = new Date();
        const dateStr = now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: '2-digit' });
        const syLabel = globalYear !== 'All' ? globalYear : 'All Years';

        textY += 10;
        pdf.setFontSize(10);
        pdf.setTextColor(85, 85, 85);
        pdf.text(dateStr, centerX, textY, { align: 'center' });

        textY += 6;
        pdf.text(`School Year: ${syLabel}`, centerX, textY, { align: 'center' });
      } catch (_logoErr) {
        // Logo failed to load — just draw text cover
        let textY = 40;
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(22);
        pdf.setTextColor(41, 41, 116);
        pdf.text('IZN Data Analytics Report', centerX, textY, { align: 'center' });

        textY += 10;
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(12);
        pdf.setTextColor(41, 41, 116);
        pdf.text('Saint Mary\'s University — Office of Internationalization & Linkages', centerX, textY, { align: 'center' });

        const now    = new Date();
        const dateStr = now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: '2-digit' });
        const syLabel = globalYear !== 'All' ? globalYear : 'All Years';

        textY += 10;
        pdf.setFontSize(10);
        pdf.setTextColor(85, 85, 85);
        pdf.text(dateStr, centerX, textY, { align: 'center' });

        textY += 6;
        pdf.text(`School Year: ${syLabel}`, centerX, textY, { align: 'center' });
      }

      const PANEL_IDS   = ['rpt-panel-trend', 'rpt-panel-partners', 'rpt-panel-applicants', 'rpt-panel-events', 'rpt-panel-memberships'];
      const PANEL_NAMES = ['PARTICIPATION TREND', 'PARTNERS', 'PARTICIPANTS', 'EVENTS', 'MEMBERSHIPS'];
      const totalPages  = 1 + PANEL_IDS.length + 2; // cover + 5 panels + ranking + insights

      let currentPage = 1;

      // Cover page footer (page 1)
      addFooter(currentPage, totalPages);

      // Remember previously active tab
      const prevTab = tab;

      // ── Canvas tab sections ────────────────────────────────────────────────
      for (let i = 0; i < PANEL_IDS.length; i++) {
        const panelId   = PANEL_IDS[i];
        const panelName = PANEL_NAMES[i];

        const tabKeyMap = {
          'rpt-panel-trend':        'trend',
          'rpt-panel-partners':     'partners',
          'rpt-panel-applicants':   'applicants',
          'rpt-panel-events':       'events',
          'rpt-panel-memberships':  'memberships',
        };
        const targetTabKey = tabKeyMap[panelId];

        // Switch to tab if not currently visible
        let switched = false;
        if (tab !== targetTabKey) {
          setTab(targetTabKey);
          switched = true;
        }

        const panelEl = document.getElementById(panelId);
        if (panelEl) await waitForRender(panelEl);

        if (!panelEl) {
          currentPage++;
          pdf.addPage();
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(14);
          pdf.setTextColor(41, 41, 116);
          pdf.text(panelName, MARGIN, 15);
          pdf.setDrawColor(41, 41, 116);
          pdf.setLineWidth(0.4);
          pdf.line(MARGIN, 22, A4_W_MM - MARGIN, 22);
          pdf.setFont('helvetica', 'italic');
          pdf.setFontSize(11);
          pdf.setTextColor(136, 136, 136);
          pdf.text('Panel data not available.', centerX, 50, { align: 'center' });
          addFooter(currentPage, totalPages);
          if (switched) setTab(prevTab);
          continue;
        }

        const imgCanvas = await html2canvas(panelEl, { scale: 2, useCORS: true, logging: false, allowTaint: false, backgroundColor: '#ffffff' });

        if (switched) setTab(prevTab);

        currentPage++;
        pdf.addPage();

        // Section header
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(14);
        pdf.setTextColor(41, 41, 116);
        pdf.text(panelName, MARGIN, 15);

        // Divider line
        pdf.setDrawColor(41, 41, 116);
        pdf.setLineWidth(0.4);
        pdf.line(MARGIN, 22, A4_W_MM - MARGIN, 22);

        // Embed image
        const imgData   = imgCanvas.toDataURL('image/png');
        const imgAspect = imgCanvas.width / imgCanvas.height;
        const imgW      = CONTENT_W;
        const imgH      = imgW / imgAspect;

        const startY = 25;
        const maxH   = 285 - startY - 8; // leave room for footer

        if (imgH <= maxH) {
          pdf.addImage(imgData, 'PNG', MARGIN, startY, imgW, imgH);
          addFooter(currentPage, totalPages);
        } else {
          // Split across pages using sliced canvases
          const scale      = imgW / imgCanvas.width; // mm per pixel
          const slicePixH  = Math.floor(maxH / scale);

          let pixelOffset = 0;
          let firstSlice  = true;

          while (pixelOffset < imgCanvas.height) {
            const remaining  = imgCanvas.height - pixelOffset;
            const thisSliceH = Math.min(slicePixH, remaining);

            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width  = imgCanvas.width;
            sliceCanvas.height = thisSliceH;
            sliceCanvas.getContext('2d').drawImage(
              imgCanvas,
              0, pixelOffset, imgCanvas.width, thisSliceH,
              0, 0,           imgCanvas.width, thisSliceH
            );

            const sliceData = sliceCanvas.toDataURL('image/png');
            const sliceMMH  = thisSliceH * scale;
            const yPos      = firstSlice ? startY : 15;

            if (!firstSlice) {
              currentPage++;
              pdf.addPage();
            }

            pdf.addImage(sliceData, 'PNG', MARGIN, yPos, imgW, sliceMMH);
            addFooter(currentPage, totalPages);

            firstSlice = false;
            pixelOffset += thisSliceH;
          }
        }
      }

      // ── Ranking note page ────────────────────────────────────────────────────
      currentPage++;
      pdf.addPage();
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(14);
      pdf.setTextColor(41, 41, 116);
      pdf.text('RANKING', MARGIN, 15);
      pdf.setDrawColor(41, 41, 116);
      pdf.setLineWidth(0.4);
      pdf.line(MARGIN, 22, A4_W_MM - MARGIN, 22);
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(11);
      pdf.setTextColor(136, 136, 136);
      pdf.text('See dashboard for interactive view', centerX, 50, { align: 'center' });
      addFooter(currentPage, totalPages);

      // ── Insights note page ───────────────────────────────────────────────────
      currentPage++;
      pdf.addPage();
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(14);
      pdf.setTextColor(41, 41, 116);
      pdf.text('INSIGHTS', MARGIN, 15);
      pdf.setDrawColor(41, 41, 116);
      pdf.setLineWidth(0.4);
      pdf.line(MARGIN, 22, A4_W_MM - MARGIN, 22);
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(11);
      pdf.setTextColor(136, 136, 136);
      pdf.text('See dashboard for interactive view', centerX, 50, { align: 'center' });
      addFooter(currentPage, totalPages);

      // ── Save ─────────────────────────────────────────────────────────────────
      const sySlug   = (globalYear !== 'All' ? globalYear : 'All-Years').replace(/[\s/\\]/g, '-');
      const today    = new Date();
      const dateSlug = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
      pdf.save(`SMUnite-IZN-Report-${sySlug}-${dateSlug}.pdf`);

    } catch (err) {
      console.error('PDF generation failed, falling back to window.print():', err);
      window.print();
    } finally {
      setPdfBtnLabel('Print / Save PDF');
    }
  };

  return (
    <div className="rpt-page">

      {/* Global school year filter */}
      <div className="rpt-global-filter">
        <label style={{fontWeight:600,fontSize:13,color:'#292974',marginRight:8}}>School Year:</label>
        <select className="rpt-year-select" value={globalYear} onChange={e => setGlobalYear(e.target.value)}>
          <option value="All">All Years</option>
          {globalYearOptions.map(sy => <option key={sy} value={sy}>{sy}</option>)}
        </select>
        {globalYear !== 'All' && (
          <span style={{marginLeft:8,fontSize:12,color:'#6b7280'}}>Filtering all tabs by {globalYear}</span>
        )}
      </div>

      {/* Tab bar + Print button */}
      <div className="rpt-tabbar">
        {TABS.map(({ key, label, Icon }) => (
          <button
            key={key}
            className={`rpt-tab${tab === key ? ' active' : ''}`}
            onClick={() => setTab(key)}
          >
            <Icon sx={{ fontSize: 15 }} />
            {label}
          </button>
        ))}
        <div className="rpt-tabbar-spacer" />
        <button className="btn btn-outline btn-sm rpt-print-btn" onClick={generatePDF} disabled={pdfBtnLabel !== 'Print / Save PDF'}>
          <PrintOutlinedIcon sx={{ fontSize: 14 }} /> {pdfBtnLabel}
        </button>
      </div>

      {/* Content area */}
      <div className="rpt-body">
        {loading ? (
          <div className="rpt-loading">Loading report data…</div>
        ) : (
          panels[tab]
        )}
      </div>

    </div>
  );
}
