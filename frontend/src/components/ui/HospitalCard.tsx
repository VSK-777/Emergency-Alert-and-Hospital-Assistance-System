import React from 'react';
import {
  Ambulance as AmbulanceIcon,
  BedDouble,
  Building2,
  Edit,
  ExternalLink,
  MapPin,
  Phone,
  Radio,
} from 'lucide-react';
import type { Hospital } from '../../types';
import { cn } from '../../utils/cn';
import { IconButton } from './Button';

interface HospitalCardProps {
  hospital: Hospital;
  incomingCount?: number;
  distanceKm?: number | null;
  canEdit?: boolean;
  onEdit?: (hospital: Hospital) => void;
  className?: string;
}

export const HospitalCard: React.FC<HospitalCardProps> = ({
  hospital,
  incomingCount = 0,
  distanceKm,
  canEdit = false,
  onEdit,
  className,
}) => {
  const icuPct =
    hospital.emergencyCapacity > 0
      ? Math.min(100, Math.round((hospital.availableIcus / hospital.emergencyCapacity) * 100))
      : 0;

  return (
    <article
      className={cn(
        'w-full max-w-full min-w-0 box-border rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors',
        className
      )}
    >
      <div className="space-y-3 min-w-0">
        {/* Top Row: Icon + Distance & Readiness Badges */}
        <div className="flex items-start justify-between gap-2 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400">
            <Building2 className="h-4.5 w-4.5" />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0">
            {distanceKm != null && (
              <span className="rounded-md border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-2 py-0.5 text-[11px] font-semibold font-mono text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                {distanceKm.toFixed(1)} km
              </span>
            )}
            {incomingCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-2.5 py-0.5 text-[10px] font-bold text-[#DC2626] dark:text-rose-300 whitespace-nowrap">
                <Radio className="h-3 w-3 animate-pulse shrink-0" />
                <span>{incomingCount} INCOMING</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] shrink-0" />
                <span>ER Ready</span>
              </span>
            )}
          </div>
        </div>

        {/* Hospital Name & Address (natural text wrapping, never clipped) */}
        <div className="min-w-0 space-y-1.5">
          <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug break-words">
            {hospital.name}
          </h3>
          <p className="text-xs text-[var(--text-secondary)] flex items-start gap-1.5 leading-relaxed min-w-0">
            <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 opacity-75" />
            <span className="break-words min-w-0">{hospital.address}</span>
          </p>
        </div>

        {/* Capacity Stats */}
        <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-[var(--border-color)] min-w-0">
          <div className="min-w-0 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-2.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] flex items-center gap-1">
              <BedDouble className="h-3 w-3 shrink-0 text-[#2563EB] dark:text-blue-400" />
              <span>ICUs Free</span>
            </span>
            <p className="mt-1 text-base font-bold text-[var(--text-primary)] tabular-nums">
              {hospital.availableIcus}{' '}
              <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                / {hospital.emergencyCapacity}
              </span>
            </p>
            <div className="mt-1.5 h-1 w-full rounded-full bg-[var(--border-color)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2563EB]"
                style={{ width: `${icuPct}%` }}
              />
            </div>
          </div>

          <div className="min-w-0 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-2.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] flex items-center gap-1">
              <AmbulanceIcon className="h-3 w-3 shrink-0 text-[#F59E0B] dark:text-amber-400" />
              <span>Ambulances</span>
            </span>
            <p className="mt-1 text-base font-bold text-[var(--text-primary)] tabular-nums">
              {hospital.availableAmbulances}{' '}
              <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                On-call
              </span>
            </p>
            <p className="mt-1 text-[10px] text-[var(--text-secondary)] truncate">
              24/7 Trauma Desk
            </p>
          </div>
        </div>

        {/* Secondary Contact Number Row (keeps number visible without widening buttons) */}
        <div className="flex items-center justify-between gap-2 pt-1 text-xs min-w-0">
          <span className="text-[11px] font-medium text-[var(--text-secondary)] shrink-0">
            Emergency Desk
          </span>
          <a
            href={`tel:${hospital.phoneNumber}`}
            className="font-mono text-[11px] font-semibold text-[#2563EB] dark:text-[#38BDF8] hover:underline truncate min-w-0"
            title={`Dial ${hospital.phoneNumber}`}
          >
            {hospital.phoneNumber}
          </a>
        </div>
      </div>

      {/* Contained Responsive Bottom Action Bar */}
      <div className="w-full min-w-0 box-border pt-3 border-t border-[var(--border-color)] flex flex-wrap items-center gap-2">
        <a
          href={`tel:${hospital.phoneNumber}`}
          aria-label={`Call emergency room at ${hospital.name} (${hospital.phoneNumber})`}
          className="box-border min-w-0 max-w-full flex-1 basis-[115px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/35 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/55 transition-colors whitespace-nowrap"
        >
          <Phone className="h-3.5 w-3.5 shrink-0" />
          <span>Call ER</span>
        </a>

        <a
          href={`https://www.openstreetmap.org/?mlat=${hospital.latitude}&mlon=${hospital.longitude}#map=16/${hospital.latitude}/${hospital.longitude}`}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open directions to ${hospital.name} on OpenStreetMap`}
          className="box-border min-w-0 max-w-full flex-1 basis-[96px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap"
        >
          <span>Map</span>
          <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
        </a>

        {canEdit && onEdit && (
          <IconButton
            label={`Update capacity for ${hospital.name}`}
            size="sm"
            onClick={() => onEdit(hospital)}
            className="shrink-0"
          >
            <Edit className="h-3.5 w-3.5" />
          </IconButton>
        )}
      </div>
    </article>
  );
};
