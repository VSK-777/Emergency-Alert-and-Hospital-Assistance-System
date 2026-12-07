import React, { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { useAuthStore } from './store/authStore';
import { MainLayout } from './layouts/MainLayout';
import { LoginPage } from './pages/LoginPage';
import { RoleProtectedRoute } from './components/common/RoleGuard';
import { LoadingState } from './components/ui';
import { getActiveBuildPortal, getHomePathForRole } from './config/rbac';

const CitizenPortalRoutes = lazy(() =>
  import('./portals/citizen/CitizenPortalRoutes').then((m) => ({ default: m.CitizenPortalRoutes }))
);
const HospitalPortalRoutes = lazy(() =>
  import('./portals/hospital/HospitalPortalRoutes').then((m) => ({
    default: m.HospitalPortalRoutes,
  }))
);
const AdminPortalRoutes = lazy(() =>
  import('./portals/admin/AdminPortalRoutes').then((m) => ({ default: m.AdminPortalRoutes }))
);

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const AdminGovernancePage = lazy(() =>
  import('./pages/AdminGovernancePage').then((m) => ({ default: m.AdminGovernancePage }))
);
const HospitalDashboardPage = lazy(() =>
  import('./pages/HospitalDashboardPage').then((m) => ({ default: m.HospitalDashboardPage }))
);
const CitizenDashboardPage = lazy(() =>
  import('./pages/CitizenDashboardPage').then((m) => ({ default: m.CitizenDashboardPage }))
);
const LiveEmergenciesPage = lazy(() =>
  import('./pages/LiveEmergenciesPage').then((m) => ({ default: m.LiveEmergenciesPage }))
);
const HospitalsPage = lazy(() =>
  import('./pages/HospitalsPage').then((m) => ({ default: m.HospitalsPage }))
);
const AmbulancesPage = lazy(() =>
  import('./pages/AmbulancesPage').then((m) => ({ default: m.AmbulancesPage }))
);
const RespondersPage = lazy(() =>
  import('./pages/RespondersPage').then((m) => ({ default: m.RespondersPage }))
);
const PatientsPage = lazy(() =>
  import('./pages/PatientsPage').then((m) => ({ default: m.PatientsPage }))
);
const DevicesPage = lazy(() =>
  import('./pages/DevicesPage').then((m) => ({ default: m.DevicesPage }))
);
const AiTriagePage = lazy(() =>
  import('./pages/AiTriagePage').then((m) => ({ default: m.AiTriagePage }))
);
const AuditLogsPage = lazy(() =>
  import('./pages/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const SimulationPage = lazy(() =>
  import('./pages/SimulationPage').then((m) => ({ default: m.SimulationPage }))
);

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

const RoleHomeRedirect: React.FC = () => {
  const { user } = useAuthStore();
  const buildPortal = getActiveBuildPortal();
  return <Navigate to={getHomePathForRole(user?.role, buildPortal)} replace />;
};

const UnifiedPortalRoutes: React.FC = () => (
  <Suspense fallback={<LoadingState message="Loading portal workspace..." />}>
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<RoleHomeRedirect />} />

        {/* Segregated Portal Entry Routes */}
        <Route
          path="/citizen"
          element={
            <RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen">
              <CitizenDashboardPage key="citizen" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/responder"
          element={
            <RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen">
              <CitizenDashboardPage key="responder" initialMode="responder" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/hospital"
          element={
            <RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital">
              <HospitalDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <DashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/admin/governance"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <AdminGovernancePage />
            </RoleProtectedRoute>
          }
        />

        {/* Operational Modules Enforced by Role */}
        <Route
          path="/emergencies"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN']}>
              <LiveEmergenciesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/hospitals"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN']}>
              <HospitalsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/ambulances"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL_STAFF']}>
              <AmbulancesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/responders"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL_STAFF']}>
              <RespondersPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/patients"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL_STAFF', 'CITIZEN']}>
              <PatientsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/devices"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL_STAFF', 'CITIZEN']}>
              <DevicesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/simulation"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN']}>
              <SimulationPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/ai-triage"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN']}>
              <AiTriagePage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/audit-logs"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <AuditLogsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN']}>
              <SettingsPage />
            </RoleProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  </Suspense>
);

export const App: React.FC = () => {
  const { checkAuth } = useAuthStore();
  const buildPortal = getActiveBuildPortal();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/*"
          element={
            <ProtectedRoute>
              <Suspense fallback={<LoadingState message="Loading segregated portal..." />}>
                {buildPortal === 'citizen' ? (
                  <CitizenPortalRoutes />
                ) : buildPortal === 'hospital' ? (
                  <HospitalPortalRoutes />
                ) : buildPortal === 'admin' ? (
                  <AdminPortalRoutes />
                ) : (
                  <UnifiedPortalRoutes />
                )}
              </Suspense>
            </ProtectedRoute>
          }
        />
      </Routes>
      <Analytics />
    </BrowserRouter>
  );
};

export default App;
