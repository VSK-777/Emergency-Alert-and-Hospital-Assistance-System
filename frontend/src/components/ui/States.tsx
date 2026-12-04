import React from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { cn } from '../../utils/cn';
import { SecondaryButton } from './Button';

export const LoadingState: React.FC<{
  message?: string;
  className?: string;
}> = ({ message = 'Loading operational data...', className }) => (
  <div
    role="status"
    className={cn(
      'rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-10 text-center flex flex-col items-center justify-center gap-2.5',
      className
    )}
  >
    <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
    <p className="text-xs font-medium text-[var(--text-secondary)]">{message}</p>
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}> = ({ title = 'Unable to load section', message, onRetry, className }) => (
  <div
    role="alert"
    className={cn(
      'rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3',
      className
    )}
  >
    <div className="flex items-start gap-2.5">
      <AlertCircle className="h-4 w-4 text-[#DC2626] dark:text-rose-400 shrink-0 mt-0.5" />
      <div className="text-xs">
        <p className="font-semibold text-rose-900 dark:text-rose-200">{title}</p>
        <p className="text-rose-700 dark:text-rose-300 mt-0.5">{message}</p>
      </div>
    </div>
    {onRetry && (
      <SecondaryButton
        size="sm"
        tone="danger"
        leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        onClick={onRetry}
      >
        Retry
      </SecondaryButton>
    )}
  </div>
);

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ icon, title, description, action, className }) => (
  <div
    className={cn(
      'rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 sm:p-10 text-center flex flex-col items-center justify-center gap-2.5',
      className
    )}
  >
    {icon && (
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-color)]">
        {icon}
      </div>
    )}
    <h3 className="text-sm font-bold text-[var(--text-primary)]">{title}</h3>
    {description && (
      <p className="text-xs text-[var(--text-secondary)] max-w-md leading-relaxed">
        {description}
      </p>
    )}
    {action && <div className="mt-1">{action}</div>}
  </div>
);
