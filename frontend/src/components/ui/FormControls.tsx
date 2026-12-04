import React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '../../utils/cn';

const controlBase =
  'w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-xs sm:text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#2563EB] focus:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 transition-colors disabled:opacity-60';

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  required,
  hint,
  error,
  className,
  children,
}) => (
  <div className={cn('space-y-1.5', className)}>
    <label
      htmlFor={htmlFor}
      className="block text-xs font-semibold text-[var(--text-primary)]"
    >
      {label}
      {required && <span className="text-[#DC2626] ml-0.5">*</span>}
    </label>
    {children}
    {error ? (
      <p className="text-[11px] font-medium text-[#DC2626] dark:text-rose-400">{error}</p>
    ) : hint ? (
      <p className="text-[11px] text-[var(--text-secondary)]">{hint}</p>
    ) : null}
  </div>
);

interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  leftIcon?: React.ReactNode;
  rightAdornment?: React.ReactNode;
}

export const FormInput: React.FC<FormInputProps> = ({
  leftIcon,
  rightAdornment,
  className,
  ...props
}) => (
  <div className="relative">
    {leftIcon && (
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]">
        {leftIcon}
      </span>
    )}
    <input
      className={cn(
        controlBase,
        'py-2 px-3',
        leftIcon && 'pl-9',
        rightAdornment && 'pr-9',
        className
      )}
      {...props}
    />
    {rightAdornment && (
      <span className="absolute right-2.5 top-1/2 -translate-y-1/2">{rightAdornment}</span>
    )}
  </div>
);

export const FormSelect: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className,
  children,
  ...props
}) => (
  <select className={cn(controlBase, 'py-2 px-3', className)} {...props}>
    {children}
  </select>
);

export const FormTextarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({
  className,
  ...props
}) => <textarea className={cn(controlBase, 'p-3', className)} {...props} />;

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel = 'Search records',
  className,
}) => (
  <div className={cn('relative', className)}>
    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-secondary)]" />
    <input
      type="text"
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cn(controlBase, 'py-2 pl-9 pr-8')}
    />
    {value && (
      <button
        type="button"
        aria-label="Clear search"
        onClick={() => onChange('')}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    )}
  </div>
);
