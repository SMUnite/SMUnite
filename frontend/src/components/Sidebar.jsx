import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTour } from '../context/TourContext';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import CardMembershipOutlinedIcon from '@mui/icons-material/CardMembershipOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import LeaderboardOutlinedIcon from '@mui/icons-material/LeaderboardOutlined';
import './Sidebar.css';

const navItems = [
  { path: '/dashboard',      label: 'Dashboard',                  Icon: DashboardOutlinedIcon,      tour: 'nav-dashboard' },
  { path: '/globalmap',      label: 'Global Map',                 Icon: PublicOutlinedIcon,          tour: 'nav-globalmap' },
  { path: '/partners',       label: 'International Partners',     Icon: HandshakeOutlinedIcon,       tour: 'nav-partners' },
  { path: '/memberships',    label: 'International Membership',   Icon: CardMembershipOutlinedIcon,  tour: 'nav-memberships' },
  { path: '/partnerhistory', label: 'Partnership History',        Icon: HistoryOutlinedIcon,         tour: 'nav-partnerhistory' },
  { path: '/applicants',     label: 'Global Mobility Participant', Icon: PeopleOutlinedIcon,         tour: 'nav-applicants' },
  { path: '/events',         label: 'Global Mobility Activities', Icon: EventOutlinedIcon,           tour: 'nav-events' },
  { path: '/chedactivities', label: 'CHED Activities',            Icon: FactCheckOutlinedIcon,       tour: 'nav-chedactivities' },
  { path: '/docuhub',        label: 'Data Hub',                   Icon: FolderOutlinedIcon,          tour: 'nav-docuhub' },
  { path: '/activitylogs',   label: 'Activity Logs',              Icon: AssignmentOutlinedIcon,      tour: 'nav-activitylogs' },
  { path: '/reports',        label: 'IZN Data Analytics',         Icon: BarChartOutlinedIcon,        tour: 'nav-reports' },
  { path: '/ranking',        label: 'Ranking',                    Icon: LeaderboardOutlinedIcon,     tour: 'nav-rankings' },
];

export default function Sidebar({ isOpen = false }) {
  const { logout, user } = useAuth();
  const userRole = user?.role;
  const { startTour } = useTour();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const visibleNavItems = navItems.filter(item => {
    if (item.path === '/activitylogs') return userRole === 'admin';
    if (item.path === '/reports') return userRole === 'admin' || userRole === 'staff';
    return true;
  });

  return (
    <aside className={`sidebar${isOpen ? ' open' : ''}`}>
      <div className="sidebar-logo">
        <img src="/SMUnite_Sidebar_Logo.png" alt="SMUnite" className="sidebar-logo-img" />
      </div>

      <nav className="sidebar-nav" data-tour="sidebar-nav">
        {visibleNavItems.map(({ path, label, Icon, tour }) => (
          <NavLink
            key={path}
            to={path}
            data-tour={tour || undefined}
            className={({ isActive }) =>
              `sidebar-item${isActive ? ' active' : ''}`
            }
          >
            <Icon sx={{ fontSize: 18 }} className="sidebar-icon" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <NavLink to="/manual" className={({ isActive }) => `manual-btn${isActive ? ' active' : ''}`} title="User Manual" data-tour="manual-btn">
          <MenuBookOutlinedIcon sx={{ fontSize: 18 }} />
          <span>Manual</span>
        </NavLink>
        <button className="tutorial-btn" onClick={startTour} title="Replay the app tutorial" data-tour="tutorial-btn">
          <HelpOutlineOutlinedIcon sx={{ fontSize: 18 }} />
          <span>Tutorial</span>
        </button>
        <button className="logout-btn" onClick={handleLogout}>
          <LogoutOutlinedIcon sx={{ fontSize: 18 }} />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}
