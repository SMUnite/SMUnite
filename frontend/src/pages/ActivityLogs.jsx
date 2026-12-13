import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import GavelOutlinedIcon from '@mui/icons-material/GavelOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import TodayOutlinedIcon from '@mui/icons-material/TodayOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import HowToVoteOutlinedIcon from '@mui/icons-material/HowToVoteOutlined';
import ExpandMoreOutlinedIcon from '@mui/icons-material/ExpandMoreOutlined';
import ExpandLessOutlinedIcon from '@mui/icons-material/ExpandLessOutlined';
import useDebounce from '../hooks/useDebounce';
import './ActivityLogs.css';
import downloadCSV from '../utils/downloadCSV';
import { SkeletonText } from '../components/Skeleton';

const CATEGORY_ICONS = {
  'Document Upload':      { Icon: DescriptionOutlinedIcon,  color: '#292974', bg: '#eeeef8' },
  'Partner Added':        { Icon: BusinessOutlinedIcon,     color: '#292974', bg: '#eeeef8' },
  'Renewal Pending':      { Icon: AccessTimeOutlinedIcon,   color: '#d97706', bg: '#fef9c3' },
  'Application Approved': { Icon: CheckCircleOutlinedIcon,  color: '#16a34a', bg: '#dcfce7' },
  'Application Rejected': { Icon: CancelOutlinedIcon,       color: '#dc2626', bg: '#fee2e2' },
  'MOU Expired':          { Icon: CancelOutlinedIcon,       color: '#dc2626', bg: '#fee2e2' },
  'MOU Signed':           { Icon: GavelOutlinedIcon,        color: '#16a34a', bg: '#dcfce7' },
  'Partner Updated':      { Icon: EditOutlinedIcon,         color: '#6b7280', bg: '#f3f4f6' },
  'User Action':          { Icon: PersonOutlinedIcon,       color: '#6b7280', bg: '#f3f4f6' },
  'Other':                { Icon: InfoOutlinedIcon,         color: '#6b7280', bg: '#f3f4f6' },
};

const timeAgo = (date) => {
  const diff = (Date.now() - new Date(date)) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} mins ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
  return `${Math.floor(diff / 86400)} days ago`;
};

const hasChanges = (log) => {
  const prev = log.previousValue;
  const next = log.newValue;
  return (prev != null && prev !== '') || (next != null && next !== '');
};

const formatValue = (val) => {
  if (val == null) return '—';
  if (typeof val === 'object') return JSON.stringify(val, null, 2);
  return String(val);
};

function ChangesDiff({ log }) {
  const [open, setOpen] = useState(false);
  if (!hasChanges(log)) return null;
  return (
    <div className="actlogs-changes">
      <button className="actlogs-changes-toggle" onClick={() => setOpen(o => !o)}>
        {open
          ? <><ExpandLessOutlinedIcon sx={{ fontSize: 13 }} /> Hide changes</>
          : <><ExpandMoreOutlinedIcon sx={{ fontSize: 13 }} /> Show changes</>
        }
      </button>
      {open && (
        <div className="actlogs-changes-body">
          <div className="actlogs-changes-row">
            <span className="actlogs-changes-label actlogs-changes-before">Before:</span>
            <code className="actlogs-changes-value">{formatValue(log.previousValue)}</code>
          </div>
          <div className="actlogs-changes-row">
            <span className="actlogs-changes-label actlogs-changes-after">After:</span>
            <code className="actlogs-changes-value">{formatValue(log.newValue)}</code>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ActivityLogs() {
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState({ actionsToday: 0, mouSignings: 0, pendingApprovals: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [category, setCategory] = useState('All');

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = {};
      if (category !== 'All') params.category = category;
      if (debouncedSearch) params.search = debouncedSearch;
      const [logsRes, statsRes] = await Promise.all([
        api.get('/activitylogs', { params }),
        api.get('/activitylogs/stats'),
      ]);
      setLogs(logsRes.data);
      setStats(statsRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchLogs(); }, [category, debouncedSearch]);

  return (
    <div className="actlogs">
      {/* Stat Cards */}
      <div className="actlogs-stats stat-grid-compact">
        <div className="stat-card">
          <div className="stat-icon"><TodayOutlinedIcon sx={{ fontSize: 20 }} /></div>
          <div className="stat-label">Actions Today</div>
          <div className="stat-value">{stats.actionsToday}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon"><FolderOpenOutlinedIcon sx={{ fontSize: 20 }} /></div>
          <div className="stat-label">Partner / Doc Actions</div>
          <div className="stat-value">{stats.mouSignings}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon"><HowToVoteOutlinedIcon sx={{ fontSize: 20 }} /></div>
          <div className="stat-label">Application Decisions</div>
          <div className="stat-value">{stats.pendingApprovals}</div>
        </div>
      </div>

      {/* Chronological Feed */}
      <div className="card">
        <div className="actlogs-header">
          <div className="card-title" style={{ margin: 0 }}>Chronological Feed</div>
          <div className="actlogs-controls">
            <div className="actlogs-search">
              <input
                placeholder="Search logs…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="All">All Categories</option>
              <option>Document Upload</option>
              <option>Partner Added</option>
              <option>Renewal Pending</option>
              <option>Application Approved</option>
              <option>Application Rejected</option>
              <option>MOU Expired</option>
              <option>MOU Signed</option>
              <option>Partner Updated</option>
            </select>
            <button className="btn btn-outline btn-sm" onClick={() => downloadCSV('reports/export/activitylogs', 'activity-logs.csv')}>
              <FileDownloadOutlinedIcon sx={{ fontSize: 14 }} /> Export Audit Logs
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '8px 0' }}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 0' }}>
                <SkeletonText lines={1} />
              </div>
            ))}
          </div>
        ) : logs.length === 0 ? (
          <p className="actlogs-empty">No activity logs found</p>
        ) : (
          <ul className="feed-list">
            {logs.map((log) => {
              const meta = CATEGORY_ICONS[log.category] || CATEGORY_ICONS['Other'];
              const { Icon } = meta;
              return (
                <li key={log._id} className="feed-item">
                  <div className="feed-icon" style={{ background: meta.bg, color: meta.color }}>
                    <Icon sx={{ fontSize: 16 }} />
                  </div>
                  <div className="feed-body">
                    <div className="feed-action">
                      {log.action}
                      {log.performedByName && (
                        <span className="feed-by"> by {log.performedByName}</span>
                      )}
                    </div>
                    <div className="feed-desc">{log.description}</div>
                    <ChangesDiff log={log} />
                  </div>
                  <div className="feed-right">
                    <div className="feed-related">{log.relatedTo}</div>
                    <div className="feed-time">{timeAgo(log.createdAt)}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
