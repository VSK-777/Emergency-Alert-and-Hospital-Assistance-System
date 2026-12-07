import React, { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from '../../layouts/MainLayout';
import { RoleProtectedRoute } from '../../components/common/RoleGuard';
import { LoadingState } from '../../components/ui';

const CitizenDashboardPage = lazy(() =>
  import('../../pages/CitizenDashboardPage').then((m) => ({ default: m.CitizenDashboardPage }))
);
const LiveEmergenciesPage = lazy(() =>
  import('../../pages/LiveEmergenciesPage').then((m) => ({ default: m.LiveEmergenciesPage }))
);
const PatientsPage = lazy(() =>
  import('../../pages/PatientsPage').then((m) => ({ default: m.PatientsPage }))
);
const DevicesPage = lazy(() =>
  import('../../pages/DevicesPage').then((m) => ({ default: m.DevicesPage }))
);
const HospitalsPage = lazy(() =>
  import('../../pages/HospitalsPage').then((m) => ({ default: m.HospitalsPage }))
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

const PortalLoading = () => <LoadingState message="Loading Citizen / Patient Portal..." />;

/**
 * Standalone segregated router for the Citizen / Patient Website (`VITE_PORTAL=citizen`).
 * Treats Patient and Citizen as a unified identity and includes Field Responder Mode.
 */
export const CitizenPortalRoutes: React.FC = () => (
  <Suspense fallback={<PortalLoading />}>
    <Routes>
      <Route element={<MainLayout />}>
        <Route
          path="/"
          element={
            <RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen">
              <CitizenDashboardPage key="citizen-home" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/citizen"
          element={
            <RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen">
              <CitizenDashboardPage key="citizen" initialMode="citizen" />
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
          path="/emergencies"
          element={
            <RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen">
              <LiveEmergenciesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/patients"
          element={
            <RoleProtectedRoute allowedRoles={['CITIZEN']} requiredPortal="citizen">
              <PatientsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/devices"
          element={
            <RoleProtectedRoute allowedRoles={['CITIZEN']} requiredPortal="citizen">
              <DevicesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/hospitals"
          element={
            <RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen">
              <HospitalsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/ai-triage"
          element={
            <RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen">
              <AiTriagePage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/simulation"
          element={
            <RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen">
              <SimulationPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <RoleProtectedRoute allowedRoles={['CITIZEN', 'RESPONDER']} requiredPortal="citizen">
              <SettingsPage />
            </RoleProtectedRoute>
          }
        />

        {/* Explicit access boundaries for non-citizen portals */}
        <Route
          path="/hospital/*"
          element={<RoleProtectedRoute allowedRoles={['HOSPITAL_STAFF']} requiredPortal="hospital"><div /></RoleProtectedRoute>}
        />
        <Route
          path="/admin/*"
          element={<RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin"><div /></RoleProtectedRoute>}
        />
        <Route
          path="/audit-logs"
          element={<RoleProtectedRoute allowedRoles={['ADMIN']} requiredPortal="admin"><div /></RoleProtectedRoute>}
        />
        <Route
          path="/ambulances"
          element={<RoleProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL_STAFF']}><div /></RoleProtectedRoute>}
        />
        <Route
          path="/responders"
          element={<RoleProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL_STAFF']}><div /></RoleProtectedRoute>}
        />

        <Route path="*" element={<Navigate to="/citizen" replace />} />
      </Route>
    </Routes>
  </Suspense>
);
