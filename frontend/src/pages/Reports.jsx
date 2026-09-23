import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar,
} from 'recharts';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import BoltOutlinedIcon from '@mui/icons-material/BoltOutlined';
import SummarizeOutlinedIcon from '@mui/icons-material/SummarizeOutlined';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined';
import './Reports.css';

const TEMPLATES = [
  { name: 'Partnership Summary',  Icon: HandshakeOutlinedIcon, lastGenerated: 'Oct 24, 2024' },
  { name: 'MOU Status Report',    Icon: SummarizeOutlinedIcon, lastGenerated: 'Oct 19, 2024' },
  { name: 'Applicant Pipeline',   Icon: PeopleOutlinedIcon,    lastGenerated: 'Oct 22, 2024' },
  { name: 'Activity Audit',       Icon: VerifiedOutlinedIcon,  lastGenerated: 'Oct 15, 2024' },
  { name: 'Regional Analysis',    Icon: PublicOutlinedIcon,    lastGenerated: 'Oct 12, 2024' },
];

const SCHEDULED = [
  { name: 'Bimonthly Active Partnerships', freq: 'Weekly',    nextRun: 'Nov 01, 2024', recipients: 12 },
  { name: 'Global Mobility Intake Sync',   freq: 'Monthly',   nextRun: 'Nov 01, 2024', recipients: 45 },
  { name: "Director's Summary Brief",      freq: 'Quarterly', nextRun: 'Dec 31, 2024', recipients: 8 },
];

// Static placeholder growth data — replace with real aggregation later
const GROWTH_DATA = [
  { quarter: 'Q1-23', partners: 180 },
  { quarter: 'Q2-23', partners: 200 },
  { quarter: 'Q3-23', partners: 210 },
  { quarter: 'Q4-23', partners: 220 },
  { quarter: 'Q1-24', partners: 235 },
  { quarter: 'Q2-24', partners: 248 },
];

