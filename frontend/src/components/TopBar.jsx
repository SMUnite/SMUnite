import React from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import SearchIcon from '@mui/icons-material/Search';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import './TopBar.css';

const pageTitles = {
  '/dashboard':       'Dashboard Overview',
  '/globalmap':       'Interactive Global Map',
  '/partners':        'Partner Institutions Registry',
  '/docuhub':         'DocuHub — Document Management',
  '/activitylogs':    'Activity Logs & Portal Audit Trail',
  '/applicants':      'Global Mobility Applicants Tracking',
  '/reports':         'Reports & Analytics',
  '/events':          'Events Management',
  '/memberships':     'Memberships Registry',
  '/chedactivities':  'CHED Activities Tracking',
  '/partnerhistory':  'Partner Renewal History',
};

export default function TopBar() {
  const { user } = useAuth();
  const location = useLocation();
  const title = pageTitles[location.pathname] || 'SMUnite';

  return (
    <header className="topbar">
      <div className="topbar-left">
        <h1 className="topbar-title">{title}</h1>
      </div>
      <div className="topbar-right">
        <button className="notif-btn" title="Notifications">
          <NotificationsOutlinedIcon sx={{ fontSize: 20, color: '#6b7280' }} />
        </button>
        <div className="user-info">
          <div className="user-avatar">
            {user?.name?.charAt(0).toUpperCase() || 'U'}
          </div>
          <div className="user-details">
            <div className="user-name">{user?.name || 'User'}</div>
            <div className="user-role">{user?.title || user?.role || 'Staff'}</div>
          </div>
        </div>
      </div>
    </header>
  );
}
