import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TourProvider } from './context/TourContext';
import Layout from './components/Layout';
import Tour from './components/Tour';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import GlobalMap from './pages/GlobalMap';
import Partners from './pages/Partners';
import PartnerHistory from './pages/PartnerHistory';
import ApplicationFormPage from './pages/ApplicationFormPage';
import Events from './pages/Events';
import Memberships from './pages/Memberships';
import ChedActivities from './pages/ChedActivities';
import DocuHub from './pages/DocuHub';
import ActivityLogs from './pages/ActivityLogs';
import Applicants from './pages/Applicants';
import Reports from './pages/Reports';
import Manual from './pages/Manual';
import Ranking from './pages/Ranking';

const PrivateRoute = ({ children }) => {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
};

const RoleRoute = ({ children, allowedRoles }) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
};

export default function App() {
  return (
    <AuthProvider>
      <TourProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/apply" element={<ApplicationFormPage />} />
            <Route
              path="/"
              element={
                <PrivateRoute>
                  <Layout />
                </PrivateRoute>
              }
            >
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="globalmap" element={<GlobalMap />} />
              <Route path="partners"        element={<Partners />} />
              <Route path="partnerhistory"  element={<PartnerHistory />} />
              <Route path="applicants"      element={<Applicants />} />
              <Route path="events"          element={<Events />} />
              <Route path="memberships"     element={<Memberships />} />
              <Route path="chedactivities"  element={<ChedActivities />} />
              <Route path="docuhub"         element={<DocuHub />} />
              <Route path="activitylogs"    element={<RoleRoute allowedRoles={['admin']}><ActivityLogs /></RoleRoute>} />
              <Route path="reports"         element={<RoleRoute allowedRoles={['admin', 'staff']}><Reports /></RoleRoute>} />
              <Route path="manual"          element={<Manual />} />
              <Route path="ranking"         element={<Navigate to="/reports" replace />} />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
          <Tour />
        </BrowserRouter>
      </TourProvider>
    </AuthProvider>
  );
}
