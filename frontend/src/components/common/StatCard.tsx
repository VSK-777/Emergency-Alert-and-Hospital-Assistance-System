import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../utils/cn';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: {
    value: string;
    positive?: boolean;
    isPositive?: boolean;
  };
  color?: 'red' | 'blue' | 'green' | 'amber' | 'purple' | 'cyan';
  onClick?: () => void;
}

const iconTones: Record<NonNullable<StatCardProps['color']>, string> = {
  red: 'border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-400',
  blue: 'border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400',
  cyan: 'border-cyan-200 dark:border-cyan-900/60 bg-cyan-50 dark:bg-cyan-950/40 text-[#16B8C8]',
  green: 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-[#10B981] dark:text-emerald-400',
  amber: 'border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-[#F59E0B] dark:text-amber-400',
  purple: 'border-indigo-200 dark:border-indigo-900/60 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400',
};

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  color = 'blue',
  onClick,
}) => {
  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'w-full text-left rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5 transition-colors',
        onClick &&
          'cursor-pointer hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-secondary)]/30'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] truncate">
            {title}
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
              {value}
            </span>
            {trend && (() => {
              const isPos = trend.positive ?? trend.isPositive ?? true;
              return (
                <span
                  className={cn(
                    'inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold',
                    isPos
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/50 text-[#DC2626] dark:text-rose-300'
                  )}
                >
                  {trend.value}
                </span>
              );
            })()}
          </div>
          {subtitle && (
            <p className="mt-1.5 text-xs text-[var(--text-secondary)] truncate">{subtitle}</p>
          )}
        </div>

        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border',
            iconTones[color]
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Tag>
  );
};
