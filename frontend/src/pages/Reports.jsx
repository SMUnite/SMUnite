import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import {
  BarChart, Bar, PieChart, Pie, Cell,
  LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  ReferenceLine,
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
import './Reports.css';

// ── Palette ───────────────────────────────────────────────────────────────
const COLORS = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2'];

const fmt = (d) =>
  d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

// ── Authenticated CSV download ────────────────────────────────────────────
const downloadCSV = async (endpoint, filename) => {
  try {
    const stored = localStorage.getItem('smunite_user') || sessionStorage.getItem('smunite_user');
    const token  = JSON.parse(stored || 'null')?.token;
    const base   = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    const res    = await fetch(`${base}/api/${endpoint}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error(err);
    alert('Export failed. Please try again.');
  }
};

// ── Stat tile ─────────────────────────────────────────────────────────────
const Tile = ({ label, value, color = '#2563eb' }) => (
  <div className="rpt-tile" style={{ borderTopColor: color }}>
    <div className="rpt-tile-value" style={{ color }}>{value ?? '—'}</div>
    <div className="rpt-tile-label">{label}</div>
  </div>
);

// ── Empty chart placeholder ───────────────────────────────────────────────
const Empty = () => (
  <div className="rpt-empty">No data available yet</div>
);

// ── Tab definitions ───────────────────────────────────────────────────────
const TABS = [
  { key: 'trend',       label: 'Enrollment Trend', Icon: TrendingUpOutlinedIcon },
  { key: 'partners',    label: 'Partners',          Icon: HandshakeOutlinedIcon },
  { key: 'applicants',  label: 'Participants',       Icon: PeopleOutlinedIcon },
  { key: 'events',      label: 'Events',            Icon: EventOutlinedIcon },
  { key: 'memberships', label: 'Memberships',       Icon: CardMembershipOutlinedIcon },
  { key: 'ched',        label: 'CHED',              Icon: FactCheckOutlinedIcon },
];

// ── Component ─────────────────────────────────────────────────────────────
export default function Reports() {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab,     setTab]     = useState('trend');
  const [trend,      setTrend]      = useState([]);
  const [trendLoad,  setTrendLoad]  = useState(true);

  // ── Events by school year ──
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

  useEffect(() => {
    api.get('/reports/summary')
      .then(r => setData(r.data))
      .catch(console.error)
      .finally(() => setLoading(false));
    api.get('/reports/enrollment-trend')
      .then(r => setTrend(r.data))
      .catch(console.error)
      .finally(() => setTrendLoad(false));
  }, []);

  // Fetch events-by-year whenever the events tab is active or school year changes
  useEffect(() => {
    if (tab === 'events') fetchEventsByYear(eventsYear);
  }, [tab, eventsYear]);

  // ── Derived chart datasets ──
  const regionData     = (data?.partnersByRegion    || []).map(r => ({ name: r._id,  value: r.count }));
  const statusData     = (data?.partnersByStatus    || []).map(s => ({ name: s._id,  value: s.count }));
  const mobilityData   = (data?.applicantsByMobility|| []).map(m => ({
    name: m._id === 'Outbound Filipino Students' ? 'Outbound'
        : m._id === 'Inbound Foreign Students'   ? 'Inbound'
        : m._id === 'IZN Involvement of Faculty' ? 'Faculty'
        : m._id === 'Foreign Visitors'           ? 'Visitors' : (m._id || 'Other'),
    count: m.count,
  }));
  const programData    = (data?.applicantsByProgram  || []).slice(0,8).map(p => ({
    name:  ((p._id || 'Other').length > 22 ? (p._id || 'Other').slice(0,20)+'…' : (p._id || 'Other')),
    count: p.count,
  }));
  const eventStatusData  = (data?.eventsByStatus     || []).map(e => ({ name: e._id,  count: e.count }));
  const memberTypeData   = (data?.membershipsByType  || []).map(m => ({ name: m._id,  value: m.count }));
  const chedTypeData     = (data?.chedByType         || []).map(c => ({ name: c._id,  count: c.count }));
  const chedStatusData   = (data?.chedByStatus       || []).map(c => ({ name: c._id,  value: c.count }));

  // ── Trend tooltip ──────────────────────────────────────────────────────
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

  // ── Tab panels ────────────────────────────────────────────────────────
  const panels = {

    // ── ENROLLMENT TREND ─────────────────────────────────────────────────
    trend: (
      <div className="rpt-panel">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">Enrollment Trend by School Year</span>
        </div>

        {trendLoad ? (
          <div className="rpt-loading" style={{ padding: '40px 0' }}>Loading trend data…</div>
        ) : trend.length === 0 ? (
          <div className="rpt-chart-box" style={{ minHeight: 260 }}>
            <div className="rpt-empty" style={{ minHeight: 200 }}>
              No participants with a School Year value found. Add a School Year when recording participants to see the trend.
            </div>
          </div>
        ) : (
          <>
            {/* ── YoY change cards — only shown when 2+ years exist ── */}
            {trend.length >= 2 && (
              <div className="rpt-trend-changes">
                {trend.slice(1).map(row => {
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
                })}
              </div>
            )}

            {/* ── Main line chart ── */}
            <div className="rpt-chart-box">
              <div className="rpt-chart-label">Participants per School Year by Mobility Type</div>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={trend} margin={{ top: 8, right: 24, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                  <XAxis dataKey="schoolYear" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip content={<TrendTooltip />} />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                  <ReferenceLine y={0} stroke="#e5e7eb" />
                  <Line type="monotone" dataKey="Outbound" name="Outbound"
                    stroke="#2563eb" strokeWidth={2.5} dot={{ r: 4, fill: '#2563eb' }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="Inbound"  name="Inbound"
                    stroke="#16a34a" strokeWidth={2.5} dot={{ r: 4, fill: '#16a34a' }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="Faculty"  name="Faculty (IZN)"
                    stroke="#7c3aed" strokeWidth={2.5} dot={{ r: 4, fill: '#7c3aed' }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="Visitors" name="Foreign Visitors"
                    stroke="#0891b2" strokeWidth={2.5} dot={{ r: 4, fill: '#0891b2' }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* ── Total enrollment line chart ── */}
            <div className="rpt-chart-box">
              <div className="rpt-chart-label">Total Enrollment per School Year (All Types)</div>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={trend} margin={{ top: 8, right: 24, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                  <XAxis dataKey="schoolYear" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    formatter={(val, name, props) => {
                      const row = trend.find(r => r.schoolYear === props.payload.schoolYear);
                      const pct = row?.pctChange;
                      return [
                        `${val}${pct != null ? `  (${pct > 0 ? '+' : ''}${pct}%)` : ''}`,
                        'Total Participants',
                      ];
                    }}
                  />
                  <Line type="monotone" dataKey="total" name="Total"
                    stroke="#2563eb" strokeWidth={3}
                    dot={({ cx, cy, payload }) => {
                      const pct = payload.pctChange;
                      const fill = pct == null ? '#2563eb' : pct > 0 ? '#16a34a' : pct < 0 ? '#dc2626' : '#6b7280';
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

            {/* ── Data table ── */}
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
                    {trend.map((row, i) => {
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
        )}
      </div>
    ),

    // ── PARTNERS ──────────────────────────────────────────────────────────
    partners: (
      <div className="rpt-panel">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">Partners Overview</span>
          <button className="btn btn-outline btn-sm" onClick={() => downloadCSV('reports/export/partners','partners.csv')}>
            <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
          </button>
        </div>

        <div className="rpt-tiles">
          <Tile label="Total Partners"  value={data?.totalPartners}   color="#2563eb" />
          <Tile label="Active"          value={data?.activePartners}  color="#16a34a" />
          <Tile label="Pending"         value={data?.pendingPartners} color="#d97706" />
          <Tile label="Expired"         value={data?.expiredCount}    color="#dc2626" />
        </div>

        <div className="rpt-charts-row">
          <div className="rpt-chart-box">
            <div className="rpt-chart-label">Partners by Region</div>
            {regionData.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={regionData} dataKey="value" nameKey="name"
                    cx="50%" cy="50%" outerRadius={80} innerRadius={36}
                    paddingAngle={3}
                    label={({ name, percent }) => `${name} ${(percent*100).toFixed(0)}%`}
                    labelLine={true}>
                    {regionData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="rpt-chart-box">
            <div className="rpt-chart-label">Partners by Status</div>
            {statusData.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={statusData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis dataKey="name" type="category" tick={{ fontSize: 12 }} width={70} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[0,6,6,0]} maxBarSize={32}>
                    {statusData.map((s, i) => (
                      <Cell key={i} fill={s.name==='Active'?'#16a34a':s.name==='Pending'?'#d97706':'#dc2626'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {(data?.expiredPartners||[]).length > 0 && (
          <div className="rpt-table-section">
            <div className="rpt-table-label" style={{ color: '#dc2626' }}>
              Expired Partnerships — {data.expiredPartners.length} record{data.expiredPartners.length!==1?'s':''}
            </div>
            <div className="table-wrapper" style={{ maxHeight: 220 }}>
              <table>
                <thead><tr><th>Institution</th><th>Country</th><th>Region</th><th>Expired On</th></tr></thead>
                <tbody>
                  {data.expiredPartners.map(p => (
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
        )}
      </div>
    ),

    // ── APPLICANTS ────────────────────────────────────────────────────────
    applicants: (
      <div className="rpt-panel">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">Participants & Global Mobility</span>
          <button className="btn btn-outline btn-sm" onClick={() => downloadCSV('reports/export/applicants','applicants.csv')}>
            <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
          </button>
        </div>

        <div className="rpt-tiles">
          <Tile label="Outbound"         value={data?.outbound}        color="#2563eb" />
          <Tile label="Inbound"          value={data?.inbound}         color="#16a34a" />
          <Tile label="Faculty (IZN)"    value={data?.faculty}         color="#7c3aed" />
          <Tile label="Foreign Visitors" value={data?.foreignVisitors} color="#0891b2" />
          <Tile label="Award Qualifiers" value={data?.awardQualifiers} color="#d97706" />
        </div>

        {data?.awardQualifiers > 0 && (
          <div className="rpt-callout">
            <EmojiEventsOutlinedIcon sx={{ fontSize: 18, color: '#d97706' }} />
            <span><strong>{data.awardQualifiers}</strong> participant{data.awardQualifiers!==1?'s':''} qualified for the Global Mobility Award</span>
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
                  <Tooltip />
                  <Bar dataKey="count" radius={[6,6,0,0]} maxBarSize={40}>
                    {mobilityData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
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
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563eb" radius={[0,6,6,0]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    ),

    // ── EVENTS ────────────────────────────────────────────────────────────
    events: (
      <div className="rpt-panel">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">Events</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {/* School year filter */}
            <select
              value={eventsYear}
              onChange={e => setEventsYear(e.target.value)}
              style={{ padding: '5px 10px', border: '1px solid #e5e7eb', borderRadius: 6, fontSize: 13, color: '#374151', background: '#fff', outline: 'none' }}
            >
              <option value="All">All School Years</option>
              {(eventsByYear?.schoolYears || []).map(sy => (
                <option key={sy} value={sy}>{sy}</option>
              ))}
            </select>
            <button className="btn btn-outline btn-sm" onClick={() => downloadCSV('reports/export/events','events.csv')}>
              <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
            </button>
          </div>
        </div>

        {/* Overall stat tiles (always from summary) */}
        <div className="rpt-tiles">
          <Tile label="Total Events"    value={data?.totalEvents}     color="#2563eb" />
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
                  <Bar dataKey="count" radius={[6,6,0,0]} maxBarSize={40}>
                    {eventStatusData.map((e, i) => (
                      <Cell key={i} fill={
                        e.name==='Upcoming'?'#2563eb':e.name==='Ongoing'?'#16a34a':e.name==='Completed'?'#9ca3af':'#dc2626'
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
                  <Bar dataKey="completed" name="Completed" stackId="a" fill="#9ca3af" radius={[0,0,0,0]} />
                  <Bar dataKey="ongoing"   name="Ongoing"   stackId="a" fill="#16a34a" />
                  <Bar dataKey="upcoming"  name="Upcoming"  stackId="a" fill="#2563eb" />
                  <Bar dataKey="cancelled" name="Cancelled" stackId="a" fill="#dc2626" radius={[6,6,0,0]} />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* ── Filtered event list by school year ── */}
        <div className="rpt-table-section">
          <div className="rpt-table-label">
            {eventsYear === 'All'
              ? `All Events (${eventsByYear?.total ?? 0})`
              : `Events for SY ${eventsYear} (${eventsByYear?.total ?? 0})`}
          </div>

          {eventsByYearLoad ? (
            <div className="rpt-loading" style={{ padding: '20px 0' }}>Loading…</div>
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
                        <span style={{ fontSize: 11, fontWeight: 600, background: '#eff6ff', color: '#1d4ed8', padding: '2px 8px', borderRadius: 8 }}>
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
                          background: e.status==='Upcoming'?'#dbeafe':e.status==='Ongoing'?'#dcfce7':e.status==='Completed'?'#f3f4f6':'#fee2e2',
                          color:      e.status==='Upcoming'?'#1d4ed8':e.status==='Ongoing'?'#16a34a':e.status==='Completed'?'#6b7280':'#dc2626',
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

    // ── MEMBERSHIPS ───────────────────────────────────────────────────────
    memberships: (
      <div className="rpt-panel">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">Memberships</span>
          <button className="btn btn-outline btn-sm" onClick={() => downloadCSV('reports/export/memberships','memberships.csv')}>
            <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
          </button>
        </div>

        <div className="rpt-tiles">
          <Tile label="Total Memberships"  value={data?.totalMemberships}  color="#2563eb" />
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
                    cx="50%" cy="50%" outerRadius={80} innerRadius={36} paddingAngle={3}>
                    {memberTypeData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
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

    // ── CHED ──────────────────────────────────────────────────────────────
    ched: (
      <div className="rpt-panel">
        <div className="rpt-panel-header">
          <span className="rpt-panel-title">CHED Activities</span>
          <button className="btn btn-outline btn-sm" onClick={() => downloadCSV('reports/export/ched','ched-activities.csv')}>
            <FileDownloadOutlinedIcon sx={{ fontSize: 13 }} /> Export CSV
          </button>
        </div>

        <div className="rpt-tiles">
          <Tile label="Total"      value={data?.totalChed}     color="#2563eb" />
          <Tile label="Pending"    value={data?.pendingChed}   color="#d97706" />
          <Tile label="Submitted"  value={data?.submittedChed} color="#0891b2" />
          <Tile label="Approved"   value={data?.approvedChed}  color="#16a34a" />
        </div>

        <div className="rpt-charts-row">
          <div className="rpt-chart-box">
            <div className="rpt-chart-label">By Activity Type</div>
            {chedTypeData.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chedTypeData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis dataKey="name" type="category" tick={{ fontSize: 10 }} width={140} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563eb" radius={[0,6,6,0]} maxBarSize={22}>
                    {chedTypeData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="rpt-chart-box">
            <div className="rpt-chart-label">By Status</div>
            {chedStatusData.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={chedStatusData} dataKey="value" nameKey="name"
                    cx="50%" cy="50%" outerRadius={80} innerRadius={36} paddingAngle={3}>
                    {chedStatusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    ),
  };

  return (
    <div className="rpt-page">

      {/* ── Top bar ── */}
      <div className="rpt-topbar">
        <div>
          <h2 className="rpt-title">Reports & Analytics</h2>
          <p className="rpt-sub">Live data across all modules. Click a tab to explore.</p>
        </div>
        <button className="btn btn-outline" onClick={() => window.print()}>
          <PrintOutlinedIcon sx={{ fontSize: 14 }} /> Print / Save PDF
        </button>
      </div>

      {/* ── Tab bar ── */}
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
      </div>

      {/* ── Content area ── */}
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
