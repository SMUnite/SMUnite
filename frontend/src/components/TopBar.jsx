import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import CardMembershipOutlinedIcon from '@mui/icons-material/CardMembershipOutlined';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import api from '../api/axios';
import useCountdown from '../hooks/useCountdown';
import './TopBar.css';

const pageTitles = {
  '/dashboard':       'Dashboard Overview',
  '/globalmap':       'Interactive Global Map',
  '/partners':        'International Partners',
  '/docuhub':          'Data Hub — Document Management',
  '/activitylogs':     'Activity Logs & Portal Audit Trail',
  '/applicants':       'Global Mobility Participant',
  '/reports':          'IZN Data Analytics',
  '/manual':           'User Manual',
  '/events':           'Global Mobility Activities',
  '/memberships':      'International Membership',
  '/chedactivities':   'CHED Activities Tracking',
  '/partnerhistory':   'Partnership History',
  '/applicationforms': 'Application Forms',
};

const fmt = (d) =>
  d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

const pad = (n) => String(n).padStart(2, '0');

// ── Countdown badge used inside notification items ────────────────────────
function NotifCountdown({ targetDate, label, color, bg }) {
  const cd = useCountdown(targetDate);
  if (!cd) return null;
  if (cd.expired) return (
    <span style={{ fontSize: 11, fontWeight: 700, color, background: bg, padding: '1px 7px', borderRadius: 8 }}>
      {label === 'Starts in' ? 'Starting now!' : 'Ending now!'}
    </span>
  );
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      fontSize: 11, fontWeight: 700, color, background: bg,
      padding: '2px 8px', borderRadius: 8,
    }}>
      <TimerOutlinedIcon sx={{ fontSize: 11 }} />
      {label}&nbsp;
      {cd.days > 0 && `${cd.days}d `}
      {pad(cd.hours)}:{pad(cd.minutes)}:{pad(cd.seconds)}
    </span>
  );
}

// ── Single event notification item ───────────────────────────────────────
function EventNotifItem({ ev, onNavigate }) {
  const isStarting = ev.status === 'Upcoming';
  const target     = isStarting ? ev.startDate : ev.endDate;
  const color      = isStarting ? '#292974' : '#16a34a';
  const bg         = isStarting ? '#d1d5e8' : '#dcfce7';
  const iconBg     = isStarting ? 'blue'    : 'green';
  const label      = isStarting ? 'Starts in' : 'Ends in';

  return (
    <div className="notif-item" onClick={onNavigate} title="Go to Events">
      <div className={`notif-item-icon ${iconBg}`}>
        <EventOutlinedIcon sx={{ fontSize: 14 }} />
      </div>
      <div className="notif-item-body">
        <div className="notif-item-name">{ev.eventName}</div>
        <div className="notif-item-meta" style={{ marginBottom: 4 }}>
          {ev.venue ? `${ev.venue} · ` : ''}{fmt(target)}
        </div>
        <NotifCountdown
          targetDate={target}
          label={label}
          color={color}
          bg={bg}
        />
      </div>
    </div>
  );
}

