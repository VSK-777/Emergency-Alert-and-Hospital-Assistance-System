import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Ambulance as AmbulanceIcon,
  Building2,
  CheckCircle2,
  Cpu,
  Crosshair,
  FlaskConical,
  HeartHandshake,
  HeartPulse,
  MapPin,
  PhoneCall,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../utils/cn';
import { ResponderDashboardPage } from './ResponderDashboardPage';
import { useAuthStore } from '../store/authStore';
import { useEmergencyStore } from '../store/emergencyStore';
import { emergencyApi } from '../api/emergencies';
import { hospitalApi } from '../api/hospitals';
import { contactApi } from '../api/contacts';
import { deviceApi } from '../api/devices';
import { getInitialPresentGps, resolvePresentGps, saveLiveGps } from '../utils/liveGps';
import type {
  EmergencyContact,
  EmergencyIncident,
  HardwareDevice,
  HardwareTelemetry,
  Hospital,
} from '../types';
import { LiveEmergencyMap } from '../components/map/LiveEmergencyMap';
import { StatusBadge } from '../components/common/Badge';
import {
  buttonClasses,
  ConfirmationDialog,
  EmergencyAlertBanner,
  EmptyState,
  HardwareStatusCard,
  HospitalCard,
  MedicalInformationCard,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../components/ui';

function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

interface CitizenDashboardPageProps {
  initialMode?: 'citizen' | 'responder';
}

export const CitizenDashboardPage: React.FC<CitizenDashboardPageProps> = ({
  initialMode,
}) => {
  const { user } = useAuthStore();
  const isResponderRole = user?.role === 'RESPONDER';
  const [activeTab, setActiveTab] = useState<'citizen' | 'responder'>(
    initialMode ?? (isResponderRole ? 'responder' : 'citizen')
  );
  const offlineIncidents = useEmergencyStore((s) => s.offlineIncidents);
  const triggerOfflineSosIncident = useEmergencyStore((s) => s.triggerOfflineSosIncident);
  const cancelStoreIncident = useEmergencyStore((s) => s.cancelIncident);
  const initialGps = useMemo(() => getInitialPresentGps(), []);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(
    initialGps ? { lat: initialGps.lat, lng: initialGps.lng } : null
  );
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(
    initialGps?.accuracy ?? null
  );
  const [isUsingCachedCoords, setIsUsingCachedCoords] = useState(Boolean(initialGps));

  const [activeEmergency, setActiveEmergency] = useState<EmergencyIncident | null>(null);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [pairedDevice, setPairedDevice] = useState<HardwareDevice | null>(null);
  const [latestTelemetry, setLatestTelemetry] = useState<HardwareTelemetry | null>(null);

  const [isTriggeringSos, setIsTriggeringSos] = useState(false);
  const [sosFeedbackError, setSosFeedbackError] = useState<string | null>(null);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const mapSectionRef = useRef<HTMLDivElement | null>(null);

  const refreshGpsLocation = useCallback(async () => {
    const resolved = await resolvePresentGps({ timeoutMs: 4500 });
    if (!resolved) {
      return;
    }
    setUserLocation({ lat: resolved.lat, lng: resolved.lng });
    setLocationAccuracy(resolved.accuracy ?? null);
    setIsUsingCachedCoords(!resolved.isGpsLive);
  }, []);

  useEffect(() => {
    refreshGpsLocation();
  }, [refreshGpsLocation]);

  const loadData = useCallback(async () => {
    try {
      const [myIncidents, fetchedHospitals, userContacts, devices] = await Promise.all([
        emergencyApi.getMyIncidents().catch(() => [] as EmergencyIncident[]),
        hospitalApi
          .getHospitals(userLocation?.lat, userLocation?.lng)
          .catch(() => [] as Hospital[]),
        contactApi.getContacts().catch(() => [] as EmergencyContact[]),
        deviceApi.getDevices().catch(() => [] as HardwareDevice[]),
      ]);

      const ongoing =
        myIncidents.find((inc) => inc.status !== 'RESOLVED' && inc.status !== 'CANCELLED') ||
        offlineIncidents.find((inc) => inc.status !== 'RESOLVED' && inc.status !== 'CANCELLED') ||
        null;
      setActiveEmergency(ongoing);

      setHospitals(fetchedHospitals);
      setContacts(userContacts);

      const myDevice =
        devices.find(
          (d) =>
            (d.deviceType === 'ESP32_TRIAGE' || d.deviceType === 'SMARTWATCH') && d.isActive
        ) || null;
      setPairedDevice(myDevice);

      if (myDevice) {
        deviceApi
          .getLatestTelemetry(myDevice.deviceIdentifier)
          .then((t) => setLatestTelemetry(t))
          .catch(() => {});
      }
    } catch (err) {
      console.error('Failed to load citizen dashboard data:', err);
    }
  }, [userLocation?.lat, userLocation?.lng, offlineIncidents]);

  useEffect(() => {
    loadData();

    let cancelled = false;
    let source: EventSource | null = null;
    emergencyApi
      .createSseSource()
      .then((es) => {
        if (cancelled) {
          es.close();
          return;
        }
        source = es;
        es.addEventListener('HARDWARE_TELEMETRY', (e: MessageEvent) => {
          try {
            const telem: HardwareTelemetry = JSON.parse(e.data);
            setLatestTelemetry(telem);
          } catch {}
        });
        es.addEventListener('EMERGENCY_ALERT', (e: MessageEvent) => {
          try {
            const inc: EmergencyIncident = JSON.parse(e.data);
            if (inc.status === 'RESOLVED' || inc.status === 'CANCELLED') {
              setActiveEmergency((prev) => (prev?.id === inc.id ? null : prev));
            } else {
              setActiveEmergency(inc);
            }
          } catch {}
        });
      })
      .catch(() => {});

    const interval = setInterval(loadData, 8000);
    return () => {
      cancelled = true;
      if (source) source.close();
      clearInterval(interval);
    };
  }, [loadData]);

  const sortedHospitals = useMemo(() => {
    return hospitals
      .map((h) => ({
        hospital: h,
        distanceKm:
          typeof h.distanceKm === 'number'
            ? h.distanceKm
            : userLocation
            ? haversineDistanceKm(userLocation.lat, userLocation.lng, h.latitude, h.longitude)
            : null,
      }))
      .sort((a, b) => (a.distanceKm ?? Number.MAX_SAFE_INTEGER) - (b.distanceKm ?? Number.MAX_SAFE_INTEGER));
  }, [hospitals, userLocation]);

  const handleTriggerEmergencySos = async () => {
    setIsTriggeringSos(true);
    setSosFeedbackError(null);

    const resolvedGps = await resolvePresentGps({ timeoutMs: 3500 });
    const coords =
      resolvedGps ??
      (userLocation ? { lat: userLocation.lat, lng: userLocation.lng, accuracy: locationAccuracy, isGpsLive: false } : null);

    if (!coords) {
      setIsTriggeringSos(false);
      setSosFeedbackError(
        'Live device GPS is required before dispatching an SOS (no hardcoded coordinates). Please allow browser location access and click Update GPS.'
      );
      return;
    }

    if (coords.isGpsLive) {
      saveLiveGps(coords);
      setIsUsingCachedCoords(false);
    }
    setUserLocation({ lat: coords.lat, lng: coords.lng });
    setLocationAccuracy(coords.accuracy ?? null);

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('OFFLINE_MODE');
      }
      const incident = await emergencyApi.createIncident({
        source: 'MOBILE_SOS',
        latitude: coords.lat,
        longitude: coords.lng,
        accuracyMeters: coords.accuracy || 15,
        detectionReason: 'Citizen Manual SOS Alert Activation (Present GPS)',
      });
      setActiveEmergency(incident);
      mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await loadData();
    } catch (err: any) {
      const status = err?.response?.status as number | undefined;
      // Offline or unreachable backend: save offline SOS at present GPS
      if (!status || status >= 500 || err?.message === 'OFFLINE_MODE') {
        const offlineInc = triggerOfflineSosIncident({
          source: 'MANUAL_WEB',
          latitude: coords.lat,
          longitude: coords.lng,
          accuracyMeters: coords.accuracy || 15,
          detectionReason: 'Citizen Manual SOS Alert Activation (Present GPS)',
          patientName: user?.fullName,
          bloodGroup: user?.bloodGroup,
        });
        setActiveEmergency(offlineInc);
        mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        setSosFeedbackError(
          err.response?.data?.message || 'Failed to dispatch SOS alert. Please try again.'
        );
      }
    } finally {
      setIsTriggeringSos(false);
    }
  };

  const handleConfirmCancelIncident = async () => {
    if (!activeEmergency) return;
    setIsCancelling(true);
    try {
      await cancelStoreIncident(activeEmergency.id);
      setActiveEmergency(null);
      setCancelDialogOpen(false);
      await loadData();
    } catch (err: any) {
      setSosFeedbackError(err.response?.data?.message || 'Unable to cancel active emergency.');
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Location Telemetry */}
      <PageHeader
        title={`Welcome, ${user?.fullName || 'Citizen / Patient Member'}`}
        description="Unified Citizen & Patient emergency SOS, live Accident Zone map, hardware monitoring, Digital Medical ID, and Field Responder mode."
        icon={<HeartPulse className="h-5 w-5 text-[#2563EB]" />}
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-mono text-[var(--text-secondary)]">
            <MapPin className="h-3 w-3 text-[#16B8C8]" />
            {userLocation
              ? `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)} (${isUsingCachedCoords ? 'Cached GPS' : 'GPS Live'})`
              : 'Awaiting GPS Lock'}
          </span>
        }
        actions={
          <>
            <Link
              to="/simulation"
              className={buttonClasses({ variant: 'secondary', tone: 'blue', size: 'sm' })}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span>Simulation Lab</span>
            </Link>
            <SecondaryButton
              size="sm"
              leftIcon={<Crosshair className="h-3.5 w-3.5" />}
              onClick={refreshGpsLocation}
            >
              Update GPS
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              leftIcon={<MapPin className="h-3.5 w-3.5" />}
              onClick={() => mapSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
            >
              View Map
            </SecondaryButton>
          </>
        }
      />

      {/* Unified Citizen / Patient Portal Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('citizen')}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
              activeTab === 'citizen'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]'
            )}
          >
            <HeartPulse className="h-3.5 w-3.5" />
            <span>Citizen / Patient Care &amp; SOS</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('responder')}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
              activeTab === 'responder'
                ? 'bg-[#10B981] text-white shadow-xs'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]'
            )}
          >
            <HeartHandshake className="h-3.5 w-3.5" />
            <span>Field Responder Mode</span>
            {isResponderRole && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                  activeTab === 'responder'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                )}
              >
                ACTIVE ROLE
              </span>
            )}
          </button>
        </div>

        <span className="px-2.5 text-[11px] font-medium text-[var(--text-secondary)]">
          Citizen &amp; Patient Unified Portal
        </span>
      </div>

      {activeTab === 'responder' ? (
        isResponderRole ? (
          <ResponderDashboardPage embedded />
        ) : (
          <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-[#10B981]">
                <HeartHandshake className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Integrated Responder Workspace
                </span>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Field Responder Dispatch is Controlled by Responder Certification
                </h2>
                <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                  Patients and Citizens share this single unified portal for personal SOS, Medical ID, and ESP32 wearables. Verified NSS / community volunteers also operate inside this same portal via Field Responder Mode.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)]/50 p-3.5 space-y-1">
                <p className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                  Current Account Scope ({user?.role || 'CITIZEN'})
                </p>
                <p className="text-[var(--text-secondary)]">
                  You have full access to SOS triggering, offline GPS queueing, Accident Zones, Digital Medical ID, and personal hardware telemetry.
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)]/50 p-3.5 space-y-1">
                <p className="font-bold text-[var(--text-primary)]">
                  Want to Claim Nearby Citizen SOS Alerts?
                </p>
                <p className="text-[var(--text-secondary)]">
                  Sign in with a Volunteer First Responder account (or ask a System Admin to assign the <span className="font-mono">RESPONDER</span> role in Governance) to unlock live dispatch claiming here.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <PrimaryButton size="sm" onClick={() => setActiveTab('citizen')}>
                Return to Citizen / Patient Care &amp; SOS
              </PrimaryButton>
              <Link
                to="/settings"
                className={buttonClasses({ variant: 'secondary', size: 'sm' })}
              >
                View My Profile Role
              </Link>
            </div>
          </section>
        )
      ) : (
        <div className="space-y-6">
          {sosFeedbackError && (
        <EmergencyAlertBanner
          tone="warning"
          badgeText="DISPATCH NOTICE"
          title="Unable to complete SOS request"
          description={sosFeedbackError}
          actions={
            <SecondaryButton size="sm" onClick={() => setSosFeedbackError(null)}>
              Dismiss
            </SecondaryButton>
          }
        />
      )}

      {/* Priority Emergency Action Row */}
      {activeEmergency ? (
        <EmergencyAlertBanner
          tone="danger"
          badgeText="ACTIVE EMERGENCY DISPATCH"
          title={`Incident #${activeEmergency.id.slice(0, 10)} is currently ${activeEmergency.status.replace(/_/g, ' ')}`}
          description={
            activeEmergency.detectionReason ||
            'Emergency notification transmitted with live GPS coordinates and your Digital Medical ID.'
          }
          actions={
            <>
              <Link
                to="/emergencies"
                className={buttonClasses({ variant: 'primary', size: 'sm' })}
              >
                <Radio className="h-3.5 w-3.5" />
                <span>Track Live Status</span>
              </Link>
              <SecondaryButton
                size="sm"
                leftIcon={<MapPin className="h-3.5 w-3.5" />}
                onClick={() =>
                  mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                }
              >
                Locate SOS on Map
              </SecondaryButton>
              <SecondaryButton
                size="sm"
                tone="danger"
                leftIcon={<XCircle className="h-3.5 w-3.5" />}
                onClick={() => setCancelDialogOpen(true)}
              >
                Cancel False Alarm
              </SecondaryButton>
            </>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
            <div className="rounded-lg border border-rose-200/70 dark:border-rose-900/50 bg-[var(--bg-surface)] p-3">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
                Current Stage
              </span>
              <div className="mt-1">
                <StatusBadge status={activeEmergency.status} />
              </div>
            </div>
            <div className="rounded-lg border border-rose-200/70 dark:border-rose-900/50 bg-[var(--bg-surface)] p-3">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
                Receiving Hospital
              </span>
              <p className="mt-1 font-semibold text-[var(--text-primary)] truncate">
                {activeEmergency.assignedHospitalName || 'Assigning closest trauma desk...'}
              </p>
            </div>
            <div className="rounded-lg border border-rose-200/70 dark:border-rose-900/50 bg-[var(--bg-surface)] p-3">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
                Responder / Ambulance
              </span>
              <p className="mt-1 font-semibold text-[var(--text-primary)] truncate">
                {activeEmergency.assignedResponderName ||
                  activeEmergency.assignedAmbulancePlate ||
                  'Alerting nearby response units'}
              </p>
            </div>
          </div>
        </EmergencyAlertBanner>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* High-Emphasis SOS Card */}
          <div className="lg:col-span-7 rounded-xl border border-[var(--border-color)] border-l-4 border-l-[#DC2626] bg-[var(--bg-surface)] p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-400 border border-rose-200 dark:border-rose-900/60">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#DC2626] dark:text-rose-300">
                    24/7 Emergency SOS
                  </span>
                  <span className="text-[11px] font-medium text-[#10B981] dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Grid Standby Ready
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                  Need Immediate Medical Assistance?
                </h2>
                <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed">
                  Triggering SOS immediately transmits your GPS location, Digital Medical ID, and
                  alert signal to nearby partner hospitals and verified community responders.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-color)]">
              <a
                href="tel:108"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <PhoneCall className="h-3.5 w-3.5 text-[#DC2626]" />
                <span>National Ambulance Helpline: 108</span>
              </a>

              <PrimaryButton
                variant="danger"
                size="lg"
                isLoading={isTriggeringSos}
                onClick={handleTriggerEmergencySos}
                leftIcon={<Radio className="h-4 w-4" />}
              >
                {isTriggeringSos ? 'Transmitting SOS...' : 'Trigger Emergency SOS'}
              </PrimaryButton>
            </div>
          </div>

          {/* Hardware Triage Card */}
          <div className="lg:col-span-5">
            <HardwareStatusCard
              device={pairedDevice}
              latestTelemetry={latestTelemetry}
              linkTo="/devices"
              className="h-full"
            />
          </div>
        </section>
      )}

      {/* Service Overview Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          to="/devices"
          className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 flex items-center gap-3.5 hover:border-[var(--border-strong)] transition-colors"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-cyan-200 dark:border-cyan-900/60 bg-cyan-50 dark:bg-cyan-950/35 text-[#16B8C8]">
            <Cpu className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--text-primary)]">Automatic Detection</p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {pairedDevice
                ? `Active on ${pairedDevice.deviceIdentifier}`
                : 'Pair ESP32 wearable triage monitor'}
            </p>
          </div>
        </Link>

        <Link
          to="/ai-triage"
          className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 flex items-center gap-3.5 hover:border-[var(--border-strong)] transition-colors"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/35 text-[#2563EB] dark:text-blue-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--text-primary)]">AI First-Aid Assistant</p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              Instant trauma stabilization & CPR guidance
            </p>
          </div>
        </Link>

        <Link
          to="/hospitals"
          className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 flex items-center gap-3.5 hover:border-[var(--border-strong)] transition-colors"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/35 text-[#10B981]">
            <AmbulanceIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              Emergency Hospitals ({sortedHospitals.length})
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              Live ICU availability & direct ER dialing
            </p>
          </div>
        </Link>
      </section>

      {/* Interactive GIS Map Container */}
      <section
        ref={mapSectionRef}
        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#2563EB] dark:text-[#16B8C8]" />
              Live Nearby Emergency & Hospital Locator Map
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Displays your location, active alerts, and verified trauma centers with offline regional map caching.
            </p>
          </div>
        </div>

        <LiveEmergencyMap
          incidents={activeEmergency ? [activeEmergency] : []}
          hospitals={hospitals}
          userLocation={userLocation}
          userLocationAccuracy={locationAccuracy}
          height="420px"
        />
      </section>

      {/* Nearby Emergency Hospitals */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#2563EB]" />
              Verified Partner Hospitals Near You
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Sorted by straight-line proximity from your current coordinates
            </p>
          </div>
          <Link
            to="/hospitals"
            className="text-xs font-semibold text-[#2563EB] dark:text-[#38BDF8] hover:underline"
          >
            Full Hospital Directory →
          </Link>
        </div>

        {sortedHospitals.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-5 w-5" />}
            title="No nearby hospitals loaded"
            description="Check your network connection or refresh GPS telemetry."
          />
        ) : (
          <div className="grid gap-4 grid-cols-1 min-[600px]:[grid-template-columns:repeat(auto-fill,minmax(min(100%,265px),1fr))] min-[1400px]:[grid-template-columns:repeat(4,minmax(0,1fr))]">
            {sortedHospitals.map(({ hospital, distanceKm }) => (
              <HospitalCard
                key={hospital.id}
                hospital={hospital}
                distanceKm={distanceKm}
              />
            ))}
          </div>
        )}
      </section>

      {/* Digital Medical ID Card */}
      <MedicalInformationCard
        user={user}
        contacts={contacts}
        headerAction={
          <Link
            to="/patients"
            className={buttonClasses({ variant: 'secondary', tone: 'blue', size: 'sm' })}
          >
            Manage Medical ID & Contacts
          </Link>
        }
        footerAction={
          <Link
            to="/settings"
            className="text-xs font-semibold text-[#2563EB] dark:text-[#38BDF8] hover:underline"
          >
            Edit Account Details →
          </Link>
        }
      />
        </div>
      )}

      {/* Cancel False Alarm Confirmation Dialog */}
      <ConfirmationDialog
        isOpen={cancelDialogOpen}
        onClose={() => setCancelDialogOpen(false)}
        onConfirm={handleConfirmCancelIncident}
        title="Cancel Active Emergency Alert?"
        description="Confirm only if you are safe and this alert was triggered unintentionally. Dispatch units will be notified immediately."
        confirmLabel="Confirm Cancel Alert"
        cancelLabel="Keep Alert Active"
        tone="danger"
        isConfirming={isCancelling}
      />
    </div>
  );
};
