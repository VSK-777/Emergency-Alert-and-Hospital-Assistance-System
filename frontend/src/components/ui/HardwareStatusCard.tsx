import React, { useEffect, useState } from 'react';
import { Activity, Cpu, Heart, ArrowUpRight, Gauge } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { HardwareDevice, HardwareTelemetry } from '../../types';
import { cn } from '../../utils/cn';

interface HardwareStatusCardProps {
  device: HardwareDevice | null;
  latestTelemetry?: HardwareTelemetry | null;
  linkTo?: string;
  className?: string;
}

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

  const isStreaming = latestTelemetry?.createdAt
    ? nowMs - new Date(latestTelemetry.createdAt).getTime() < 20000
    : device?.lastSyncedAt
    ? nowMs - new Date(device.lastSyncedAt).getTime() < 30000
    : false;

  return (
    <div
      className={cn(
        'rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3',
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
              {device ? `${device.hardwareModel || 'ESP32 DevKit'} · ${device.sensors || 'MPU6050 + MAX30102'}` : 'No wearable paired yet'}
            </p>
          </div>
        </div>

        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold shrink-0',
            isStreaming
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
              : device
              ? 'border-blue-200 dark:border-blue-800/70 bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-300'
              : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              isStreaming ? 'bg-[#10B981] animate-pulse' : device ? 'bg-[#2563EB]' : 'bg-slate-400'
            )}
          />
          {isStreaming ? 'Live Stream' : device ? 'Paired · Standby' : 'Unpaired'}
        </span>
      </div>

      {latestTelemetry ? (
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-color)] text-xs">
          <div className="rounded-lg bg-[var(--bg-surface-secondary)] px-2.5 py-1.5 border border-[var(--border-color)]">
            <span className="text-[10px] text-[var(--text-secondary)] flex items-center gap-1">
              <Heart className="h-3 w-3 text-[#DC2626]" />
              HR
            </span>
            <p className="font-bold text-[var(--text-primary)] font-mono tabular-nums">
              {latestTelemetry.heartRate || '--'} <span className="text-[10px] font-normal">BPM</span>
            </p>
          </div>
          <div className="rounded-lg bg-[var(--bg-surface-secondary)] px-2.5 py-1.5 border border-[var(--border-color)]">
            <span className="text-[10px] text-[var(--text-secondary)] flex items-center gap-1">
              <Gauge className="h-3 w-3 text-[#16B8C8]" />
              SpO2
            </span>
            <p className="font-bold text-[var(--text-primary)] font-mono tabular-nums">
              {latestTelemetry.spo2 ? `${latestTelemetry.spo2}%` : '--'}
            </p>
          </div>
          <div className="rounded-lg bg-[var(--bg-surface-secondary)] px-2.5 py-1.5 border border-[var(--border-color)]">
            <span className="text-[10px] text-[var(--text-secondary)] flex items-center gap-1">
              <Activity className="h-3 w-3 text-[#F59E0B]" />
              IMU
            </span>
            <p className="font-bold text-[var(--text-primary)] font-mono tabular-nums">
              {latestTelemetry.accelMagnitude ? `${latestTelemetry.accelMagnitude.toFixed(2)}g` : '1.00g'}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
          {device
            ? 'Hardware paired via BLE GATT / cloud relay. Continuous fall-impact and cardiac telemetry ready.'
            : 'Pair your ESP32 triage module or companion watch to enable automatic accident detection.'}
        </p>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)]">
        <span className="text-[11px] text-[var(--text-secondary)]">
          {device?.lastSyncedAt
            ? `Synced ${new Date(device.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : 'Manual SOS always active'}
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
