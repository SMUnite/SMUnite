import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import AutorenewOutlinedIcon from '@mui/icons-material/AutorenewOutlined';
import PendingActionsOutlinedIcon from '@mui/icons-material/PendingActionsOutlined';
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';
import FlightLandOutlinedIcon from '@mui/icons-material/FlightLandOutlined';
import FlightTakeoffOutlinedIcon from '@mui/icons-material/FlightTakeoffOutlined';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';
import './Dashboard.css';
import downloadCSV from '../utils/downloadCSV';
import { SkeletonDashboard } from '../components/Skeleton';

const REGION_COLORS = ['#292974', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6'];

const TYPE_COLORS = {
  Research: '#4a4aab', Exchange: '#10b981',
  MOU: '#f59e0b', 'Dual Degree': '#8b5cf6',
};
const STATUS_COLORS = {
  Active: '#10b981', Pending: '#f59e0b', Expired: '#ef4444',
};

const CATEGORY_COLORS = {
  'Document Upload':      '#292974',
  'Partner Added':        '#292974',
  'Renewal Pending':      '#d97706',
  'Application Approved': '#16a34a',
  'Application Rejected': '#dc2626',
  'MOU Expired':          '#dc2626',
  'MOU Signed':           '#16a34a',
  'Partner Updated':      '#6b7280',
  default:                '#6b7280',
};

export default function Dashboard() {
  const { user } = useAuth();
  const globeContainerRef = useRef(null);
  const globeInstanceRef  = useRef(null);

  const [stats, setStats] = useState({
    totalPartners: 0,
    activeCollaborations: 0,
    pendingRenewals: 0,
    totalApplicants: 0,
    inboundFaculty: 0,
    inboundStudent: 0,
    outboundFaculty: 0,
    outboundStudent: 0,
  });
  const [regionData, setRegionData] = useState([]);
  const [logs, setLogs] = useState([]);
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [dashRes, partnerRes, allPartnersRes] = await Promise.all([
          api.get('/reports/dashboard'),
          api.get('/partners/stats'),
          api.get('/partners'),
        ]);
        setStats(dashRes.data);
        const regions = (partnerRes.data.byRegion || []).map((r) => ({
          name: r._id,
          value: r.count,
        }));
        setRegionData(regions);
        setPartners(allPartnersRes.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
      // Activity logs are admin-only; fetch separately so a 403 doesn't break the dashboard
      try {
        const logsRes = await api.get('/activitylogs');
        setLogs(logsRes.data.slice(0, 5));
      } catch {
        setLogs([]);
      }
    };
    fetchAll();
  }, []);

  /* Globe Init */
  useEffect(() => {
    if (loading || partners.length === 0) return;
    // international active partners only
    const withCoords = partners.filter(p => p.latitude && p.longitude && !p.isNational && p.mouStatus === 'Active');

    let cancelled = false;

    const initGlobe = (w, h) => {
      import('globe.gl').then(mod => {
        const GlobeGL = mod.default;
        if (cancelled || !globeContainerRef.current) return;

        if (globeInstanceRef.current) {
          globeInstanceRef.current._destructor?.();
          globeInstanceRef.current = null;
        }
        globeContainerRef.current.innerHTML = '';

        const globe = GlobeGL()(globeContainerRef.current)
          .width(w).height(h)
          .backgroundColor('#e8f4fd')
          .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
          .bumpImageUrl('https://unpkg.com/three-globe/example/img/earth-topology.png')
          .pointsData(withCoords)
          .pointLat(d => d.latitude)
          .pointLng(d => d.longitude)
          .pointColor(d => STATUS_COLORS[d.mouStatus] || '#22c55e')
          .pointAltitude(0.03)
          .pointRadius(0.45)
          .pointLabel(d => `
            <div style="background:#1e293b;border:1px solid #334155;border-radius:8px;
              padding:8px 12px;font-family:sans-serif;min-width:160px;">
              <div style="font-size:13px;font-weight:700;color:#f1f5f9;">${d.institutionName}</div>
              <div style="font-size:11px;color:#94a3b8;">${d.country} · ${d.region}</div>
              <div style="font-size:11px;font-weight:600;color:${STATUS_COLORS[d.mouStatus]};">${d.mouStatus}</div>
            </div>`)
          .htmlElementsData([{ lat: 16.4842, lng: 121.1564 }])
          .htmlLat(d => d.lat)
          .htmlLng(d => d.lng)
          .htmlAltitude(0.04)
          .htmlElement(() => {
            const el = document.createElement('img');
            el.src = '/nixie.png';
            el.title = "Saint Mary's University (SMU)";
            el.style.cssText = 'width:28px;height:28px;object-fit:contain;pointer-events:none;filter:drop-shadow(0 0 5px #fff);';
            return el;
          })
          .arcsData(withCoords)
          .arcStartLat(() => 16.4842)
          .arcStartLng(() => 121.1564)
          .arcEndLat(d => d.latitude)
          .arcEndLng(d => d.longitude)
          .arcColor(d => {
            if (d.mouStatus === 'Expired') return ['#ef444488', '#ef444488'];
            if (d.mouStatus === 'Pending') return ['#f59e0b88', '#f59e0b88'];
            return ['#22c55e88', '#22c55e88'];
          })
          .arcAltitudeAutoScale(0.35)
          .arcStroke(0.75)
          .arcDashLength(0.6)
          .arcDashGap(0.15)
          .arcDashAnimateTime(1500)
          .enablePointerInteraction(true);

        globe.controls().autoRotate      = true;
        globe.controls().autoRotateSpeed = 0.5;
        globe.controls().enableZoom      = false;

        globe.onPointHover(hovered => {
          globe.controls().autoRotate = !hovered;
        });

        // Start close on Philippines, zoom out to global, then rotate
        globe.pointOfView({ lat: 16.48, lng: 121.16, altitude: 0.5 }, 0);
        setTimeout(() => {
          if (cancelled) return;
          globe.controls().autoRotate = false;
          globe.pointOfView({ lat: 16.48, lng: 121.16, altitude: 2.2 }, 2500);
          setTimeout(() => {
            if (!cancelled) globe.controls().autoRotate = true;
          }, 2700);
        }, 400);

        globeInstanceRef.current = globe;
      });
    };

    // wait for container size
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          ro.disconnect();
          initGlobe(Math.round(width), Math.round(height));
        }
      }
    });
    if (globeContainerRef.current) ro.observe(globeContainerRef.current);

    const onResize = () => {
      if (globeInstanceRef.current && globeContainerRef.current) {
        globeInstanceRef.current
          .width(globeContainerRef.current.clientWidth)
          .height(globeContainerRef.current.clientHeight);
      }
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      ro.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [loading, partners]);

  /* Cleanup on Unmount */
  useEffect(() => {
    return () => {
      if (globeInstanceRef.current) {
        globeInstanceRef.current._destructor?.();
        globeInstanceRef.current = null;
      }
    };
  }, []);

  const firstName = user?.name?.split(' ')[0] || 'there';
  const navigate = useNavigate();
  const [dashSearch, setDashSearch] = useState('');

  const statCards = [
    { label: 'Total Partners',        value: stats.totalPartners,        icon: <HandshakeOutlinedIcon sx={{ fontSize: 22 }} /> },
    { label: 'Total Participants',    value: stats.totalApplicants,      icon: <PeopleAltOutlinedIcon sx={{ fontSize: 22 }} /> },
    { label: 'Active Collaborations', value: stats.activeCollaborations, icon: <AutorenewOutlinedIcon sx={{ fontSize: 22 }} /> },
    { label: 'Pending Renewals',      value: stats.pendingRenewals,      icon: <PendingActionsOutlinedIcon sx={{ fontSize: 22 }} /> },
    { label: 'Inbound Faculty',       value: stats.inboundFaculty,       icon: <FlightLandOutlinedIcon sx={{ fontSize: 22 }} /> },
    { label: 'Inbound Student',       value: stats.inboundStudent,       icon: <FlightLandOutlinedIcon sx={{ fontSize: 22 }} /> },
    { label: 'Outbound Faculty',      value: stats.outboundFaculty,      icon: <FlightTakeoffOutlinedIcon sx={{ fontSize: 22 }} /> },
    { label: 'Outbound Student',      value: stats.outboundStudent,      icon: <FlightTakeoffOutlinedIcon sx={{ fontSize: 22 }} /> },
  ];

  const timeAgo = (date) => {
    const diff = (Date.now() - new Date(date)) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)} mins ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
    return `${Math.floor(diff / 86400)} days ago`;
  };

  if (loading) return <SkeletonDashboard />;

  return (
    <div className="dashboard">
      {/* Header */}
      <div className="dash-header">
        <div>
          <h2 className="dash-welcome">Welcome back, {firstName}</h2>
          <p className="dash-subtitle">
            Centralized partner monitoring &amp; global mobility.
          </p>
        </div>
        <div className="dash-header-right">
          <div className="dash-search-bar">
            <SearchOutlinedIcon sx={{ fontSize: 16, color: '#9ca3af' }} />
            <input
              placeholder="Search partners, docs, logs…"
              value={dashSearch}
              onChange={e => setDashSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && dashSearch.trim()) navigate(`/partners?search=${dashSearch.trim()}`); }}
            />
          </div>
          <button className="btn btn-outline" onClick={() => downloadCSV('reports/export/partners', 'partners-summary.csv')}>
            <FileDownloadOutlinedIcon sx={{ fontSize: 16 }} /> Export Summary
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="stat-grid">
        {statCards.map((s) => (
          <div className="stat-card" key={s.label}>
            <div className="stat-icon">{s.icon}</div>
            <div className="stat-label">{s.label}</div>
            <div className="stat-value">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Map + Region Chart */}
      <div className="dash-mid">
        {/* LEFT: Globe */}
        <div className="card dash-map-card">
          <div className="card-title">Global Institution Network</div>
          <div className="dash-globe-wrapper">
            <div ref={globeContainerRef} className="dash-globe-container" />
            {!loading && partners.filter(p => p.latitude && p.longitude).length === 0 && (
              <div className="dash-globe-empty">
                <PublicOutlinedIcon sx={{ fontSize: 40, color: '#334155' }} />
                <p>No partners with coordinates yet.<br />Add lat/lng when creating partners.</p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT column */}
        <div className="dash-right-col">
          {/* TOP RIGHT: Active Partners by Region */}
          <div className="card dash-region-card">
            <div className="card-title">Active Partners by Region</div>
            {regionData.length > 0 ? (
              <div className="region-chart-wrap">
                <PieChart width={160} height={160}>
                  <Pie
                    data={regionData}
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={65}
                    dataKey="value"
                  >
                    {regionData.map((_, i) => (
                      <Cell key={i} fill={REGION_COLORS[i % REGION_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
                <ul className="region-legend">
                  {regionData.map((r, i) => (
                    <li key={r.name} className="region-legend-item">
                      <span
                        className="region-legend-dot"
                        style={{ background: REGION_COLORS[i % REGION_COLORS.length] }}
                      />
                      <span className="region-legend-name">{r.name}</span>
                      <span className="region-legend-value">{r.value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="empty-chart">No region data yet</div>
            )}
          </div>

          {/* BOTTOM RIGHT: Activity + Quick Actions */}
          <div className="dash-bottom-right">
            {/* Recent Activity */}
            <div className="card dash-activity-card">
              <div className="card-title">Recent Activity</div>
              {logs.length === 0 ? (
                <p className="empty-text">No recent activity</p>
              ) : (
                <ul className="activity-list">
                  {logs.map((log) => {
                    const color = CATEGORY_COLORS[log.category] || CATEGORY_COLORS.default;
                    return (
                      <li key={log._id} className="activity-item">
                        <div className="activity-dot" style={{ background: color }} />
                        <div className="activity-body">
                          <div className="activity-action">{log.action}</div>
                          <div className="activity-desc">{log.description}</div>
                        </div>
                        <div className="activity-time">{timeAgo(log.createdAt)}</div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Quick Actions */}
            <div className="card dash-quick-card">
              <div className="card-title">Quick Actions</div>
              <div className="quick-actions">
                <a href="/partners" className="quick-action primary">
                  <AddOutlinedIcon sx={{ fontSize: 14 }} /> Add Partner
                </a>
                <a href="/docuhub" className="quick-action">
                  <UploadFileOutlinedIcon sx={{ fontSize: 14 }} /> Upload MOU
                </a>
                <a href="/reports" className="quick-action">
                  <AssessmentOutlinedIcon sx={{ fontSize: 14 }} /> View Reports
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
