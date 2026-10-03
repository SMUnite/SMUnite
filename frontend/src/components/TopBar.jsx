import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import CardMembershipOutlinedIcon from '@mui/icons-material/CardMembershipOutlined';
import api from '../api/axios';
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

const fmt = (d) =>
  d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

export default function TopBar() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const title = pageTitles[location.pathname] || 'SMUnite';

  const [notifs,     setNotifs]     = useState(null);  // null = not loaded yet
  const [open,       setOpen]       = useState(false);
  const [tab,        setTab]        = useState('expired'); // 'expired' | 'expiring' | 'memberships'
  const dropdownRef = useRef(null);

  // Fetch on mount
  useEffect(() => {
    api.get('/reports/notifications')
      .then(r => setNotifs(r.data))
      .catch(() => {});
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const expiredCount    = notifs?.expiredPartners?.length    ?? 0;
  const expiringCount   = notifs?.expiringPartners?.length   ?? 0;
  const membershipCount = notifs?.expiringMemberships?.length ?? 0;
  const totalAlerts     = notifs?.totalAlerts ?? 0;

  const goTo = (path) => { setOpen(false); navigate(path); };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <h1 className="topbar-title">{title}</h1>
      </div>

      <div className="topbar-right">
        {/* ── Notification bell ── */}
        <div className="notif-wrapper" ref={dropdownRef}>
          <button
            className="notif-btn"
            title="Notifications"
            onClick={() => setOpen(o => !o)}
          >
            <NotificationsOutlinedIcon sx={{ fontSize: 20, color: '#6b7280' }} />
            {totalAlerts > 0 && (
              <span className="notif-badge">{totalAlerts > 99 ? '99+' : totalAlerts}</span>
            )}
          </button>

          {open && (
            <div className="notif-dropdown">
              <div className="notif-dropdown-header">
                <span className="notif-dropdown-title">Notifications</span>
                {totalAlerts > 0 && (
                  <span className="notif-dropdown-total">{totalAlerts} alert{totalAlerts !== 1 ? 's' : ''}</span>
                )}
              </div>

              {/* Tab bar */}
              <div className="notif-tabs">
                <button
                  className={`notif-tab${tab === 'expired' ? ' active' : ''}`}
                  onClick={() => setTab('expired')}
                >
                  <WarningAmberOutlinedIcon sx={{ fontSize: 13 }} />
                  Expired
                  {expiredCount > 0 && <span className="notif-tab-badge red">{expiredCount}</span>}
                </button>
                <button
                  className={`notif-tab${tab === 'expiring' ? ' active' : ''}`}
                  onClick={() => setTab('expiring')}
                >
                  <HandshakeOutlinedIcon sx={{ fontSize: 13 }} />
                  Expiring
                  {expiringCount > 0 && <span className="notif-tab-badge amber">{expiringCount}</span>}
                </button>
                <button
                  className={`notif-tab${tab === 'memberships' ? ' active' : ''}`}
                  onClick={() => setTab('memberships')}
                >
                  <CardMembershipOutlinedIcon sx={{ fontSize: 13 }} />
                  Memberships
                  {membershipCount > 0 && <span className="notif-tab-badge amber">{membershipCount}</span>}
                </button>
              </div>

              {/* Content */}
              <div className="notif-list">
                {tab === 'expired' && (
                  expiredCount === 0 ? (
                    <p className="notif-empty">No expired partnerships.</p>
                  ) : (
                    <>
                      {notifs.expiredPartners.map(p => (
                        <div
                          key={p._id}
                          className="notif-item notif-item-red"
                          onClick={() => goTo('/partnerhistory')}
                          title="Go to Partner History to renew"
                        >
                          <div className="notif-item-icon red">
                            <WarningAmberOutlinedIcon sx={{ fontSize: 14 }} />
                          </div>
                          <div className="notif-item-body">
                            <div className="notif-item-name">{p.institutionName}</div>
                            <div className="notif-item-meta">
                              {p.country} · Expired {fmt(p.expirationDate)}
                            </div>
                          </div>
                        </div>
                      ))}
                      <button className="notif-action-btn" onClick={() => goTo('/partnerhistory')}>
                        View all in Partner History →
                      </button>
                    </>
                  )
                )}

                {tab === 'expiring' && (
                  expiringCount === 0 ? (
                    <p className="notif-empty">No partnerships expiring in the next 90 days.</p>
                  ) : (
                    <>
                      {notifs.expiringPartners.map(p => (
                        <div
                          key={p._id}
                          className="notif-item notif-item-amber"
                          onClick={() => goTo('/partnerhistory')}
                          title="Go to Partner History to renew"
                        >
                          <div className="notif-item-icon amber">
                            <HandshakeOutlinedIcon sx={{ fontSize: 14 }} />
                          </div>
                          <div className="notif-item-body">
                            <div className="notif-item-name">{p.institutionName}</div>
                            <div className="notif-item-meta">
                              {p.country} · Expires {fmt(p.expirationDate)}
                            </div>
                          </div>
                        </div>
                      ))}
                      <button className="notif-action-btn" onClick={() => goTo('/partnerhistory')}>
                        View all in Partner History →
                      </button>
                    </>
                  )
                )}

                {tab === 'memberships' && (
                  membershipCount === 0 ? (
                    <p className="notif-empty">No memberships expiring in the next 90 days.</p>
                  ) : (
                    <>
                      {notifs.expiringMemberships.map(m => (
                        <div
                          key={m._id}
                          className="notif-item notif-item-amber"
                          onClick={() => goTo('/memberships')}
                          title="Go to Memberships"
                        >
                          <div className="notif-item-icon amber">
                            <CardMembershipOutlinedIcon sx={{ fontSize: 14 }} />
                          </div>
                          <div className="notif-item-body">
                            <div className="notif-item-name">
                              {m.organizationName}{m.acronym ? ` (${m.acronym})` : ''}
                            </div>
                            <div className="notif-item-meta">
                              Expires {fmt(m.expiryDate)}
                            </div>
                          </div>
                        </div>
                      ))}
                      <button className="notif-action-btn" onClick={() => goTo('/memberships')}>
                        View all in Memberships →
                      </button>
                    </>
                  )
                )}
              </div>
            </div>
          )}
        </div>

        {/* ── User info ── */}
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
