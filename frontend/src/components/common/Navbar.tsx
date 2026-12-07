import React from 'react';
import {
  Bell,
  LogOut,
  Menu,
  Moon,
  Radio,
  Sun,
  Volume2,
  VolumeX,
  Watch,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useEmergencyStore } from '../../store/emergencyStore';
import { useNotificationStore } from '../../store/notificationStore';
import { useThemeStore } from '../../store/themeStore';
import { StatusBadge } from './Badge';
import { BrandIcon } from './BrandIcon';
import { PORTAL_DEFINITIONS, getActiveBuildPortal, getPortalForRole } from '../../config/rbac';
import { cn } from '../../utils/cn';

interface NavbarProps {
  onOpenMobileMenu?: () => void;
}

export const ApplicationHeader: React.FC<NavbarProps> = ({ onOpenMobileMenu }) => {
  const { user, logout } = useAuthStore();
  const { sseStatus, soundEnabled, toggleSound, activeIncidents } = useEmergencyStore();
  const { notifications, toggleDrawer } = useNotificationStore();
  const { theme, toggleTheme } = useThemeStore();
  const location = useLocation();
  const buildPortal = getActiveBuildPortal();
  const activePortalDef =
    PORTAL_DEFINITIONS[buildPortal === 'unified' ? getPortalForRole(user?.role) : buildPortal];

  const unreadCount = notifications.filter((n) => !n.read).length;

  const getPageTitle = () => {
    const path = location.pathname;
    if (path === '/') {
      switch (user?.role) {
        case 'HOSPITAL_STAFF':
          return 'Hospital Emergency Command';
        case 'RESPONDER':
          return 'Citizen / Patient Portal · Field Responder Mode';
        case 'CITIZEN':
          return 'Citizen / Patient Emergency Portal';
        case 'ADMIN':
        default:
          return 'Admin Command Center';
      }
    }
    if (path === '/admin/governance') return 'Role Access & Partner Governance';
    if (path === '/admin') return 'System Administration';
    if (path === '/hospital') return 'Hospital Emergency Command';
    if (path === '/responder') return 'Citizen / Patient Portal · Field Responder Mode';
    if (path === '/citizen') return 'Citizen / Patient Emergency Portal';
    if (path.includes('emergencies')) return 'Live Emergency Incidents';
    if (path.includes('hospitals')) return 'Partner Hospital Network';
    if (path.includes('ambulances')) return 'Ambulance Fleet Operations';
    if (path.includes('responders')) return 'First Responder Network';
    if (path.includes('patients'))
      return user?.role === 'CITIZEN' ? 'My Digital Medical ID' : 'Citizen / Patient Registry';
    if (path.includes('devices')) return 'ESP32 Hardware & Wearables';
    if (path.includes('simulation')) return 'CSP Prototype Simulation Lab';
    if (path.includes('ai-triage'))
      return user?.role === 'CITIZEN' || user?.role === 'RESPONDER'
        ? 'AI First-Aid Guidance'
        : 'AI Clinical Triage';
    if (path.includes('audit-logs')) return 'System Audit Logs';
    if (path.includes('settings')) return 'Account Settings & Medical ID';
    return 'Emergency Operations Center';
  };

  const getSseTone = () => {
    switch (sseStatus) {
      case 'CONNECTED':
        return {
          dot: 'bg-[#10B981]',
          text: 'text-emerald-700 dark:text-emerald-300',
          label: 'Live Stream',
        };
      case 'CONNECTING':
        return {
          dot: 'bg-[#F59E0B] animate-pulse',
          text: 'text-amber-700 dark:text-amber-300',
          label: 'Connecting',
        };
      default:
        return {
          dot: 'bg-[#DC2626]',
          text: 'text-[#DC2626] dark:text-rose-300',
          label: 'Reconnecting',
        };
    }
  };

  const sse = getSseTone();

  return (
    <header className="sticky top-0 z-30 flex h-14 sm:h-16 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-color)] bg-[var(--bg-surface)] px-3 sm:px-6 transition-colors">
      {/* Left: Mobile Drawer Trigger + Brand + Route Title + Telemetry Status */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>
        )}

        <Link to="/" className="lg:hidden shrink-0" aria-label="Go to dashboard">
          <BrandIcon variant="container" size="sm" />
        </Link>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold tracking-tight text-[var(--text-primary)] truncate">
              {getPageTitle()}
            </h2>
            <span
              className={cn(
                'hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-2 py-0.5 text-[11px] font-semibold',
                sse.text
              )}
              title={`SSE stream state: ${sseStatus}`}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', sse.dot)} />
              <span>{sse.label}</span>
            </span>
            <span className="hidden xl:inline-flex items-center rounded-full border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/35 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#2563EB] dark:text-[#38BDF8]">
              {activePortalDef.badgeText}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Contextual Role Shortcut + Controls + User */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {user?.role === 'CITIZEN' && (
          <Link
            to="/devices"
            className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 dark:border-cyan-900/60 bg-cyan-50 dark:bg-cyan-950/35 px-2.5 py-1.5 text-xs font-semibold text-cyan-800 dark:text-cyan-300 hover:bg-cyan-100 dark:hover:bg-cyan-950/55 transition-colors"
          >
            <Watch className="h-3.5 w-3.5" />
            <span>ESP32 Monitoring</span>
          </Link>
        )}

        {user?.role === 'ADMIN' && activeIncidents.length > 0 && (
          <Link
            to="/emergencies"
            className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] dark:text-rose-300 hover:bg-rose-100 transition-colors"
          >
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            <span className="tabular-nums">{activeIncidents.length} Active Alerts</span>
          </Link>
        )}

        {user?.role === 'HOSPITAL_STAFF' && (
          <Link
            to="/hospital"
            className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/35 px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-blue-300 hover:bg-blue-100 transition-colors"
          >
            <span>Incoming Triage</span>
          </Link>
        )}

        {user?.role === 'RESPONDER' && (
          <Link
            to="/responder"
            className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/35 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 transition-colors"
          >
            <span>Nearby Alerts</span>
          </Link>
        )}

        {/* Theme Switcher */}
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Audio Alert Toggle */}
        <button
          type="button"
          onClick={toggleSound}
          title={soundEnabled ? 'Mute alert audio' : 'Enable alert audio'}
          aria-label={soundEnabled ? 'Mute alert audio' : 'Enable alert audio'}
          className={cn(
            'flex h-9 w-9 items-center justify-center rounded-lg border transition-colors',
            soundEnabled
              ? 'border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/35 text-[#2563EB] dark:text-blue-400'
              : 'border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
          )}
        >
          {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>

        {/* Notifications Bell */}
        <button
          type="button"
          onClick={toggleDrawer}
          title="Open notifications"
          aria-label="Open notifications drawer"
          className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white tabular-nums">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* Account & Sign Out */}
        {user && (
          <div className="flex items-center gap-2 border-l border-[var(--border-color)] pl-2 ml-0.5">
            <Link
              to="/settings"
              className="hidden sm:flex flex-col items-end hover:opacity-80 transition-opacity"
            >
              <span className="text-xs font-semibold text-[var(--text-primary)] max-w-[130px] truncate leading-tight">
                {user.fullName}
              </span>
              <StatusBadge status={user.role} variant="role" className="mt-0.5 scale-90 origin-right" />
            </Link>

            <button
              type="button"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:border-rose-300 dark:hover:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/35 hover:text-[#DC2626] dark:hover:text-rose-400 transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

export const Navbar = ApplicationHeader;
