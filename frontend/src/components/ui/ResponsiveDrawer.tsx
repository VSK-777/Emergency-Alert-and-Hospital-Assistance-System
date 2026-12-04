import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../utils/cn';
import { IconButton } from './Button';

interface ResponsiveDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: string;
  headerActions?: React.ReactNode;
  side?: 'left' | 'right';
  widthClassName?: string;
  children: React.ReactNode;
}

export const ResponsiveDrawer: React.FC<ResponsiveDrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  headerActions,
  side = 'right',
  widthClassName = 'w-80 sm:w-96',
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex bg-[#080F1F]/55 backdrop-blur-[2px]',
        side === 'right' ? 'justify-end' : 'justify-start'
      )}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          'flex h-full flex-col bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl',
          side === 'right'
            ? 'border-l border-[var(--border-color)]'
            : 'border-r border-[var(--border-color)]',
          widthClassName
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || headerActions) && (
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-color)] px-4 py-3.5 shrink-0">
            <div className="min-w-0">
              {typeof title === 'string' ? (
                <h2 className="text-sm font-bold text-[var(--text-primary)] truncate">{title}</h2>
              ) : (
                title
              )}
              {subtitle && (
                <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {headerActions}
              <IconButton label="Close drawer" size="sm" onClick={onClose}>
                <X className="h-4 w-4" />
              </IconButton>
            </div>
          </div>
        )}
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};
