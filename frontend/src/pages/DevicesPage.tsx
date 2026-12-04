import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  FileCode,
  Flame,
  Gauge,
  Heart,
  Plus,
  RefreshCw,
  Sliders,
  Trash2,
  Zap,
} from 'lucide-react';
import { deviceApi } from '../api/devices';
import { emergencyApi } from '../api/emergencies';
import { useAuthStore } from '../store/authStore';
import type { DetectionEvent, HardwareDevice, HardwareTelemetry } from '../types';
import { Modal } from '../components/common/Modal';
import {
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

export const DevicesPage: React.FC = () => {
  const { user, token } = useAuthStore();
  const [devices, setDevices] = useState<HardwareDevice[]>([]);
  const [events, setEvents] = useState<DetectionEvent[]>([]);
  const [latestTelemetry, setLatestTelemetry] = useState<HardwareTelemetry | null>(null);
  const [telemetryHistory, setTelemetryHistory] = useState<HardwareTelemetry[]>([]);
  const [selectedRawJson, setSelectedRawJson] = useState<string | null>(null);

  const [showPairModal, setShowPairModal] = useState(false);
  const [pairingDevId, setPairingDevId] = useState('CSP-Triage-V1');
  const [pairingChallenge, setPairingChallenge] = useState<string | null>(null);
  const [pairingSecret, setPairingSecret] = useState('123456');
  const [pairingStep, setPairingStep] = useState<'ID' | 'CLAIM' | 'SUCCESS'>('ID');
  const [provisionedToken, setProvisionedToken] = useState<string | null>(null);
  const [pairingError, setPairingError] = useState<string | null>(null);
  const [isPairingLoading, setIsPairingLoading] = useState(false);

  const [unpairTargetId, setUnpairTargetId] = useState<string | null>(null);
  const [isUnpairing, setIsUnpairing] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const isCitizen = user?.role === 'CITIZEN';

  const isTelemetryLive = React.useMemo(() => {
    if (!latestTelemetry?.createdAt) return false;
    return nowMs - new Date(latestTelemetry.createdAt).getTime() < 20000;
  }, [latestTelemetry, nowMs]);

  const loadData = useCallback(() => {
    setNowMs(Date.now());
    deviceApi
      .getDevices()
      .then((all) => {
        if (isCitizen) {
          setDevices(all.filter((d) => d.userId === user?.id || d.userEmail === user?.email));
        } else {
          setDevices(all);
        }

        const targetDev = all.find((d) => d.deviceIdentifier === 'CSP-Triage-V1') || all[0];
        if (targetDev) {
          deviceApi
            .getLatestTelemetry(targetDev.deviceIdentifier)
            .then((t) => {
              if (t) setLatestTelemetry(t);
            })
            .catch(() => {});

          deviceApi
            .getTelemetryHistory(targetDev.deviceIdentifier, 25)
            .then((h) => {
              if (h && h.length > 0) setTelemetryHistory([...h].reverse());
            })
            .catch(() => {});
        }
      })
      .catch(console.error);

    if (!isCitizen) {
      deviceApi.getDetectionEvents().then(setEvents).catch(console.error);
    }
  }, [isCitizen, user]);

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
            setLatestTelemetry(data);
            setTelemetryHistory((prev) => [...prev.slice(-24), data]);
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
  }, [loadData, token]);

  const handleStartPairing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairingDevId.trim()) return;
    setIsPairingLoading(true);
    setPairingError(null);
    try {
      const challenge = await deviceApi.requestPairingChallenge(pairingDevId.trim());
      setPairingChallenge(challenge.challengeToken);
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
        pairingSecret.trim()
      );
      setProvisionedToken(res.token);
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
      loadData();
    } finally {
      setIsUnpairing(false);
    }
  };

  const openPairFlow = () => {
    setPairingDevId('CSP-Triage-V1');
    setPairingChallenge(null);
    setPairingStep('ID');
    setProvisionedToken(null);
    setPairingError(null);
    setShowPairModal(true);
  };

  const renderStatePill = (state?: string) => {
    const label = (state || 'STANDBY').replace(/_/g, ' ');
    let cls =
      'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]';
    if (state === 'NORMAL_MONITORING') {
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
          {evt.accelerationMagnitude ? `${evt.accelerationMagnitude.toFixed(2)} g` : '3.85 g'}
        </span>
      ),
    },
    {
      key: 'stillness',
      header: 'Stillness',
      render: (evt) => (
        <span className="font-mono tabular-nums">
          {evt.postImpactInactivitySec ? `${evt.postImpactInactivitySec}s` : '15s'}
        </span>
      ),
    },
    {
      key: 'incident',
      header: 'Event ID',
      render: (evt) => (
        <span className="font-mono font-semibold text-[#2563EB] dark:text-[#38BDF8]">
          {evt.id ? `#${evt.id}` : 'Dispatched'}
        </span>
      ),
    },
    {
      key: 'timestamp',
      header: 'Timestamp',
      render: (evt) => (
        <span className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
          {evt.createdAt ? new Date(evt.createdAt).toLocaleString() : 'Recent'}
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
        description={
          isCitizen
            ? 'Paired ESP32 DevKit telemetry, optical PPG heart rate/SpO2, 6-DOF IMU fall detection, and cloud relay.'
            : 'Connected fleet health, 20Hz IMU impact monitoring, BLE GATT telemetry, and device diagnostic logs.'
        }
        icon={<Cpu className="h-5 w-5 text-[#16B8C8]" />}
        badge={
          isTelemetryLive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/45 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-pulse" />
              Live Hardware Feed
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
              Standby (Cached)
            </span>
          )
        }
        actions={
          <>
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

      {/* Live Physiological & Motion Metrics */}
      <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-color)]">
          <div className="flex items-center gap-2">
            <Activity className="h-4.5 w-4.5 text-[#DC2626]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Live ESP32 Physiological & Motion Metrics
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {renderModePill(latestTelemetry?.operatingMode)}
            {renderStatePill(latestTelemetry?.deviceState)}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Heart Rate (PPG)
              </span>
              <Heart className="h-4.5 w-4.5 text-[#DC2626]" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-bold font-mono text-[var(--text-primary)] tabular-nums">
                {latestTelemetry?.heartRate && latestTelemetry.heartRate > 0
                  ? latestTelemetry.heartRate
                  : '--'}
              </span>
              <span className="text-xs font-semibold text-[var(--text-secondary)]">BPM</span>
            </div>
            <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
              MAX30102 Sensor · Signal: {latestTelemetry?.signalQuality ?? 92}%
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
                {latestTelemetry?.spo2 && latestTelemetry.spo2 > 0
                  ? `${latestTelemetry.spo2}%`
                  : '--'}
              </span>
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Sat.</span>
            </div>
            <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
              Dual Red/IR Optical Ratio
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Acceleration Vector
              </span>
              <Flame className="h-4.5 w-4.5 text-[#F59E0B]" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-bold font-mono text-[#F59E0B] tabular-nums">
                {latestTelemetry?.accelMagnitude
                  ? latestTelemetry.accelMagnitude.toFixed(2)
                  : '1.00'}
              </span>
              <span className="text-xs font-semibold text-[var(--text-secondary)]">|A| g</span>
            </div>
            <p className="mt-2 text-[11px] font-mono text-[var(--text-secondary)]">
              X: {latestTelemetry?.accelX?.toFixed(2) ?? '0.00'} · Y:{' '}
              {latestTelemetry?.accelY?.toFixed(2) ?? '0.00'} · Z:{' '}
              {latestTelemetry?.accelZ?.toFixed(2) ?? '9.81'} m/s²
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Triage Countdown
              </span>
              <Clock className="h-4.5 w-4.5 text-[#2563EB]" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span
                className={cn(
                  'text-3xl font-bold font-mono tabular-nums',
                  latestTelemetry?.countdownSec && latestTelemetry.countdownSec > 0
                    ? 'text-[#DC2626] animate-pulse'
                    : 'text-[var(--text-primary)]'
                )}
              >
                {latestTelemetry?.countdownSec && latestTelemetry.countdownSec > 0
                  ? `${latestTelemetry.countdownSec}s`
                  : 'Armed'}
              </span>
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                {latestTelemetry?.countdownSec && latestTelemetry.countdownSec > 0
                  ? 'Escalating'
                  : 'Standby'}
              </span>
            </div>
            <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
              15s Impact Auto-Dispatch Pipeline
            </p>
          </div>
        </div>

        {/* Sensor Trend Strip */}
        {telemetryHistory.length > 0 && (
          <div className="pt-3 border-t border-[var(--border-color)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Recent Telemetry Samples ({telemetryHistory.length})
              </span>
              <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                Updated:{' '}
                {latestTelemetry?.createdAt
                  ? new Date(latestTelemetry.createdAt).toLocaleTimeString()
                  : 'Just now'}
              </span>
            </div>
            <div className="h-20 flex items-end gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-2.5 overflow-x-auto">
              {telemetryHistory.map((t, idx) => {
                const hrHeight = Math.min(Math.max(((t.heartRate || 75) - 40) * 1.2, 12), 100);
                const isImpact = (t.accelMagnitude || 1.0) > 2.5;
                return (
                  <div key={idx} className="flex-1 min-w-[10px] h-full flex items-end">
                    <div
                      style={{ height: `${hrHeight}%` }}
                      className={cn(
                        'w-full rounded-t transition-all',
                        isImpact ? 'bg-[#DC2626]' : 'bg-[#2563EB] dark:bg-[#16B8C8]'
                      )}
                      title={`BPM: ${t.heartRate || '--'} | Accel: ${t.accelMagnitude?.toFixed(2)}g | State: ${t.deviceState}`}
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
            description="Enroll your ESP32 triage module (CSP-Triage-V1) or launch the mobile companion app to bind a device."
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
              const isStreaming =
                device.lastSyncedAt &&
                nowMs - new Date(device.lastSyncedAt).getTime() < 30000;

              return (
                <article
                  key={device.id}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4"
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
                                : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                            )}
                          >
                            {isStreaming
                              ? 'ONLINE'
                              : device.lastSyncedAt
                              ? 'STANDBY'
                              : 'ENROLLED'}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {device.hardwareModel || 'ESP32 DevKit v1'} ·{' '}
                          <strong className="text-[var(--text-primary)]">{device.deviceType}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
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
                        {device.imuSamplingRate || '20Hz IMU / 5Hz PPG'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-secondary)] block">
                        BLE GATT Service
                      </span>
                      <p
                        className="font-mono text-[10px] text-[var(--text-primary)] truncate"
                        title={
                          device.bleGattService || '0000FFF0-0000-1000-8000-00805F9B34FB'
                        }
                      >
                        {device.bleGattService || '0000FFF0-0000-1000-8000-00805F9B34FB'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-secondary)] block">
                        Firmware Build
                      </span>
                      <p className="font-semibold text-[var(--text-primary)] truncate">
                        {device.firmwareVersion || 'CSP-Triage-V1'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Enrolled: {new Date(device.createdAt).toLocaleDateString()}</span>
                    <span>
                      Last Sync:{' '}
                      {device.lastSyncedAt
                        ? new Date(device.lastSyncedAt).toLocaleTimeString()
                        : 'Recent'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Hardware Trauma Events Log (Admin/Staff) */}
      {!isCitizen && (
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
            getRowKey={(evt, ) => evt.id ?? `${evt.eventType}-${evt.createdAt || Math.random()}`}
            emptyTitle="No hardware trauma events logged"
            emptyDescription="ESP32 hardware is monitoring continuously in baseline state."
          />
        </section>
      )}

      {/* Raw Telemetry JSON Modal */}
      {selectedRawJson && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedRawJson(null)}
          title="ESP32 Raw Telemetry Payload"
          subtitle="Unpacked packet from GATT Live Telemetry characteristic"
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
                    Pairing Challenge Generated
                  </span>
                  <p className="font-mono text-[11px] text-[#2563EB] dark:text-blue-300 break-all">
                    Challenge: {pairingChallenge}
                  </p>
                </div>

                <FormField
                  label="Hardware Secret Code"
                  htmlFor="pairSecret"
                  required
                  hint="Default hardware test secret: 123456."
                >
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
                    {pairingDevId} is now securely bound to your emergency profile.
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
                      Flash into ESP32 NVS or BLE Characteristic <code>FFF3</code> using{' '}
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
