import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BellRing,
  Bluetooth,
  BluetoothOff,
  CheckCircle2,
  Clock,
  Cpu,
  FileCode,
  Flame,
  FlaskConical,
  Gauge,
  Heart,
  Plus,
  RefreshCw,
  Sliders,
  Trash2,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { deviceApi } from '../api/devices';
import { emergencyApi } from '../api/emergencies';
import { useAuthStore } from '../store/authStore';
import type { DetectionEvent, HardwareDevice, HardwareTelemetry } from '../types';
import { Modal } from '../components/common/Modal';
import {
  buttonClasses,
  ConfirmationDialog,
  DataTable,
  type DataTableColumn,
  EmptyState,
  FormField,
  FormInput,
  IconButton,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../components/ui';
import { cn } from '../utils/cn';

const TELEMETRY_STALE_WINDOW_MS = 20000;

export const DevicesPage: React.FC = () => {
  const { user, token } = useAuthStore();
  const [devices, setDevices] = useState<HardwareDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [events, setEvents] = useState<DetectionEvent[]>([]);
  const [latestTelemetry, setLatestTelemetry] = useState<HardwareTelemetry | null>(null);
  const [telemetryHistory, setTelemetryHistory] = useState<HardwareTelemetry[]>([]);
  const [selectedRawJson, setSelectedRawJson] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showPairModal, setShowPairModal] = useState(false);
  const [pairingDevId, setPairingDevId] = useState('CSP-Triage-V1');
  const [pairingChallenge, setPairingChallenge] = useState<string | null>(null);
  const [pairingSecret, setPairingSecret] = useState('');
  const [pairingStep, setPairingStep] = useState<'ID' | 'CLAIM' | 'SUCCESS'>('ID');
  const [provisionedToken, setProvisionedToken] = useState<string | null>(null);
  const [pairingError, setPairingError] = useState<string | null>(null);
  const [isPairingLoading, setIsPairingLoading] = useState(false);

  const [unpairTargetId, setUnpairTargetId] = useState<string | null>(null);
  const [isUnpairing, setIsUnpairing] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const isCitizen = user?.role === 'CITIZEN';

  const selectedDevice = useMemo(() => {
    if (devices.length === 0) return null;
    if (selectedDeviceId) {
      return devices.find((d) => d.deviceIdentifier === selectedDeviceId) || devices[0];
    }
    return devices.find((d) => d.deviceIdentifier === 'CSP-Triage-V1') || devices[0];
  }, [devices, selectedDeviceId]);

  const effectiveTelemetryAt =
    latestTelemetry?.createdAt || selectedDevice?.lastTelemetryAt || null;

  const isTelemetryFresh = useMemo(() => {
    if (!effectiveTelemetryAt) return false;
    return nowMs - new Date(effectiveTelemetryAt).getTime() < TELEMETRY_STALE_WINDOW_MS;
  }, [effectiveTelemetryAt, nowMs]);

  const bridgeConnected = useMemo(() => {
    if (latestTelemetry?.bridgeConnected !== undefined && latestTelemetry?.bridgeConnected !== null) {
      return latestTelemetry.bridgeConnected;
    }
    if (selectedDevice?.bridgeConnected !== undefined && selectedDevice?.bridgeConnected !== null) {
      return selectedDevice.bridgeConnected;
    }
    return false;
  }, [latestTelemetry, selectedDevice]);

  const isHardwareLive = Boolean(selectedDevice && bridgeConnected && isTelemetryFresh);
  const isTelemetryStale = Boolean(
    selectedDevice && effectiveTelemetryAt && !isTelemetryFresh && bridgeConnected
  );

  const loadData = useCallback(() => {
    setNowMs(Date.now());
    setLoadError(null);
    deviceApi
      .getDevices()
      .then((all) => {
        const scoped = isCitizen
          ? all.filter((d) => d.userId === user?.id || d.userEmail === user?.email)
          : all;
        setDevices(scoped);

        const activeId =
          selectedDeviceId && scoped.some((d) => d.deviceIdentifier === selectedDeviceId)
            ? selectedDeviceId
            : (scoped.find((d) => d.deviceIdentifier === 'CSP-Triage-V1') || scoped[0])
                ?.deviceIdentifier || null;

        if (activeId) {
          setSelectedDeviceId(activeId);
          deviceApi
            .getLatestTelemetry(activeId)
            .then((t) => setLatestTelemetry(t))
            .catch(() => {});

          deviceApi
            .getTelemetryHistory(activeId, 25)
            .then((h) => {
              if (h && h.length > 0) setTelemetryHistory([...h].reverse());
              else setTelemetryHistory([]);
            })
            .catch(() => {});
        } else {
          setLatestTelemetry(null);
          setTelemetryHistory([]);
        }
      })
      .catch((err) => {
        console.error(err);
        setLoadError('Unable to sync device telemetry from Spring Boot backend.');
      });

    deviceApi
      .getDetectionEvents()
      .then(setEvents)
      .catch(() => {});
  }, [isCitizen, selectedDeviceId, user]);

  useEffect(() => {
    loadData();
    if (!token) return;

    let cancelled = false;
    let activeSource: EventSource | null = null;

    emergencyApi
      .createSseSource()
      .then((eventSource) => {
        if (cancelled) {
          eventSource.close();
          return;
        }
        activeSource = eventSource;
        eventSource.addEventListener('HARDWARE_TELEMETRY', (e: MessageEvent) => {
          try {
            const data: HardwareTelemetry = JSON.parse(e.data);
            setNowMs(Date.now());
            const activeTarget = selectedDeviceId || 'CSP-Triage-V1';
            if (data.deviceIdentifier === activeTarget || !selectedDeviceId) {
              setLatestTelemetry(data);
              if (data.bridgeConnected !== false && data.deviceState !== 'DISCONNECTED') {
                setTelemetryHistory((prev) => [...prev.slice(-24), data]);
              }
            }
          } catch (err) {
            console.error('Failed to parse incoming hardware telemetry SSE:', err);
          }
        });
      })
      .catch((err) => {
        console.error('Failed to subscribe to hardware telemetry SSE:', err);
      });

    const interval = setInterval(loadData, 5000);
    return () => {
      cancelled = true;
      if (activeSource) activeSource.close();
      clearInterval(interval);
    };
  }, [loadData, selectedDeviceId, token]);

  const handleStartPairing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairingDevId.trim()) return;
    setIsPairingLoading(true);
    setPairingError(null);
    try {
      const challenge = await deviceApi.requestPairingChallenge('ESP32_TRIAGE');
      setPairingChallenge(challenge.challengeCode);
      setPairingSecret(challenge.claimSecret);
      setPairingStep('CLAIM');
    } catch (err: any) {
      setPairingError(
        err.response?.data?.message || err.message || 'Failed to request pairing challenge.'
      );
    } finally {
      setIsPairingLoading(false);
    }
  };

  const handleClaimDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairingDevId.trim() || !pairingChallenge || !pairingSecret.trim()) return;
    setIsPairingLoading(true);
    setPairingError(null);
    try {
      const res = await deviceApi.claimDevice(
        pairingDevId.trim(),
        pairingChallenge,
        pairingSecret.trim(),
        'ESP32_TRIAGE'
      );
      setProvisionedToken(res.rawDeviceToken);
      setPairingStep('SUCCESS');
      loadData();
    } catch (err: any) {
      setPairingError(
        err.response?.data?.message || err.message || 'Device claim failed. Verify secret code.'
      );
    } finally {
      setIsPairingLoading(false);
    }
  };

  const handleConfirmUnpair = async () => {
    if (!unpairTargetId) return;
    setIsUnpairing(true);
    try {
      await deviceApi.unpairDevice(unpairTargetId);
      setUnpairTargetId(null);
      setSelectedDeviceId(null);
      loadData();
    } finally {
      setIsUnpairing(false);
    }
  };

  const openPairFlow = () => {
    setPairingDevId('CSP-Triage-V1');
    setPairingChallenge(null);
    setPairingSecret('');
    setPairingStep('ID');
    setProvisionedToken(null);
    setPairingError(null);
    setShowPairModal(true);
  };

  const renderStatePill = (state?: string) => {
    const label = (state || 'DISCONNECTED').replace(/_/g, ' ');
    let cls =
      'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]';
    if (state === 'NORMAL_MONITORING' || state === 'BLE_CONNECTED') {
      cls =
        'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-300';
    } else if (state === 'IMPACT_CANDIDATE' || state === 'IMMOBILITY_CHECK') {
      cls =
        'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300';
    } else if (state === 'COUNTDOWN' || state === 'EMERGENCY_ALERT') {
      cls =
        'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-[#DC2626] dark:text-rose-200 animate-pulse';
    } else if (state === 'PHYSIOLOGICAL_ASSESSMENT') {
      cls =
        'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/45 text-[#2563EB] dark:text-blue-300';
    }
    return (
      <span
        className={cn(
          'inline-flex items-center rounded-md border px-2.5 py-0.5 text-[11px] font-bold',
          cls
        )}
      >
        {label}
      </span>
    );
  };

  const renderModePill = (mode?: string) => {
    if (!mode) return null;
    if (mode === 'SIMULATION') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/45 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
          <Sliders className="h-3 w-3" />
          SIMULATION MODE
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/45 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
        <Zap className="h-3 w-3" />
        REAL HARDWARE
      </span>
    );
  };

  const mpuAvailable = isHardwareLive && latestTelemetry?.mpu6050Available !== false;
  const maxAvailable = isHardwareLive && latestTelemetry?.max30102Available !== false;
  const fingerDetected = isHardwareLive && latestTelemetry?.fingerDetected === true;
  const buzzerActive = isHardwareLive && latestTelemetry?.buzzerActive === true;
  const isEmergencyState =
    isHardwareLive &&
    (latestTelemetry?.deviceState === 'COUNTDOWN' ||
      latestTelemetry?.deviceState === 'EMERGENCY_ALERT');

  const eventColumns: DataTableColumn<DetectionEvent>[] = [
    {
      key: 'eventType',
      header: 'Event Type',
      render: (evt) => (
        <span className="font-semibold text-[var(--text-primary)] flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#DC2626] shrink-0" />
          {evt.eventType}
        </span>
      ),
    },
    {
      key: 'accel',
      header: 'Peak Acceleration',
      render: (evt) => (
        <span className="font-mono font-bold text-[#DC2626] dark:text-rose-300 tabular-nums">
          {evt.accelerationMagnitude !== undefined && evt.accelerationMagnitude !== null
            ? `${evt.accelerationMagnitude.toFixed(2)} g`
            : 'Unavailable'}
        </span>
      ),
    },
    {
      key: 'stillness',
      header: 'Stillness',
      render: (evt) => (
        <span className="font-mono tabular-nums">
          {evt.postImpactInactivitySec !== undefined && evt.postImpactInactivitySec !== null
            ? `${evt.postImpactInactivitySec}s`
            : 'Unavailable'}
        </span>
      ),
    },
    {
      key: 'incident',
      header: 'Event ID',
      render: (evt) => (
        <span className="font-mono font-semibold text-[#2563EB] dark:text-[#38BDF8]">
          {evt.id ? `#${evt.id}` : 'Pending'}
        </span>
      ),
    },
    {
      key: 'timestamp',
      header: 'Timestamp',
      render: (evt) => (
        <span className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
          {evt.createdAt ? new Date(evt.createdAt).toLocaleString() : 'Unavailable'}
        </span>
      ),
    },
    {
      key: 'raw',
      header: 'Telemetry',
      align: 'right',
      render: (evt) =>
        evt.rawTelemetryJson ? (
          <SecondaryButton
            size="sm"
            leftIcon={<FileCode className="h-3.5 w-3.5" />}
            onClick={() => setSelectedRawJson(evt.rawTelemetryJson!)}
          >
            View JSON
          </SecondaryButton>
        ) : (
          <span className="text-[var(--text-secondary)]">--</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          isCitizen
            ? 'My ESP32 Hardware Triage & Physiological Monitoring'
            : 'ESP32 Hardware Triage & Telemetry Fleet'
        }
        description="Backend-verified status relayed from the physical ESP32 prototype via the mobile BLE bridge or Wi-Fi HTTPS."
        icon={<Cpu className="h-5 w-5 text-[#16B8C8]" />}
        badge={
          isEmergencyState ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-2.5 py-0.5 text-[11px] font-semibold text-[#DC2626] animate-pulse">
              <BellRing className="h-3 w-3" />
              Emergency Detected
            </span>
          ) : isHardwareLive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/45 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-pulse" />
              BLE Bridge Connected & Live
            </span>
          ) : isTelemetryStale ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/45 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              <Clock className="h-3 w-3" />
              Telemetry Stale (&gt;20s)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              <BluetoothOff className="h-3 w-3" />
              {selectedDevice ? 'Hardware Disconnected' : 'No Hardware Paired'}
            </span>
          )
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
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={loadData}
            >
              Refresh
            </SecondaryButton>
            <PrimaryButton
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openPairFlow}
            >
              Pair Hardware Device
            </PrimaryButton>
          </>
        }
      />

      {loadError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 px-4 py-3 text-xs font-medium text-[#DC2626] dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Architecture Notice & Hardware/Bridge Connection State */}
      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-color)]">
          <div className="flex items-center gap-2">
            <Bluetooth className="h-4.5 w-4.5 text-[#16B8C8]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Real-Time Hardware Connection & Bridge Status
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {renderModePill(isHardwareLive ? latestTelemetry?.operatingMode : undefined)}
            {renderStatePill(
              isHardwareLive
                ? latestTelemetry?.deviceState
                : isTelemetryStale
                ? 'TELEMETRY_STALE'
                : 'DISCONNECTED'
            )}
            <span
              className={cn(
                'inline-flex items-center rounded-md border px-2.5 py-0.5 text-[11px] font-bold',
                buzzerActive
                  ? 'border-rose-300 bg-rose-50 text-[#DC2626]'
                  : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
              )}
            >
              {buzzerActive ? 'BUZZER: ACTIVE' : 'BUZZER: SILENT'}
            </span>
          </div>
        </div>

        {/* Distinct Connectivity Breakdown Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
            <span className="text-[11px] text-[var(--text-secondary)] block">Device Identifier</span>
            <p className="font-mono font-bold text-[var(--text-primary)] mt-1">
              {selectedDevice?.deviceIdentifier || 'None paired'}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
            <span className="text-[11px] text-[var(--text-secondary)] block">BLE / Relay Bridge</span>
            <p
              className={cn(
                'font-bold mt-1',
                bridgeConnected ? 'text-[#10B981]' : 'text-[var(--text-secondary)]'
              )}
            >
              {bridgeConnected
                ? `Connected (${latestTelemetry?.transportSource || selectedDevice?.lastTransport || 'BLE_BRIDGE'})`
                : 'Disconnected'}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
            <span className="text-[11px] text-[var(--text-secondary)] block">Last Telemetry Timestamp</span>
            <p className="font-mono font-semibold text-[var(--text-primary)] mt-1">
              {effectiveTelemetryAt
                ? new Date(effectiveTelemetryAt).toLocaleString()
                : 'No telemetry yet'}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
            <span className="text-[11px] text-[var(--text-secondary)] block">Last Bridge Sync</span>
            <p className="font-mono font-semibold text-[var(--text-primary)] mt-1">
              {selectedDevice?.lastSyncedAt
                ? new Date(selectedDevice.lastSyncedAt).toLocaleString()
                : 'Unavailable'}
            </p>
          </div>
        </div>

        {!isHardwareLive && (
          <div
            className={cn(
              'rounded-lg border p-3.5 text-xs flex items-start gap-2.5',
              isTelemetryStale
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200'
                : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
            )}
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {isTelemetryStale
                  ? 'Telemetry Stale — Live Sensor Values Hidden'
                  : 'Hardware Disconnected — No Live Sensor Stream'}
              </p>
              <p className="mt-0.5">
                {isTelemetryStale
                  ? 'No fresh telemetry packet has arrived in the past 20 seconds. Historical measurements are not shown as live values.'
                  : 'Connect your ESP32 DevKit v1 prototype over Bluetooth Low Energy (0xFFF0) in the Flutter companion app to stream genuine MPU6050 and MAX30102 readings.'}
              </p>
            </div>
          </div>
        )}

        {/* Strict Live-Only Sensor Cards (MPU6050 + MAX30102 + Countdown) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Heart Rate (MAX30102)
              </span>
              <Heart className="h-4.5 w-4.5 text-[#DC2626]" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-bold font-mono text-[var(--text-primary)] tabular-nums">
                {maxAvailable &&
                fingerDetected &&
                latestTelemetry?.heartRate &&
                latestTelemetry.heartRate > 0
                  ? latestTelemetry.heartRate
                  : '--'}
              </span>
              <span className="text-xs font-semibold text-[var(--text-secondary)]">BPM</span>
            </div>
            <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
              {!isHardwareLive
                ? 'Sensor Offline / Stale'
                : !maxAvailable
                ? 'MAX30102 Unavailable'
                : !fingerDetected
                ? 'No finger on optical sensor'
                : `Valid PPG · Signal ${latestTelemetry?.signalQuality ?? '--'}%`}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Blood Oxygen (SpO2)
              </span>
              <Gauge className="h-4.5 w-4.5 text-[#16B8C8]" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-bold font-mono text-[#16B8C8] tabular-nums">
                {maxAvailable &&
                fingerDetected &&
                latestTelemetry?.spo2 &&
                latestTelemetry.spo2 > 0
                  ? `${latestTelemetry.spo2}%`
                  : '--'}
              </span>
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Sat.</span>
            </div>
            <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
              {isHardwareLive && fingerDetected
                ? `Timestamp: ${new Date(effectiveTelemetryAt!).toLocaleTimeString()}`
                : 'Awaiting valid finger PPG lock'}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                MPU6050 6-DOF IMU
              </span>
              <Flame className="h-4.5 w-4.5 text-[#F59E0B]" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-bold font-mono text-[#F59E0B] tabular-nums">
                {mpuAvailable &&
                latestTelemetry?.accelMagnitude !== null &&
                latestTelemetry?.accelMagnitude !== undefined
                  ? latestTelemetry.accelMagnitude.toFixed(2)
                  : '--'}
              </span>
              <span className="text-xs font-semibold text-[var(--text-secondary)]">|A| g</span>
            </div>
            <p className="mt-2 text-[11px] font-mono text-[var(--text-secondary)]">
              {mpuAvailable && latestTelemetry?.accelX !== null && latestTelemetry?.accelX !== undefined
                ? `X:${latestTelemetry.accelX.toFixed(2)} Y:${latestTelemetry.accelY?.toFixed(2) ?? '--'} Z:${latestTelemetry.accelZ?.toFixed(2) ?? '--'}`
                : 'MPU6050 Offline / Unavailable'}
            </p>
            {mpuAvailable &&
              latestTelemetry?.gyroMagnitude !== null &&
              latestTelemetry?.gyroMagnitude !== undefined && (
                <p className="mt-1 text-[10px] font-mono text-[var(--text-secondary)]">
                  Gyro |G|: {latestTelemetry.gyroMagnitude.toFixed(1)} °/s
                </p>
              )}
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Accident FSM / Countdown
              </span>
              <Activity className="h-4.5 w-4.5 text-[#2563EB]" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span
                className={cn(
                  'text-3xl font-bold font-mono tabular-nums',
                  isEmergencyState ? 'text-[#DC2626] animate-pulse' : 'text-[var(--text-primary)]'
                )}
              >
                {!isHardwareLive
                  ? 'Offline'
                  : latestTelemetry?.countdownSec && latestTelemetry.countdownSec > 0
                  ? `${latestTelemetry.countdownSec}s`
                  : 'Armed'}
              </span>
            </div>
            <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
              Impact &ge; 3.2g + 3s stillness trigger
            </p>
          </div>
        </div>

        {/* Live Sensor Trend Strip (Only shown for non-stale telemetry) */}
        {telemetryHistory.length > 0 && isHardwareLive && (
          <div className="pt-3 border-t border-[var(--border-color)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Recent Telemetry Stream ({telemetryHistory.length} packets)
              </span>
              <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                Latest: {effectiveTelemetryAt ? new Date(effectiveTelemetryAt).toLocaleTimeString() : '--'}
              </span>
            </div>
            <div className="h-20 flex items-end gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-2.5 overflow-x-auto">
              {telemetryHistory.map((t, idx) => {
                const mag = t.accelMagnitude ?? 0;
                const barHeight = Math.min(Math.max(mag * 18, 12), 100);
                const isImpact = mag >= 3.2;
                return (
                  <div key={idx} className="flex-1 min-w-[10px] h-full flex items-end">
                    <div
                      style={{ height: `${barHeight}%` }}
                      className={cn(
                        'w-full rounded-t transition-all',
                        isImpact ? 'bg-[#DC2626]' : 'bg-[#2563EB] dark:bg-[#16B8C8]'
                      )}
                      title={`|A|: ${t.accelMagnitude?.toFixed(2) ?? '--'}g | HR: ${t.heartRate ?? '--'} | State: ${t.deviceState}`}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Enrolled Devices */}
      <section className="space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
          Enrolled Hardware Fleet ({devices.length})
        </h2>

        {devices.length === 0 ? (
          <EmptyState
            icon={<Cpu className="h-6 w-6" />}
            title="No ESP32 Devices Enrolled"
            description="Enroll your ESP32 triage module (CSP-Triage-V1) or launch the Flutter companion app to bind physical hardware."
            action={
              <PrimaryButton
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={openPairFlow}
              >
                Pair ESP32 Device
              </PrimaryButton>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {devices.map((device) => {
              const devTs = device.lastTelemetryAt
                ? new Date(device.lastTelemetryAt).getTime()
                : null;
              const isStreaming = Boolean(
                device.bridgeConnected &&
                  devTs !== null &&
                  nowMs - devTs < TELEMETRY_STALE_WINDOW_MS
              );

              return (
                <article
                  key={device.id}
                  onClick={() => setSelectedDeviceId(device.deviceIdentifier)}
                  className={cn(
                    'rounded-xl border bg-[var(--bg-surface)] p-5 space-y-4 cursor-pointer transition-colors',
                    selectedDevice?.deviceIdentifier === device.deviceIdentifier
                      ? 'border-[#2563EB]'
                      : 'border-[var(--border-color)]'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-cyan-200 dark:border-cyan-900/60 bg-cyan-50 dark:bg-cyan-950/35 text-[#16B8C8]">
                        <Cpu className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                            {device.deviceIdentifier}
                          </h3>
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[10px] font-bold border',
                              isStreaming
                                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-300'
                                : device.bridgeConnected
                                ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300'
                                : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                            )}
                          >
                            {isStreaming
                              ? 'BRIDGE LIVE'
                              : device.bridgeConnected
                              ? 'TELEMETRY STALE'
                              : 'DISCONNECTED'}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {device.hardwareModel || 'ESP32 DevKit v1'} ·{' '}
                          <strong className="text-[var(--text-primary)]">{device.deviceType}</strong>
                        </p>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <SecondaryButton size="sm" onClick={loadData}>
                        Refresh
                      </SecondaryButton>
                      <IconButton
                        label={`Unpair ${device.deviceIdentifier}`}
                        size="sm"
                        tone="danger"
                        onClick={() => setUnpairTargetId(device.deviceIdentifier)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3 text-xs">
                    <div>
                      <span className="text-[11px] text-[var(--text-secondary)] block">
                        Assigned Patient
                      </span>
                      <p className="font-semibold text-[var(--text-primary)] truncate">
                        {device.userName || 'Unassigned'}
                      </p>
                      <p className="text-[10px] text-[var(--text-secondary)] truncate">
                        {device.userEmail || 'No email'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-secondary)] block">
                        Sensors
                      </span>
                      <p className="font-semibold text-[var(--text-primary)] truncate">
                        {device.sensors || 'MPU6050 + MAX30102'}
                      </p>
                      <p className="text-[10px] text-[var(--text-secondary)]">
                        {device.imuSamplingRate || '20Hz IMU / 5Hz BLE'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-secondary)] block">
                        BLE GATT Service
                      </span>
                      <p className="font-mono text-[10px] text-[var(--text-primary)] truncate">
                        {device.bleGattService || '0000FFF0-0000-1000-8000-00805F9B34FB'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-secondary)] block">
                        Transport
                      </span>
                      <p className="font-semibold text-[var(--text-primary)] truncate">
                        {device.lastTransport || 'BLE_BRIDGE'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Enrolled: {new Date(device.createdAt).toLocaleDateString()}</span>
                    <span>
                      Last Telemetry:{' '}
                      {device.lastTelemetryAt
                        ? new Date(device.lastTelemetryAt).toLocaleTimeString()
                        : 'None'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Hardware Trauma Events Log */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />
            Hardware Accident Detection Events ({events.length})
          </h2>
        </div>

        <DataTable
          data={events}
          columns={eventColumns}
          getRowKey={(evt) => evt.id ?? `${evt.eventType}-${evt.createdAt || 'evt'}`}
          emptyTitle="No hardware trauma events logged"
          emptyDescription="Verified impact events from ESP32 BLE or Wi-Fi will appear here."
        />
      </section>

      {/* Raw Telemetry JSON Modal */}
      {selectedRawJson && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedRawJson(null)}
          title="ESP32 Raw Telemetry Payload"
          subtitle="Unpacked packet from GATT Emergency/Telemetry characteristic"
          maxWidth="md"
        >
          <pre className="rounded-lg border border-[var(--border-color)] bg-[#080F1F] p-4 font-mono text-xs text-emerald-400 overflow-x-auto max-h-96">
            {(() => {
              try {
                return JSON.stringify(JSON.parse(selectedRawJson), null, 2);
              } catch {
                return selectedRawJson;
              }
            })()}
          </pre>
        </Modal>
      )}

      {/* Hardware Device Pairing Modal */}
      {showPairModal && (
        <Modal
          isOpen={true}
          onClose={() => {
            setShowPairModal(false);
            setPairingError(null);
          }}
          title="Pair ESP32 Hardware Triage Device"
          subtitle="Cryptographically bind physical sensor band to your medical profile"
          maxWidth="sm"
        >
          <div className="space-y-4">
            {pairingError && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 p-3 text-xs text-[#DC2626] dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{pairingError}</span>
              </div>
            )}

            {pairingStep === 'ID' && (
              <form onSubmit={handleStartPairing} className="space-y-4">
                <p className="text-xs text-[var(--text-secondary)]">
                  Enter the Device Identifier broadcast over BLE GATT Service (e.g.{' '}
                  <code className="rounded bg-[var(--bg-surface-secondary)] px-1 py-0.5 font-mono">
                    CSP-Triage-V1
                  </code>
                  ).
                </p>

                <FormField label="Device Identifier" htmlFor="pairDevId" required>
                  <FormInput
                    id="pairDevId"
                    type="text"
                    value={pairingDevId}
                    onChange={(e) => setPairingDevId(e.target.value)}
                    placeholder="e.g. CSP-Triage-V1"
                    required
                  />
                </FormField>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
                  <SecondaryButton size="sm" onClick={() => setShowPairModal(false)}>
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" size="sm" isLoading={isPairingLoading}>
                    Request Pairing Challenge
                  </PrimaryButton>
                </div>
              </form>
            )}

            {pairingStep === 'CLAIM' && (
              <form onSubmit={handleClaimDevice} className="space-y-4">
                <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/35 p-3 text-xs space-y-1">
                  <span className="font-bold text-[var(--text-primary)]">
                    Pairing Challenge Issued
                  </span>
                  <p className="font-mono text-[11px] text-[#2563EB] dark:text-blue-300 break-all">
                    Challenge Code: {pairingChallenge}
                  </p>
                </div>

                <FormField label="One-Time Claim Secret" htmlFor="pairSecret" required>
                  <FormInput
                    id="pairSecret"
                    type="text"
                    value={pairingSecret}
                    onChange={(e) => setPairingSecret(e.target.value)}
                    className="font-mono"
                    required
                  />
                </FormField>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
                  <SecondaryButton size="sm" onClick={() => setPairingStep('ID')}>
                    Back
                  </SecondaryButton>
                  <PrimaryButton
                    type="submit"
                    size="sm"
                    variant="success"
                    isLoading={isPairingLoading}
                  >
                    Complete Pairing
                  </PrimaryButton>
                </div>
              </form>
            )}

            {pairingStep === 'SUCCESS' && (
              <div className="space-y-4 text-center py-2">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/45 text-[#10B981]">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-[var(--text-primary)]">
                    Device Successfully Paired
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    {pairingDevId} is now bound to your account in Neon PostgreSQL.
                  </p>
                </div>

                {provisionedToken && (
                  <div className="rounded-lg border border-[var(--border-color)] bg-[#080F1F] p-3 text-left space-y-1">
                    <span className="text-[10px] uppercase font-bold text-slate-400">
                      Provisioned Device Auth Token:
                    </span>
                    <p className="font-mono text-xs text-emerald-400 break-all select-all">
                      {provisionedToken}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Provision automatically via Flutter BLE bridge or send to GATT <code>0xFFF3</code> as{' '}
                      <code>PROVISION:{provisionedToken}</code>.
                    </p>
                  </div>
                )}

                <PrimaryButton size="sm" onClick={() => setShowPairModal(false)}>
                  Done
                </PrimaryButton>
              </div>
            )}
          </div>
        </Modal>
      )}

      <ConfirmationDialog
        isOpen={!!unpairTargetId}
        onClose={() => setUnpairTargetId(null)}
        onConfirm={handleConfirmUnpair}
        title={`Unpair ${unpairTargetId || 'Hardware Device'}?`}
        description="Automatic fall and telemetry detection from this ESP32 unit will stop until paired again."
        confirmLabel="Confirm Unpair"
        tone="danger"
        isConfirming={isUnpairing}
      />
    </div>
  );
};
