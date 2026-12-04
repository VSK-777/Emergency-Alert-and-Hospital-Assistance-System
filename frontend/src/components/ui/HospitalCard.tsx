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
        'rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors',
        className
      )}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400">
            <Building2 className="h-4.5 w-4.5" />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {distanceKm != null && (
              <span className="rounded-md border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-2 py-0.5 text-[11px] font-semibold font-mono text-[var(--text-primary)] tabular-nums">
                {distanceKm.toFixed(1)} km
              </span>
            )}
            {incomingCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-2.5 py-0.5 text-[10px] font-bold text-[#DC2626] dark:text-rose-300">
                <Radio className="h-3 w-3 animate-pulse" />
                {incomingCount} INCOMING
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                ER Ready
              </span>
            )}
          </div>
        </div>

        <div>
          <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
            {hospital.name}
          </h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)] flex items-start gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 opacity-75" />
            <span>{hospital.address}</span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border-color)]">
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1">
              <BedDouble className="h-3 w-3 text-[#2563EB] dark:text-blue-400" />
              Available ICUs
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

          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1">
              <AmbulanceIcon className="h-3 w-3 text-[#F59E0B] dark:text-amber-400" />
              Ambulances
            </span>
            <p className="mt-1 text-base font-bold text-[var(--text-primary)] tabular-nums">
              {hospital.availableAmbulances}{' '}
              <span className="text-[11px] font-normal text-[var(--text-secondary)]">On-call</span>
            </p>
            <p className="mt-1 text-[10px] text-[var(--text-secondary)]">24/7 Trauma Desk</p>
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-[var(--border-color)] flex items-center gap-2">
        <a
          href={`tel:${hospital.phoneNumber}`}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/35 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/55 transition-colors"
        >
          <Phone className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Call {hospital.phoneNumber}</span>
        </a>

        <a
          href={`https://www.openstreetmap.org/?mlat=${hospital.latitude}&mlon=${hospital.longitude}#map=16/${hospital.latitude}/${hospital.longitude}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
        >
          <span>Map</span>
          <ExternalLink className="h-3 w-3 opacity-70" />
        </a>

        {canEdit && onEdit && (
          <IconButton
            label={`Update capacity for ${hospital.name}`}
            size="sm"
            onClick={() => onEdit(hospital)}
          >
            <Edit className="h-3.5 w-3.5" />
          </IconButton>
        )}
      </div>
    </article>
  );
};
