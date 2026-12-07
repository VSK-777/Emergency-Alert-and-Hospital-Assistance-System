import React, { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from '../../layouts/MainLayout';
import { RoleProtectedRoute } from '../../components/common/RoleGuard';
import { LoadingState } from '../../components/ui';

const HospitalDashboardPage = lazy(() =>
  import('../../pages/HospitalDashboardPage').then((m) => ({ default: m.HospitalDashboardPage }))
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
const SettingsPage = lazy(() =>
  import('../../pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const PortalLoading = () => <LoadingState message="Loading Hospital Staff Portal..." />;

/**
 * Standalone segregated router for the Hospital Staff Website (`VITE_PORTAL=hospital`).
 */
export const HospitalPortalRoutes: React.FC = () => (
  <Suspense fallback={<PortalLoading />}>
    <Routes>
      <Route element={<MainLayout />}>
        <Route
          path="/"
          element={
            <RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital">
              <HospitalDashboardPage />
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
          path="/emergencies"
          element={
            <RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital">
              <LiveEmergenciesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/hospitals"
          element={
            <RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital">
              <HospitalsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/ambulances"
          element={
            <RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital">
              <AmbulancesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/responders"
          element={
            <RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital">
              <RespondersPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/patients"
          element={
            <RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital">
              <PatientsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/devices"
          element={
            <RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital">
              <DevicesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/ai-triage"
          element={
            <RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital">
              <AiTriagePage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/simulation"
          element={
            <RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital">
              <SimulationPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital">
              <SettingsPage />
            </RoleProtectedRoute>
          }
        />

        {/* Explicit access boundaries for non-hospital portals */}
        <Route
          path="/citizen/*"
          element={<RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen"><div /></RoleProtectedRoute>}
        />
        <Route
          path="/responder/*"
          element={<RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen"><div /></RoleProtectedRoute>}
        />
        <Route
          path="/admin/*"
          element={<RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin"><div /></RoleProtectedRoute>}
        />
        <Route
          path="/audit-logs"
          element={<RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin"><div /></RoleProtectedRoute>}
        />

        <Route path="*" element={<Navigate to="/hospital" replace />} />
      </Route>
    </Routes>
  </Suspense>
);
