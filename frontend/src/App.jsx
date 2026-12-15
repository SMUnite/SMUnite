import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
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
import FacultyApplicationFormPage from './pages/FacultyApplicationFormPage';
import Events from './pages/Events';
import Memberships from './pages/Memberships';
import ChedActivities from './pages/ChedActivities';
import DocuHub from './pages/DocuHub';
import ActivityLogs from './pages/ActivityLogs';
import Applicants from './pages/Applicants';
import Reports from './pages/Reports';
import Manual from './pages/Manual';
import OfflineSyncStatus from './components/OfflineSyncStatus';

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

// Landing page for /apply — lets the visitor choose Student or Faculty/Staff form
function ApplyLandingPage() {
  return (
    <div style={{
      minHeight: '100vh', background: '#f0f4ff',
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      display: 'flex', flexDirection: 'column',
    }}>
      <div style={{ background: '#111827', borderBottom: '2px solid #292974', padding: '16px 32px', display: 'flex', alignItems: 'center', gap: 24 }}>
        <img src="/SMUnite_PublicForm_Logo.png" alt="SMUnite" style={{ height: 48, objectFit: 'contain' }} />
        <div>
          <div style={{ fontSize: 11, color: '#9ca3af' }}>EOMS-IZN-FO-005 · Rev. 01</div>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: '#fff', margin: 0 }}>Internationalization Activity Application</h1>
        </div>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 32, gap: 32 }}>
        <div style={{ textAlign: 'center' }}>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: '#111827', marginBottom: 8 }}>Select Your Application Form</h2>
          <p style={{ color: '#6b7280', fontSize: 14 }}>Choose the form that matches your applicant type.</p>
        </div>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link to="/apply/student" style={{ textDecoration: 'none' }}>
            <div style={{
              background: '#fff', border: '2px solid #292974', borderRadius: 12, padding: '32px 40px',
              textAlign: 'center', cursor: 'pointer', minWidth: 200, transition: 'box-shadow 0.2s',
              boxShadow: '0 2px 12px rgba(41,41,116,0.08)',
            }}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>🎓</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#292974' }}>Student Form</div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 6 }}>For SMU students applying for international activities</div>
              <div style={{ fontSize: 10, color: '#9ca3af', marginTop: 4 }}>EOMS-IZN-FO-005</div>
            </div>
          </Link>
          <Link to="/apply/faculty" style={{ textDecoration: 'none' }}>
            <div style={{
              background: '#fff', border: '2px solid #16a34a', borderRadius: 12, padding: '32px 40px',
              textAlign: 'center', cursor: 'pointer', minWidth: 200, transition: 'box-shadow 0.2s',
              boxShadow: '0 2px 12px rgba(22,163,74,0.08)',
            }}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>👩‍🏫</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#16a34a' }}>Faculty / Staff Form</div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 6 }}>For SMU faculty and staff applying for international activities</div>
              <div style={{ fontSize: 10, color: '#9ca3af', marginTop: 4 }}>EOMS-IZN-FO-004</div>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <TourProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/apply" element={<ApplyLandingPage />} />
            <Route path="/apply/student" element={<ApplicationFormPage formType="student" />} />
            <Route path="/apply/faculty" element={<FacultyApplicationFormPage />} />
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
          <OfflineSyncStatus />
        </BrowserRouter>
      </TourProvider>
    </AuthProvider>
  );
}
