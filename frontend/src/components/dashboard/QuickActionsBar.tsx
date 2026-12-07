import React from 'react';
import { RefreshCw, Download, Shield } from 'lucide-react';
import { useEmergencyStore } from '../../store/emergencyStore';
import { useNotificationStore } from '../../store/notificationStore';
import { PrimaryButton, SecondaryButton } from '../ui';

export const QuickActionsBar: React.FC = () => {
  const { fetchActiveIncidents, isLoading } = useEmergencyStore();
  const { addNotification } = useNotificationStore();

  const handleSyncTelemetry = async () => {
    await fetchActiveIncidents();
    addNotification({
      title: 'Emergency Telemetry Synchronized',
      message: 'Active incident queues, hospital ICU telemetry, and responder states refreshed.',
      type: 'sync',
    });
  };

  const handleExportSnapshot = () => {
    addNotification({
      title: 'Audit Snapshot Queued',
      message: 'Navigate to Audit Logs to download a full compliance CSV report.',
      type: 'system',
    });
  };

  return (
    <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400">
          <Shield className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
            Command Center Dispatch Grid
          </h3>
          <p className="text-xs text-[var(--text-secondary)] truncate">
            Real-time SSE emergency monitoring, hospital ICU allocation, and unit dispatch
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <SecondaryButton
          size="sm"
          onClick={handleExportSnapshot}
          leftIcon={<Download className="h-3.5 w-3.5" />}
        >
          Export Snapshot
        </SecondaryButton>
        <PrimaryButton
          size="sm"
          onClick={handleSyncTelemetry}
          isLoading={isLoading}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Sync Live Grid
        </PrimaryButton>
      </div>
    </div>
  );
};
