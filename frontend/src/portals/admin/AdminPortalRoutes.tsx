import React, { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from '../../layouts/MainLayout';
import { RoleProtectedRoute } from '../../components/common/RoleGuard';
import { LoadingState } from '../../components/ui';

const DashboardPage = lazy(() =>
  import('../../pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const AdminGovernancePage = lazy(() =>
  import('../../pages/AdminGovernancePage').then((m) => ({ default: m.AdminGovernancePage }))
);
const LiveEmergenciesPage = lazy(() =>
  import('../../pages/LiveEmergenciesPage').then((m) => ({ default: m.LiveEmergenciesPage }))
);
const HospitalsPage = lazy(() =>
  import('../../pages/HospitalsPage').then((m) => ({ default: m.HospitalsPage }))
);
const AmbulancesPage = lazy(() =>
  import('../../pages/AmbulancesPage').then((m) => ({ default: m.AmbulancesPage }))
);
const RespondersPage = lazy(() =>
  import('../../pages/RespondersPage').then((m) => ({ default: m.RespondersPage }))
);
const PatientsPage = lazy(() =>
  import('../../pages/PatientsPage').then((m) => ({ default: m.PatientsPage }))
);
const DevicesPage = lazy(() =>
  import('../../pages/DevicesPage').then((m) => ({ default: m.DevicesPage }))
);
const AiTriagePage = lazy(() =>
  import('../../pages/AiTriagePage').then((m) => ({ default: m.AiTriagePage }))
);
const SimulationPage = lazy(() =>
  import('../../pages/SimulationPage').then((m) => ({ default: m.SimulationPage }))
);
const AuditLogsPage = lazy(() =>
  import('../../pages/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage }))
);
const SettingsPage = lazy(() =>
  import('../../pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const PortalLoading = () => <LoadingState message="Loading System Administrator Portal..." />;

/**
 * Standalone segregated router for the System Administrator Website (`VITE_PORTAL=admin`).
 */
export const AdminPortalRoutes: React.FC = () => (
  <Suspense fallback={<PortalLoading />}>
    <Routes>
      <Route element={<MainLayout />}>
        <Route
          path="/"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <DashboardPage />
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
        <Route
          path="/emergencies"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <LiveEmergenciesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/hospitals"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <HospitalsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/ambulances"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <AmbulancesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/responders"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <RespondersPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/patients"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <PatientsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/devices"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <DevicesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/ai-triage"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <AiTriagePage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/simulation"
          element={
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <SimulationPage />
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
            <RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin">
              <SettingsPage />
            </RoleProtectedRoute>
          }
        />

        {/* Explicit access boundaries for non-admin portals */}
        <Route
          path="/citizen/*"
          element={<RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen"><div /></RoleProtectedRoute>}
        />
        <Route
          path="/responder/*"
          element={<RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen"><div /></RoleProtectedRoute>}
        />
        <Route
          path="/hospital/*"
          element={<RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital"><div /></RoleProtectedRoute>}
        />

        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  </Suspense>
);
