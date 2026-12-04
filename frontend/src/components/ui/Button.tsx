import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

export type ButtonVariant = 'primary' | 'danger' | 'success' | 'warning' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';
export type SecondaryTone = 'neutral' | 'danger' | 'blue' | 'success';

interface BaseButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-9 px-4 text-xs sm:text-[13px] gap-2 rounded-lg',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl',
};

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-transparent shadow-xs focus-visible:ring-2 focus-visible:ring-[#2563EB]/40',
  danger:
    'bg-[#DC2626] hover:bg-[#B91C1C] text-white border border-transparent shadow-xs focus-visible:ring-2 focus-visible:ring-[#DC2626]/40',
  success:
    'bg-[#10B981] hover:bg-[#059669] text-white border border-transparent shadow-xs focus-visible:ring-2 focus-visible:ring-[#10B981]/40',
  warning:
    'bg-[#F59E0B] hover:bg-[#D97706] text-white border border-transparent shadow-xs focus-visible:ring-2 focus-visible:ring-[#F59E0B]/40',
  secondary:
    'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] shadow-xs',
  ghost:
    'bg-transparent hover:bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent',
};

const secondaryToneClasses: Record<SecondaryTone, string> = {
  neutral: '',
  danger:
    'border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-[#DC2626] dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50',
  blue:
    'border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 text-[#2563EB] dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/50',
  success:
    'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-[#059669] dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50',
};

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  tone = 'neutral',
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  tone?: SecondaryTone;
  fullWidth?: boolean;
  className?: string;
} = {}): string {
  return cn(
    'inline-flex items-center justify-center font-semibold tracking-tight transition-colors select-none disabled:opacity-50 disabled:pointer-events-none',
    sizeClasses[size],
    variantClasses[variant],
    variant === 'secondary' && secondaryToneClasses[tone],
    fullWidth && 'w-full',
    className
  );
}

export const PrimaryButton: React.FC<BaseButtonProps> = ({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}) => {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex items-center justify-center font-semibold tracking-tight transition-colors select-none disabled:opacity-50 disabled:pointer-events-none',
        sizeClasses[size],
        variantClasses[variant],
        fullWidth && 'w-full',
        className
      )}
      {...props}
    >
      {isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" /> : leftIcon}
      {children}
      {!isLoading && rightIcon}
    </button>
  );
};

export const SecondaryButton: React.FC<Omit<BaseButtonProps, 'variant'> & { tone?: SecondaryTone }> = ({
  tone = 'neutral',
  className,
  ...props
}) => {
  return (
    <PrimaryButton
      variant="secondary"
      className={cn(secondaryToneClasses[tone], className)}
      {...props}
    />
  );
};

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: 'sm' | 'md';
  tone?: 'neutral' | 'danger' | 'blue';
}

export const IconButton: React.FC<IconButtonProps> = ({
  label,
  size = 'md',
  tone = 'neutral',
  className,
  children,
  type = 'button',
  ...props
}) => {
  const toneMap = {
    neutral:
      'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]',
    danger:
      'border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-[#DC2626] dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60',
    blue:
      'border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 text-[#2563EB] dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-950/60',
  };

  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center rounded-lg border transition-colors disabled:opacity-45 disabled:pointer-events-none',
        size === 'sm' ? 'h-8 w-8' : 'h-9 w-9',
        toneMap[tone],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};
