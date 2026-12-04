import React from 'react';
import { useNotificationStore } from '../../store/notificationStore';
import { useEmergencyStore } from '../../store/emergencyStore';
import { Bell, CheckCheck, Trash2, AlertTriangle, Radio, Info } from 'lucide-react';
import { ResponsiveDrawer } from '../ui/ResponsiveDrawer';
import { cn } from '../../utils/cn';

export const NotificationDrawer: React.FC = () => {
  const { notifications, isOpen, markAsRead, markAllAsRead, clearAll, setDrawerOpen } =
    useNotificationStore();
  const { selectIncidentById } = useEmergencyStore();

  const unreadCount = notifications.filter((n) => !n.read).length;

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'emergency':
        return <AlertTriangle className="h-4 w-4 text-[#DC2626] dark:text-rose-400 shrink-0" />;
      case 'dispatch':
        return <Radio className="h-4 w-4 text-[#2563EB] dark:text-blue-400 shrink-0" />;
      default:
        return <Info className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />;
    }
  };

  return (
    <ResponsiveDrawer
      isOpen={isOpen}
      onClose={() => setDrawerOpen(false)}
      side="right"
      title={
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#2563EB] dark:text-[#16B8C8]" />
          <span className="text-sm font-bold text-[var(--text-primary)]">Notification Feed</span>
          {unreadCount > 0 && (
            <span className="rounded-full bg-[#DC2626] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
              {unreadCount}
            </span>
          )}
        </div>
      }
      headerActions={
        notifications.length > 0 ? (
          <>
            <button
              type="button"
              onClick={markAllAsRead}
              title="Mark all as read"
              aria-label="Mark all notifications as read"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[#10B981] hover:bg-[var(--bg-surface-secondary)] transition-colors"
            >
              <CheckCheck className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={clearAll}
              title="Clear all notifications"
              aria-label="Clear all notifications"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[#DC2626] hover:bg-[var(--bg-surface-secondary)] transition-colors"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </>
        ) : undefined
      }
    >
      <div className="p-3 sm:p-4 space-y-2.5">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center px-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] mb-3">
              <Bell className="h-5 w-5" />
            </div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              No live notifications
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
              SSE alerts, dispatch confirmations, and triage updates appear here in real time.
            </p>
          </div>
        ) : (
          notifications.map((notif) => (
            <div
              key={notif.id}
              role="button"
              tabIndex={0}
              onClick={() => {
                markAsRead(notif.id);
                if (notif.incidentId) {
                  selectIncidentById(notif.incidentId);
                  setDrawerOpen(false);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  markAsRead(notif.id);
                  if (notif.incidentId) {
                    selectIncidentById(notif.incidentId);
                    setDrawerOpen(false);
                  }
                }
              }}
              className={cn(
                'w-full text-left rounded-lg border p-3 transition-colors cursor-pointer',
                notif.read
                  ? 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)]/50'
                  : 'border-[#2563EB]/35 bg-blue-50/50 dark:bg-blue-950/25'
              )}
            >
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5">{getTypeIcon(notif.type)}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {notif.title}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-secondary)] shrink-0">
                      {notif.timestamp}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                    {notif.message}
                  </p>
                  {notif.incidentId && (
                    <span className="inline-block mt-1.5 text-[11px] font-semibold text-[#2563EB] dark:text-[#38BDF8]">
                      Inspect Incident #{notif.incidentId.slice(0, 8)} →
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </ResponsiveDrawer>
  );
};

export const NotificationPanel = NotificationDrawer;