// ── TopBar ────────────────────────────────────────────────────────────────
export default function TopBar({ onMenuToggle }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const title = pageTitles[location.pathname] || 'SMUnite';

  const [notifs,     setNotifs]     = useState(null);
  const [open,       setOpen]       = useState(false);
  const [tab,        setTab]        = useState('events');
  const dropdownRef = useRef(null);

  // load notifications — poll every 30s, also refresh on tab focus and after mutations
  const loadNotifs = () => api.get('/reports/notifications').then(r => setNotifs(r.data)).catch(() => {});

  useEffect(() => {
    loadNotifs();
    const id = setInterval(loadNotifs, 30 * 1000);
    // refresh when user comes back to the tab
    const onVisible = () => { if (document.visibilityState === 'visible') loadNotifs(); };
    // refresh after any mutation event dispatched by pages
    const onMutation = () => loadNotifs();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('smunite:mutated', onMutation);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('smunite:mutated', onMutation);
    };
  }, []);

  // close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const expiredCount    = notifs?.expiredPartners?.length     ?? 0;
  const expiringCount   = notifs?.expiringPartners?.length    ?? 0;
  const membershipCount = notifs?.expiringMemberships?.length ?? 0;
  const startingCount   = notifs?.eventsStarting?.length      ?? 0;
  const endingCount     = notifs?.eventsEnding?.length        ?? 0;
  const eventCount      = startingCount + endingCount;
  const pendingAppsCount = notifs?.pendingApplications?.count ?? 0;
  const pendingAppsItems = notifs?.pendingApplications?.items ?? [];
  const totalAlerts     = notifs?.totalAlerts ?? 0;

  const goTo = (path) => { setOpen(false); navigate(path); };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          className="hamburger-btn"
          data-tour="hamburger"
          aria-label="Open menu"
          onClick={onMenuToggle}
        >
          ☰
        </button>
        <h1 className="topbar-title">{title}</h1>
      </div>

      <div className="topbar-right">
        {/* Notification bell */}
        <div className="notif-wrapper" ref={dropdownRef} data-tour="notif-bell">
          <button className="notif-btn" title="Notifications" onClick={() => setOpen(o => !o)}>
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
                  className={`notif-tab${tab === 'events' ? ' active' : ''}`}
                  onClick={() => setTab('events')}
                >
                  <EventOutlinedIcon sx={{ fontSize: 13 }} />
                  Events
                  {eventCount > 0 && <span className="notif-tab-badge blue">{eventCount}</span>}
                </button>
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
                  Members
                  {membershipCount > 0 && <span className="notif-tab-badge amber">{membershipCount}</span>}
                </button>
                <button
                  className={`notif-tab${tab === 'applications' ? ' active' : ''}`}
                  onClick={() => setTab('applications')}
                >
                  <AssignmentTurnedInOutlinedIcon sx={{ fontSize: 13 }} />
                  Applications
                  {pendingAppsCount > 0 && <span className="notif-tab-badge blue">{pendingAppsCount}</span>}
                </button>
              </div>

              {/* Content */}
              <div className="notif-list">

                {/* EVENTS tab */}
                {tab === 'events' && (
                  eventCount === 0 ? (
                    <p className="notif-empty">
                      No events starting within 7 days or ending within 3 days.
                    </p>
                  ) : (
                    <>
                      {startingCount > 0 && (
                        <div className="notif-group-label">
                          Starting soon — within 7 days
                        </div>
                      )}
                      {(notifs?.eventsStarting || []).map(ev => (
                        <EventNotifItem key={ev._id} ev={ev} onNavigate={() => goTo('/events')} />
                      ))}

                      {endingCount > 0 && (
                        <div className="notif-group-label" style={{ borderTopColor: '#dcfce7', color: '#16a34a' }}>
                          Ending soon — within 3 days
                        </div>
                      )}
                      {(notifs?.eventsEnding || []).map(ev => (
                        <EventNotifItem key={ev._id} ev={ev} onNavigate={() => goTo('/events')} />
                      ))}

                      <button className="notif-action-btn" onClick={() => goTo('/events')}>
                        View all events →
                      </button>
                    </>
                  )
                )}

                {/* EXPIRED tab */}
                {tab === 'expired' && (
                  expiredCount === 0 ? (
                    <p className="notif-empty">No expired partnerships.</p>
                  ) : (
                    <>
                      {notifs.expiredPartners.map(p => (
                        <div key={p._id} className="notif-item" onClick={() => goTo(`/partners?open=${p._id}`)}>
                          <div className="notif-item-icon red">
                            <WarningAmberOutlinedIcon sx={{ fontSize: 14 }} />
                          </div>
                          <div className="notif-item-body">
                            <div className="notif-item-name">{p.institutionName}</div>
                            <div className="notif-item-meta">{p.country} · Expired {fmt(p.expirationDate)}</div>
                          </div>
                        </div>
                      ))}
                      <button className="notif-action-btn" onClick={() => goTo('/partners?status=Expired')}>
                        View all expired partners →
                      </button>
                    </>
                  )
                )}

                {/* EXPIRING tab */}
                {tab === 'expiring' && (
                  expiringCount === 0 ? (
                    <p className="notif-empty">No partnerships expiring in the next 90 days.</p>
                  ) : (
                    <>
                      {notifs.expiringPartners.map(p => (
                        <div key={p._id} className="notif-item" onClick={() => goTo(`/partners?open=${p._id}`)}>
                          <div className="notif-item-icon amber">
                            <HandshakeOutlinedIcon sx={{ fontSize: 14 }} />
                          </div>
                          <div className="notif-item-body">
                            <div className="notif-item-name">{p.institutionName}</div>
                            <div className="notif-item-meta">{p.country} · Expires {fmt(p.expirationDate)}</div>
                          </div>
                        </div>
                      ))}
                      <button className="notif-action-btn" onClick={() => goTo('/partners?status=Expiring+Soon')}>
                        View all expiring partners →
                      </button>
                    </>
                  )
                )}

                {/* MEMBERSHIPS tab */}
                {tab === 'memberships' && (
                  membershipCount === 0 ? (
                    <p className="notif-empty">No memberships expiring in the next 90 days.</p>
                  ) : (
                    <>
                      {notifs.expiringMemberships.map(m => (
                        <div key={m._id} className="notif-item" onClick={() => goTo(`/memberships?open=${m._id}`)}>
                          <div className="notif-item-icon amber">
                            <CardMembershipOutlinedIcon sx={{ fontSize: 14 }} />
                          </div>
                          <div className="notif-item-body">
                            <div className="notif-item-name">
                              {m.organizationName}{m.acronym ? ` (${m.acronym})` : ''}
                            </div>
                            <div className="notif-item-meta">Expires {fmt(m.expiryDate)}</div>
                          </div>
                        </div>
                      ))}
                      <button className="notif-action-btn" onClick={() => goTo('/memberships')}>
                        View all in Memberships →
                      </button>
                    </>
                  )
                )}

                {/* APPLICATIONS tab */}
                {tab === 'applications' && (
                  pendingAppsCount === 0 ? (
                    <p className="notif-empty">No pending applications.</p>
                  ) : (
                    <>
                      {pendingAppsItems.map(a => {
                        const dest = a.eventRef
                          ? `/events?open=${a.eventRef._id}`
                          : a.chedActivityRef
                          ? `/chedactivities?open=${a.chedActivityRef}`
                          : '/applicationforms';
                        return (
                          <div key={a._id} className="notif-item" onClick={() => goTo(dest)}>
                            <div className="notif-item-icon blue">
                              <AssignmentTurnedInOutlinedIcon sx={{ fontSize: 14 }} />
                            </div>
                            <div className="notif-item-body">
                              <div className="notif-item-name">{a.name}</div>
                              <div className="notif-item-meta">
                                {a.internalizationActivity || 'Application'} · Click to review
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      <button className="notif-action-btn" onClick={() => goTo('/applicationforms')}>
                        View all applications →
                      </button>
                    </>
                  )
                )}

              </div>
            </div>
          )}
        </div>

        {/* User info */}
        <div className="user-info" data-tour="user-info">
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
