import React, { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import { useTour } from '../context/TourContext';

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { startTour } = useTour();

  // Auto-run the tutorial once — the first time a user reaches the dashboard.
  useEffect(() => {
    if (!localStorage.getItem('smunite_tour_seen')) {
      const id = setTimeout(startTour, 800); // let the layout settle before spotlighting
      return () => clearTimeout(id);
    }
  }, [startTour]);

  const openSidebar  = () => setSidebarOpen(true);
  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="app-layout">
      <Sidebar isOpen={sidebarOpen} onClose={closeSidebar} />
      <div
        className={`sidebar-overlay${sidebarOpen ? ' open' : ''}`}
        onClick={closeSidebar}
      />
      <div className="main-content">
        <TopBar onMenuToggle={openSidebar} />
        <div className="page-body">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
