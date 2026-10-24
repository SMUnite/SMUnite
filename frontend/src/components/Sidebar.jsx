import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import LanguageIcon from '@mui/icons-material/Language';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import CardMembershipOutlinedIcon from '@mui/icons-material/CardMembershipOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import './Sidebar.css';

const navItems = [
  { path: '/dashboard',      label: 'Dashboard',       Icon: DashboardOutlinedIcon },
  { path: '/globalmap',      label: 'Global Map',      Icon: PublicOutlinedIcon },
  { path: '/partners',        label: 'Partners',        Icon: HandshakeOutlinedIcon },
  { path: '/partnerhistory',  label: 'Partner History', Icon: HistoryOutlinedIcon },
  { path: '/applicants',      label: 'Participants',    Icon: PeopleOutlinedIcon },
  { path: '/events',         label: 'Events',          Icon: EventOutlinedIcon },
  { path: '/memberships',    label: 'Memberships',     Icon: CardMembershipOutlinedIcon },
  { path: '/chedactivities', label: 'CHED Activities', Icon: FactCheckOutlinedIcon },
  { path: '/docuhub',        label: 'DocuHub',         Icon: FolderOutlinedIcon },
  { path: '/activitylogs',    label: 'Activity Logs',  Icon: AssignmentOutlinedIcon },
  { path: '/applicationforms', label: 'Applications',  Icon: AssignmentTurnedInOutlinedIcon },
  { path: '/reports',          label: 'Reports',        Icon: BarChartOutlinedIcon },
];

export default function Sidebar() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="logo-icon">
          <LanguageIcon sx={{ fontSize: 20, color: '#fff' }} />
        </div>
        <div>
          <div className="logo-title">SMUnite</div>
          <div className="logo-sub">INT'L OFFICE PORTAL</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {navItems.map(({ path, label, Icon }) => (
          <NavLink
            key={path}
            to={path}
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
        <button className="logout-btn" onClick={handleLogout}>
          <LogoutOutlinedIcon sx={{ fontSize: 18 }} />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}
