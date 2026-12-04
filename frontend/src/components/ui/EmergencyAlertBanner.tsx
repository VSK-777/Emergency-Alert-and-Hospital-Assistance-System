import React from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { cn } from '../../utils/cn';

type BannerTone = 'danger' | 'warning' | 'info' | 'success';

interface EmergencyAlertBannerProps {
  tone?: BannerTone;
  badgeText?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

const toneStyles: Record<BannerTone, { wrapper: string; iconWrap: string; badge: string; Icon: React.FC<{ className?: string }> }> = {
  danger: {
    wrapper:
      'border-[#DC2626]/35 bg-rose-50/70 dark:bg-rose-950/25 border-l-4 border-l-[#DC2626]',
    iconWrap: 'bg-[#DC2626] text-white',
    badge: 'bg-rose-100 dark:bg-rose-900/60 text-[#DC2626] dark:text-rose-200 border border-rose-200 dark:border-rose-800',
    Icon: ShieldAlert,
  },
  warning: {
    wrapper:
      'border-[#F59E0B]/40 bg-amber-50/70 dark:bg-amber-950/25 border-l-4 border-l-[#F59E0B]',
    iconWrap: 'bg-[#F59E0B] text-white',
    badge: 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800',
    Icon: AlertTriangle,
  },
  info: {
    wrapper:
      'border-[#2563EB]/30 bg-blue-50/70 dark:bg-blue-950/25 border-l-4 border-l-[#2563EB]',
    iconWrap: 'bg-[#2563EB] text-white',
    badge: 'bg-blue-100 dark:bg-blue-900/60 text-[#2563EB] dark:text-blue-200 border border-blue-200 dark:border-blue-800',
    Icon: Info,
  },
  success: {
    wrapper:
      'border-[#10B981]/35 bg-emerald-50/70 dark:bg-emerald-950/25 border-l-4 border-l-[#10B981]',
    iconWrap: 'bg-[#10B981] text-white',
    badge: 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
};

export const EmergencyAlertBanner: React.FC<EmergencyAlertBannerProps> = ({
  tone = 'danger',
  badgeText,
  title,
  description,
  actions,
  children,
  className,
}) => {
  const styles = toneStyles[tone];
  const Icon = styles.Icon;

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'rounded-xl border p-4 sm:p-5 space-y-3',
        styles.wrapper,
        className
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', styles.iconWrap)}>
            <Icon className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {badgeText && (
                <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider', styles.badge)}>
                  {badgeText}
                </span>
              )}
              <h3 className="text-sm font-bold text-[var(--text-primary)]">{title}</h3>
            </div>
            {description && (
              <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                {description}
              </p>
            )}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
      {children}
    </div>
  );
};
