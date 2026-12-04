import React from 'react';
import { Heart, Phone, ShieldCheck } from 'lucide-react';
import type { EmergencyContact, User } from '../../types';
import { cn } from '../../utils/cn';

interface MedicalInformationCardProps {
  user: User | null;
  contacts?: EmergencyContact[];
  headerAction?: React.ReactNode;
  footerAction?: React.ReactNode;
  className?: string;
}

export const MedicalInformationCard: React.FC<MedicalInformationCardProps> = ({
  user,
  contacts = [],
  headerAction,
  footerAction,
  className,
}) => {
  return (
    <section
      className={cn(
        'rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4',
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-color)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-400 border border-rose-200 dark:border-rose-900/60">
            <Heart className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
              Digital Emergency Medical ID
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {user?.fullName || 'Citizen Member'} · {user?.phoneNumber || 'Phone unlisted'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-xs font-bold text-[#DC2626] dark:text-rose-300 tabular-nums">
            Blood: {user?.bloodGroup || 'Unset'}
          </span>
          {headerAction}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block mb-1">
            Known Allergies
          </span>
          <span
            className={
              user?.allergies
                ? 'font-semibold text-[#DC2626] dark:text-rose-300'
                : 'text-[var(--text-secondary)] italic'
            }
          >
            {user?.allergies || 'Not provided'}
          </span>
        </div>

        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block mb-1">
            Medical Conditions
          </span>
          <span
            className={
              user?.medicalConditions
                ? 'font-medium text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] italic'
            }
          >
            {user?.medicalConditions || 'None recorded'}
          </span>
        </div>

        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] p-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block mb-1">
            Emergency Contacts ({contacts.length})
          </span>
          {contacts.length > 0 ? (
            <div className="space-y-0.5">
              <p className="font-semibold text-[var(--text-primary)] truncate">
                {contacts[0].name}
                <span className="font-normal text-[var(--text-secondary)]">
                  {' '}
                  ({contacts[0].relationship})
                </span>
              </p>
              <p className="text-[11px] font-mono text-[var(--text-secondary)] flex items-center gap-1">
                <Phone className="h-3 w-3" />
                {contacts[0].phoneNumber}
                {contacts.length > 1 && ` · +${contacts.length - 1} more`}
              </p>
            </div>
          ) : (
            <span className="text-[var(--text-secondary)] italic">No contacts added</span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)]">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#10B981] dark:text-emerald-400 font-medium">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          Encrypted clinical profile shared strictly during verified active dispatches
        </span>
        {footerAction}
      </div>
    </section>
  );
};
