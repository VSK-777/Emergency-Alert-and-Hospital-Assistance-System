import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '../common/Modal';
import { PrimaryButton, SecondaryButton } from './Button';

interface ConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary' | 'warning';
  isConfirming?: boolean;
  children?: React.ReactNode;
}

export const ConfirmationDialog: React.FC<ConfirmationDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  isConfirming = false,
  children,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="sm">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={
              tone === 'danger'
                ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 dark:bg-rose-950/50 text-[#DC2626] dark:text-rose-400 border border-rose-200 dark:border-rose-900/60'
                : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/50 text-[#F59E0B] dark:text-amber-400 border border-amber-200 dark:border-amber-900/60'
            }
          >
            <AlertTriangle className="h-4.5 w-4.5" />
          </div>
          <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed">
            {description}
          </p>
        </div>

        {children}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
          <SecondaryButton size="sm" onClick={onClose} disabled={isConfirming}>
            {cancelLabel}
          </SecondaryButton>
          <PrimaryButton
            size="sm"
            variant={tone === 'danger' ? 'danger' : tone === 'warning' ? 'warning' : 'primary'}
            onClick={onConfirm}
            isLoading={isConfirming}
          >
            {confirmLabel}
          </PrimaryButton>
        </div>
      </div>
    </Modal>
  );
};
