import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  HeartHandshake,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { responderApi } from '../api/responders';
import { useAuthStore } from '../store/authStore';
import { useEmergencyStore } from '../store/emergencyStore';
import type { EmergencyIncident, Responder } from '../types';
import { StatusBadge } from '../components/common/Badge';
import { LiveEmergencyMap } from '../components/map/LiveEmergencyMap';
import { getInitialPresentGps, resolvePresentGps } from '../utils/liveGps';
import {
  buttonClasses,
  EmergencyAlertBanner,
  EmptyState,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../components/ui';
import { cn } from '../utils/cn';

const MISSION_STAGES = [
  { code: 'ACCEPTED', label: 'Accepted' },
  { code: 'EN_ROUTE', label: 'En Route' },
  { code: 'ARRIVED', label: 'Arrived' },
  { code: 'ASSISTANCE_STARTED', label: 'Assisting' },
  { code: 'COMPLETED', label: 'Completed' },
];

interface ResponderDashboardPageProps {
  embedded?: boolean;
}

export const ResponderDashboardPage: React.FC<ResponderDashboardPageProps> = ({
  embedded = false,
}) => {
  const { user } = useAuthStore();
  const sseActiveIncidents = useEmergencyStore((s) => s.activeIncidents);
  const [responder, setResponder] = useState<Responder | null>(null);
  const [activeAssignment, setActiveAssignment] = useState<EmergencyIncident | null>(null);
  const [nearbyAlerts, setNearbyAlerts] = useState<EmergencyIncident[]>([]);
  const [isAvailable, setIsAvailable] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const fetchResponderData = async () => {
    setActionError(null);
    try {
      const [data, alerts] = await Promise.all([
        responderApi.getMyProfile(),
        responderApi.getNearbyEmergencies(),
      ]);

      if (data.responder) {
        setResponder(data.responder);
        setIsAvailable(data.responder.isAvailable);
      }
      setActiveAssignment(data.activeAssignment || null);
      setNearbyAlerts(alerts || []);
    } catch (err) {
      console.error('Failed to load responder dashboard:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchResponderData();
    const interval = setInterval(fetchResponderData, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (sseActiveIncidents.length > 0) {
      fetchResponderData();
    }
  }, [sseActiveIncidents]);

  const handleToggleAvailability = async () => {
    const nextState = !isAvailable;
    setIsAvailable(nextState);
    setActionError(null);
    try {
      const gps = await resolvePresentGps({ timeoutMs: 4500 });
      const lat =
        gps?.lat ?? (responder?.latitude && responder?.longitude ? responder.latitude : null);
      const lng =
        gps?.lng ?? (responder?.latitude && responder?.longitude ? responder.longitude : null);

      if (lat == null || lng == null) {
        setIsAvailable(!nextState);
        setActionError(
          'Location access is required to broadcast live responder availability (no hardcoded coordinates).'
        );
        return;
      }

      const updated = await responderApi.updateAvailability(nextState, lat, lng);
      setResponder(updated);
    } catch {
      setIsAvailable(!nextState);
      setActionError('Failed to update availability status.');
    }
  };

  const handleClaimAlert = async (incidentId: string) => {
    setActionError(null);
    try {
      const claimed = await responderApi.claimAssignment(incidentId);
      setActiveAssignment(claimed);
      setNearbyAlerts((prev) => prev.filter((a) => a.id !== incidentId));
      setActionSuccess('Emergency mission claimed! Proceed to the incident location.');
      setTimeout(() => setActionSuccess(null), 4500);
    } catch (err: any) {
      setActionError(err.response?.data?.message || 'Incident already claimed or unavailable.');
      fetchResponderData();
    }
  };

  const handleDeclineAlert = async (incidentId: string) => {
    try {
      await responderApi.declineAssignment(incidentId, 'Responder declined alert');
      setNearbyAlerts((prev) => prev.filter((a) => a.id !== incidentId));
    } catch (err) {
      console.error('Failed to decline alert:', err);
    }
  };

  const handleUpdateMissionStatus = async (status: string) => {
    if (!activeAssignment) return;
    try {
      const updated = await responderApi.updateMissionStatus(activeAssignment.id, status);
      if (status === 'COMPLETED' || status === 'UNABLE_TO_ASSIST') {
        setActiveAssignment(null);
        fetchResponderData();
      } else {
        setActiveAssignment(updated);
      }
    } catch {
      setActionError('Failed to update mission status.');
    }
  };

  const currentStageIndex = activeAssignment
    ? MISSION_STAGES.findIndex(
        (s) => s.code === (activeAssignment.responderAcceptanceStatus || 'ACCEPTED')
      )
    : -1;

  if (isLoading && !responder && nearbyAlerts.length === 0) {
    return <LoadingState message="Loading responder dispatch console..." />;
  }

  return (
    <div className="space-y-6">
      {/* Header & Availability Bar */}
      {!embedded ? (
        <PageHeader
          title={user?.fullName || 'First Responder'}
          description={`${responder?.organization || 'VVIT NSS Unit Volunteer'} · ${
            responder?.specialization || 'Community Emergency First Responder'
          }`}
          icon={<HeartHandshake className="h-5 w-5 text-[#10B981]" />}
          badge={
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {responder?.verificationStatus || 'VERIFIED VOLUNTEER'}
            </span>
          }
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5">
                <div className="text-left">
                  <p className="text-xs font-bold text-[var(--text-primary)] leading-none">
                    {isAvailable ? 'Available' : 'Off-Duty'}
                  </p>
                  <p className="text-[10px] text-[var(--text-secondary)] mt-0.5 leading-none">
                    {isAvailable ? 'Receiving dispatch alerts' : 'Alerts paused'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isAvailable}
                  aria-label="Toggle responder availability"
                  onClick={handleToggleAvailability}
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors',
                    isAvailable ? 'bg-[#10B981]' : 'bg-slate-300 dark:bg-slate-700'
                  )}
                >
                  <span
                    className={cn(
                      'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition',
                      isAvailable ? 'translate-x-5' : 'translate-x-0'
                    )}
                  />
                </button>
              </div>

              <SecondaryButton
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={fetchResponderData}
              >
                Refresh
              </SecondaryButton>
            </div>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#10B981]/15 text-[#10B981]">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Field Responder Dispatch Mode
                </p>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-900/60 bg-emerald-100/80 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  {responder?.verificationStatus || 'VERIFIED VOLUNTEER'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {responder?.organization || 'VVIT NSS Unit Volunteer'} ·{' '}
                {responder?.specialization || 'Community Emergency First Responder'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5">
              <div className="text-left">
                <p className="text-xs font-bold text-[var(--text-primary)] leading-none">
                  {isAvailable ? 'Available' : 'Off-Duty'}
                </p>
                <p className="text-[10px] text-[var(--text-secondary)] mt-0.5 leading-none">
                  {isAvailable ? 'Receiving alerts' : 'Alerts paused'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isAvailable}
                aria-label="Toggle responder availability"
                onClick={handleToggleAvailability}
                className={cn(
                  'relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors',
                  isAvailable ? 'bg-[#10B981]' : 'bg-slate-300 dark:bg-slate-700'
                )}
              >
                <span
                  className={cn(
                    'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition',
                    isAvailable ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </button>
            </div>

            <SecondaryButton
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={fetchResponderData}
            >
              Refresh
            </SecondaryButton>
          </div>
        </div>
      )}

      {actionError && (
        <EmergencyAlertBanner
          tone="danger"
          badgeText="NOTICE"
          title="Mission update error"
          description={actionError}
        />
      )}

      {actionSuccess && (
        <EmergencyAlertBanner
          tone="success"
          badgeText="CLAIMED"
          title="Emergency Mission Active"
          description={actionSuccess}
        />
      )}

      {/* Active Rescue Assignment */}
      {activeAssignment && (
        <EmergencyAlertBanner
          tone="success"
          badgeText="ACTIVE RESCUE ASSIGNMENT"
          title={activeAssignment.patientName || 'Emergency Patient in Distress'}
          description={activeAssignment.detectionReason || 'Critical incident reported nearby'}
          actions={
            <>
              <a
                href={(() => {
                  const stored = getInitialPresentGps();
                  const origLat = responder?.latitude ?? stored?.lat;
                  const origLng = responder?.longitude ?? stored?.lng;
                  return origLat != null && origLng != null
                    ? `https://www.openstreetmap.org/directions?from=${origLat},${origLng}&to=${activeAssignment.latitude},${activeAssignment.longitude}`
                    : `https://www.openstreetmap.org/?mlat=${activeAssignment.latitude}&mlon=${activeAssignment.longitude}#map=16/${activeAssignment.latitude}/${activeAssignment.longitude}`;
                })()}
                target="_blank"
                rel="noreferrer"
                className={buttonClasses({ variant: 'success', size: 'sm' })}
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>Navigate to Patient</span>
              </a>
              <SecondaryButton
                size="sm"
                tone="danger"
                onClick={() => handleUpdateMissionStatus('UNABLE_TO_ASSIST')}
              >
                Release Assignment
              </SecondaryButton>
            </>
          }
        >
          {/* Patient Clinical Snapshot */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-2">
            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-3">
              <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)] block">
                Blood Group
              </span>
              <span className="mt-1 font-bold text-[#10B981] block">
                {activeAssignment.bloodGroup || 'Unknown'}
              </span>
            </div>
            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-3">
              <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)] block">
                Allergies
              </span>
              <span className="mt-1 font-semibold text-[#DC2626] dark:text-rose-300 block">
                {activeAssignment.allergies || 'None recorded'}
              </span>
            </div>
            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-3">
              <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)] block">
                Medical Conditions
              </span>
              <span className="mt-1 font-medium text-[var(--text-primary)] block">
                {activeAssignment.medicalConditions || 'None recorded'}
              </span>
            </div>
            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-3">
              <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)] block">
                Patient Contact
              </span>
              {activeAssignment.patientPhone ? (
                <a
                  href={`tel:${activeAssignment.patientPhone}`}
                  className="mt-1 font-bold text-[#2563EB] dark:text-[#38BDF8] hover:underline flex items-center gap-1 font-mono"
                >
                  <Phone className="h-3 w-3" />
                  {activeAssignment.patientPhone}
                </a>
              ) : (
                <span className="mt-1 text-[var(--text-secondary)] block">Phone unlisted</span>
              )}
            </div>
          </div>

          {/* 5-Stage Mission Pipeline */}
          <div className="space-y-2.5 pt-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Mission Lifecycle Progress
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {MISSION_STAGES.map((stage, idx) => {
                const isPassed = currentStageIndex >= idx;
                const isCurrent = currentStageIndex === idx;
                return (
                  <button
                    key={stage.code}
                    type="button"
                    onClick={() => handleUpdateMissionStatus(stage.code)}
                    className={cn(
                      'rounded-lg border p-2.5 text-center transition-colors',
                      isCurrent
                        ? 'border-[#10B981] bg-[#10B981] text-white font-bold'
                        : isPassed
                        ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200'
                        : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    )}
                  >
                    <span className="block text-[10px] opacity-80">Step {idx + 1}</span>
                    <span className="block text-xs font-bold mt-0.5">{stage.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </EmergencyAlertBanner>
      )}

      {/* Live SOS & Nearby Alerts Map */}
      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#DC2626]" />
              Live SOS &amp; Responder Navigation Map
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Real-time SOS pins triggered from live phone, web, hardware, or simulation coordinates.
            </p>
          </div>
        </div>
        <LiveEmergencyMap
          incidents={[...(activeAssignment ? [activeAssignment] : []), ...nearbyAlerts]}
          userLocation={
            responder?.latitude && responder?.longitude
              ? { lat: responder.latitude, lng: responder.longitude }
              : getInitialPresentGps()
          }
          height="320px"
        />
      </section>

      {/* Nearby Emergency Dispatch Queue */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-[#DC2626]" />
              Eligible Nearby Emergency Incidents ({nearbyAlerts.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Unclaimed emergencies within your community perimeter awaiting bystander first aid
            </p>
          </div>
          {responder && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Award className="h-3.5 w-3.5 text-[#F59E0B]" />
              {responder.skills || 'First Aid Certified'}
            </span>
          )}
        </div>

        {nearbyAlerts.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5 text-[#10B981]" />}
            title="No unclaimed incidents nearby"
            description="Standing by on the live dispatch grid. You will be notified immediately if an emergency occurs near your location."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {nearbyAlerts.map((alert) => (
              <article
                key={alert.id}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
                        #{alert.id.slice(0, 10)}
                      </span>
                      <StatusBadge status={alert.source} variant="source" />
                    </div>
                    <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                      {new Date(alert.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    {alert.detectionReason}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Victim:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {alert.patientName || 'Citizen User'}
                    </strong>{' '}
                    · Blood Group:{' '}
                    <strong className="text-[#10B981]">{alert.bloodGroup || 'O+'}</strong>
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--border-color)] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    Within response radius
                  </span>

                  <div className="flex items-center gap-2">
                    <SecondaryButton size="sm" onClick={() => handleDeclineAlert(alert.id)}>
                      Decline
                    </SecondaryButton>
                    <PrimaryButton
                      size="sm"
                      variant="success"
                      onClick={() => handleClaimAlert(alert.id)}
                    >
                      Accept Assignment
                    </PrimaryButton>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
