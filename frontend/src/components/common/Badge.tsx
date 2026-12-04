import React from 'react';
import { cn } from '../../utils/cn';

interface BadgeProps {
  status: string;
  variant?: 'status' | 'role' | 'source' | 'triage';
  className?: string;
}

const getBadgeStyles = (
  normalized: string,
  variant: 'status' | 'role' | 'source' | 'triage'
): { wrapper: string; dot: string } => {
  if (variant === 'triage') {
    if (normalized === 'CRITICAL' || normalized === 'RED') {
      return {
        wrapper:
          'border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/45 text-[#DC2626] dark:text-rose-300',
        dot: 'bg-[#DC2626]',
      };
    }
    if (normalized === 'URGENT' || normalized === 'YELLOW' || normalized === 'AMBER') {
      return {
        wrapper:
          'border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300',
        dot: 'bg-[#F59E0B]',
      };
    }
    return {
      wrapper:
        'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-300',
      dot: 'bg-[#10B981]',
    };
  }

  if (variant === 'role') {
    switch (normalized) {
      case 'ADMIN':
        return {
          wrapper:
            'border-slate-300 dark:border-[#334766] bg-[#102A43] dark:bg-[#17243A] text-white dark:text-slate-100',
          dot: 'bg-[#16B8C8]',
        };
      case 'HOSPITAL_STAFF':
        return {
          wrapper:
            'border-blue-200 dark:border-blue-900/70 bg-blue-50 dark:bg-blue-950/45 text-[#2563EB] dark:text-blue-300',
          dot: 'bg-[#2563EB]',
        };
      case 'RESPONDER':
        return {
          wrapper:
            'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-300',
          dot: 'bg-[#10B981]',
        };
      case 'CITIZEN':
      default:
        return {
          wrapper:
            'border-cyan-200 dark:border-cyan-900/70 bg-cyan-50 dark:bg-cyan-950/45 text-cyan-800 dark:text-cyan-300',
          dot: 'bg-[#16B8C8]',
        };
    }
  }

  if (variant === 'source') {
    if (
      normalized.includes('ESP32') ||
      normalized.includes('SMARTWATCH') ||
      normalized.includes('FALL') ||
      normalized.includes('HARDWARE')
    ) {
      return {
        wrapper:
          'border-cyan-200 dark:border-cyan-900/70 bg-cyan-50 dark:bg-cyan-950/45 text-cyan-800 dark:text-cyan-300',
        dot: 'bg-[#16B8C8]',
      };
    }
    return {
      wrapper:
        'border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/45 text-[#DC2626] dark:text-rose-300',
      dot: 'bg-[#DC2626]',
    };
  }

  // Default status mapping
  switch (normalized) {
    case 'PENDING':
      return {
        wrapper:
          'border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/45 text-[#DC2626] dark:text-rose-300',
        dot: 'bg-[#DC2626]',
      };
    case 'ACKNOWLEDGED':
    case 'ASSIGNED':
    case 'AT_SCENE':
      return {
        wrapper:
          'border-blue-200 dark:border-blue-900/70 bg-blue-50 dark:bg-blue-950/45 text-[#2563EB] dark:text-blue-300',
        dot: 'bg-[#2563EB]',
      };
    case 'DISPATCHED':
    case 'EN_ROUTE':
    case 'IN_PROGRESS':
      return {
        wrapper:
          'border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300',
        dot: 'bg-[#F59E0B]',
      };
    case 'RESOLVED':
    case 'AVAILABLE':
    case 'COMPLETED':
    case 'VERIFIED':
    case 'PAID':
      return {
        wrapper:
          'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-300',
        dot: 'bg-[#10B981]',
      };
    case 'CANCELLED':
    case 'MAINTENANCE':
    default:
      return {
        wrapper:
          'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]',
        dot: 'bg-slate-400',
      };
  }
};

export const StatusBadge: React.FC<BadgeProps> = ({
  status,
  variant = 'status',
  className = '',
}) => {
  const normalized = (status || 'UNKNOWN').toUpperCase();
  const styles = getBadgeStyles(normalized, variant);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap',
        styles.wrapper,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', styles.dot)} aria-hidden="true" />
      <span>{normalized.replace(/_/g, ' ')}</span>
    </span>
  );
};

export const Badge = StatusBadge;
