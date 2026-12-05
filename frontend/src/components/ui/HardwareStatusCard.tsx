import React, { useEffect, useState } from 'react';
import { Activity, Cpu, Heart, ArrowUpRight, Gauge, Radio, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { HardwareDevice, HardwareTelemetry } from '../../types';
import { cn } from '../../utils/cn';

interface HardwareStatusCardProps {
  device: HardwareDevice | null;
  latestTelemetry?: HardwareTelemetry | null;
  linkTo?: string;
  className?: string;
}

const TELEMETRY_STALE_MS = 20000;

export const HardwareStatusCard: React.FC<HardwareStatusCardProps> = ({
  device,
  latestTelemetry,
  linkTo = '/devices',
  className,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  const telemTs = latestTelemetry?.createdAt
    ? new Date(latestTelemetry.createdAt).getTime()
    : device?.lastTelemetryAt
    ? new Date(device.lastTelemetryAt).getTime()
    : null;

  const isFresh = telemTs !== null && nowMs - telemTs < TELEMETRY_STALE_MS;
  const bridgeUp =
    latestTelemetry?.bridgeConnected !== undefined && latestTelemetry?.bridgeConnected !== null
      ? latestTelemetry.bridgeConnected
      : device?.bridgeConnected;

  const isEmergency =
    isFresh &&
    (latestTelemetry?.deviceState === 'EMERGENCY_ALERT' ||
      latestTelemetry?.deviceState === 'COUNTDOWN');

  const isStreaming = Boolean(device && bridgeUp !== false && isFresh);
  const isStale = Boolean(device && telemTs !== null && !isFresh && bridgeUp !== false);

  return (
    <div
      className={cn(
        'rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3',
        isEmergency && 'border-[#DC2626] bg-rose-50/40 dark:bg-rose-950/20',
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-200 dark:border-cyan-900/60 bg-cyan-50 dark:bg-cyan-950/35 text-[#16B8C8]">
            <Cpu className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-[13px] font-bold text-[var(--text-primary)] truncate">
              {device ? device.deviceIdentifier : 'ESP32 Triage Monitor'}
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {device
                ? `${device.hardwareModel || 'ESP32 DevKit v1'} · ${device.sensors || 'MPU6050 + MAX30102'}`
                : 'No hardware paired yet'}
            </p>
          </div>
        </div>

        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold shrink-0',
            isEmergency
              ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/45 text-[#DC2626] dark:text-rose-200 animate-pulse'
              : isStreaming
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
              : isStale
              ? 'border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
              : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              isEmergency
                ? 'bg-[#DC2626]'
                : isStreaming
                ? 'bg-[#10B981] animate-pulse'
                : isStale
                ? 'bg-[#F59E0B]'
                : 'bg-slate-400'
            )}
          />
          {isEmergency
            ? 'Emergency Detected'
            : isStreaming
            ? 'BLE Live Stream'
            : isStale
            ? 'Telemetry Stale'
            : device
            ? 'Bridge Offline'
            : 'Unpaired'}
        </span>
      </div>

      {isStreaming && latestTelemetry ? (
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-color)] text-xs">
          <div className="rounded-lg bg-[var(--bg-surface-secondary)] px-2.5 py-1.5 border border-[var(--border-color)]">
            <span className="text-[10px] text-[var(--text-secondary)] flex items-center gap-1">
              <Heart className="h-3 w-3 text-[#DC2626]" />
              HR
            </span>
            <p className="font-bold text-[var(--text-primary)] font-mono tabular-nums">
              {latestTelemetry.max30102Available !== false &&
              latestTelemetry.fingerDetected !== false &&
              latestTelemetry.heartRate &&
              latestTelemetry.heartRate > 0
                ? latestTelemetry.heartRate
                : '--'}{' '}
              <span className="text-[10px] font-normal">BPM</span>
            </p>
          </div>
          <div className="rounded-lg bg-[var(--bg-surface-secondary)] px-2.5 py-1.5 border border-[var(--border-color)]">
            <span className="text-[10px] text-[var(--text-secondary)] flex items-center gap-1">
              <Gauge className="h-3 w-3 text-[#16B8C8]" />
              SpO2
            </span>
            <p className="font-bold text-[var(--text-primary)] font-mono tabular-nums">
              {latestTelemetry.max30102Available !== false &&
              latestTelemetry.fingerDetected !== false &&
              latestTelemetry.spo2 &&
              latestTelemetry.spo2 > 0
                ? `${latestTelemetry.spo2}%`
                : '--'}
            </p>
          </div>
          <div className="rounded-lg bg-[var(--bg-surface-secondary)] px-2.5 py-1.5 border border-[var(--border-color)]">
            <span className="text-[10px] text-[var(--text-secondary)] flex items-center gap-1">
              <Activity className="h-3 w-3 text-[#F59E0B]" />
              IMU
            </span>
            <p className="font-bold text-[var(--text-primary)] font-mono tabular-nums">
              {latestTelemetry.mpu6050Available !== false &&
              latestTelemetry.accelMagnitude !== null &&
              latestTelemetry.accelMagnitude !== undefined
                ? `${latestTelemetry.accelMagnitude.toFixed(2)}g`
                : '--'}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-lg bg-[var(--bg-surface-secondary)] px-3 py-2 border border-[var(--border-color)] text-[11px] text-[var(--text-secondary)] leading-relaxed">
          {isStale ? (
            <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
          ) : (
            <Radio className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0 mt-0.5" />
          )}
          <span>
            {!device
              ? 'Pair ESP32 DevKit v1 (CSP-Triage-V1) in the mobile app BLE bridge to enable hardware accident telemetry.'
              : isStale
              ? 'No telemetry received in the last 20s. Old values are hidden until ESP32 resumes streaming.'
              : 'ESP32 BLE bridge is currently disconnected. Start BLE bridge on mobile to stream sensors.'}
          </span>
        </div>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)]">
        <span className="text-[11px] text-[var(--text-secondary)]">
          {telemTs
            ? `Last telemetry ${new Date(telemTs).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}`
            : 'No telemetry recorded yet'}
        </span>
        <Link
          to={linkTo}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#38BDF8] hover:underline"
        >
          <span>Manage Hardware</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
};