export default function Reports() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState('This Quarter');

  useEffect(() => {
    api.get('/reports/summary')
      .then((res) => setSummary(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const programData = summary?.applicantsByProgram?.map((a) => ({
    name: a._id || 'Other',
    count: a.count,
  })) || [];

  const docData = summary?.documentsByType?.map((d) => ({
    name: d._id,
    count: d.count,
  })) || [];

  const statCards = [
    { label: 'Active Partners',   value: summary?.activePartners  ?? '—', change: '', up: true },
    { label: 'Pending Partners',  value: summary?.pendingPartners ?? '—', change: '', up: false },
    { label: 'Expired Partners',  value: summary?.expiredCount    ?? '—', change: '', up: false },
  ];

  return (
    <div className="reports-page">
      {/* Header */}
      <div className="reports-header">
        <div>
          <h2 className="reports-title">Reports Generation Hub</h2>
          <p className="reports-sub">Design, execute, and monitor institutional statistics and bilateral document archives.</p>
        </div>
        <div className="reports-header-controls">
          <select value={dateRange} onChange={(e) => setDateRange(e.target.value)}>
            <option>This Quarter</option>
            <option>This Month</option>
            <option>This Year</option>
          </select>
          <select>
            <option>Template Type: All Types</option>
            <option>Partnership</option>
            <option>MOU</option>
            <option>Applicant</option>
          </select>
          <button className="btn btn-outline"><CalendarTodayOutlinedIcon sx={{ fontSize: 14 }} /> Schedule Report</button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="reports-stats">
        {statCards.map((s) => (
          <div className="stat-card" key={s.label}>
            <div className="stat-label">{s.label}</div>
            <div className="stat-value">{s.value}</div>
            <div className={`stat-change ${s.up ? 'up' : 'down'}`}>
              {s.up ? '▲' : '▼'} {s.change}
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="reports-charts">
        <div className="card chart-card">
          <div className="card-title">Partnership Growth Over Time</div>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={GROWTH_DATA}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
              <XAxis dataKey="quarter" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="partners" stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card chart-card">
          <div className="card-title">Applications by Program</div>
          {loading ? (
            <div className="chart-empty">Loading…</div>
          ) : programData.length === 0 ? (
            <div className="chart-empty">No data yet</div>
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={programData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card chart-card">
          <div className="card-title">Document Activity (Uploads)</div>
          {loading ? (
            <div className="chart-empty">Loading…</div>
          ) : docData.length === 0 ? (
            <div className="chart-empty">No data yet</div>
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={docData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#93c5fd" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card chart-card">
          <div className="card-title">Participants by Mobility Type</div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={(summary?.applicantsByMobility || []).map(m => ({ name: m._id || 'Other', count: m.count }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#2563eb" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Expired Partners */}
      {summary?.expiredPartners?.length > 0 && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-title" style={{ color: '#dc2626' }}>
            Expired Partnerships ({summary.expiredPartners.length})
          </div>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Institution</th>
                  <th>Country</th>
                  <th>Region</th>
                  <th>Expired On</th>
                </tr>
              </thead>
              <tbody>
                {summary.expiredPartners.map(p => (
                  <tr key={p._id} style={{ opacity: 0.75 }}>
                    <td style={{ fontWeight: 600 }}>{p.institutionName}</td>
                    <td>{p.country}</td>
                    <td>{p.region}</td>
                    <td style={{ color: '#dc2626' }}>{p.expirationDate?.slice(0, 10) || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mobility Summary */}
      {summary && (
        <div className="card reports-mobility">
          <div className="card-title">Global Mobility Summary</div>
          <div className="mobility-grid">
            <div className="mobility-stat"><div className="ms-value">{summary.inbound}</div><div className="ms-label">Students Going In (Inbound)</div></div>
            <div className="mobility-stat"><div className="ms-value">{summary.outbound}</div><div className="ms-label">Students Going Out (Outbound)</div></div>
            <div className="mobility-stat"><div className="ms-value">{summary.faculty}</div><div className="ms-label">Faculty</div></div>
            <div className="mobility-stat"><div className="ms-value">{summary.foreignVisitors}</div><div className="ms-label">Foreign Visitors</div></div>
            <div className="mobility-stat award">
          <div className="ms-value"><EmojiEventsOutlinedIcon sx={{ fontSize: 28, color: '#d97706', verticalAlign: 'middle' }} /> {summary.awardQualifiers}</div>
          <div className="ms-label">Global Mobility Award Qualifiers</div>
        </div>
          </div>
        </div>
      )}

      {/* Bottom Row */}
      <div className="reports-bottom">
        {/* Templates */}
        <div className="card reports-templates">
          <div className="card-title">Pre-built Report Templates</div>
          <div className="templates-grid">
          {TEMPLATES.map((t) => (
              <div key={t.name} className="template-card">
                <t.Icon sx={{ fontSize: 24, color: '#2563eb' }} />
                <div className="template-name">{t.name}</div>
                <div className="template-date">Last Generated: {t.lastGenerated}</div>
                <button className="btn btn-outline btn-sm template-btn">
                  <BoltOutlinedIcon sx={{ fontSize: 13 }} /> Generate Report
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Scheduled */}
        <div className="card reports-scheduled">
          <div className="card-title">Scheduled Recurrent Reports</div>
          <div className="scheduled-list">
            {SCHEDULED.map((s) => (
              <div key={s.name} className="scheduled-item">
                <div className="scheduled-info">
                  <div className="scheduled-name">{s.name}</div>
                  <div className="scheduled-meta">
                    <span className="scheduled-freq">{s.freq}</span>
                    <span className="scheduled-next">Next Run: {s.nextRun}</span>
                  </div>
                </div>
                <div className="scheduled-recipients"><PeopleOutlinedIcon sx={{ fontSize: 14, verticalAlign: 'middle' }} /> {s.recipients} recipients</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
