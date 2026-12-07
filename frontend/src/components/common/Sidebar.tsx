import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Radio,
  Building2,
  Ambulance,
  HeartHandshake,
  Users,
  Cpu,
  Sparkles,
  FileText,
  Settings,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  ShieldCheck,
  FlaskConical,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useEmergencyStore } from '../../store/emergencyStore';
import { BrandIcon } from './BrandIcon';
import { StatusBadge } from './Badge';
import { ResponsiveDrawer } from '../ui/ResponsiveDrawer';
import {
  PORTAL_DEFINITIONS,
  getActiveBuildPortal,
  getHomePathForRole,
  getPortalForRole,
} from '../../config/rbac';
import type { UserRole } from '../../types';
import { cn } from '../../utils/cn';

interface NavItem {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  group: 'operations' | 'network' | 'system';
  roles: UserRole[];
  badgeKey?: 'incidents';
}

const GROUP_LABELS: Record<NavItem['group'], string> = {
  operations: 'Operations',
  network: 'Resources & Care',
  system: 'System',
};

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const ApplicationSidebar: React.FC<SidebarProps> = ({
  mobileOpen = false,
  onCloseMobile,
}) => {
  const { user } = useAuthStore();
  const { activeIncidents } = useEmergencyStore();
  const [collapsed, setCollapsed] = useState(false);

  const role: UserRole = user?.role || 'CITIZEN';
  const buildPortal = getActiveBuildPortal();
  const activePortalDef =
    PORTAL_DEFINITIONS[buildPortal === 'unified' ? getPortalForRole(role) : buildPortal];
  const homePath = getHomePathForRole(role, buildPortal);

  const isHospitalStaff = role === 'HOSPITAL_STAFF';
  const isResponder = role === 'RESPONDER';
  const isCitizen = role === 'CITIZEN';

  const navItems: NavItem[] = [
    {
      to: homePath,
      label: isHospitalStaff
        ? 'Hospital Command'
        : isCitizen || isResponder
        ? 'Citizen / Patient Portal'
        : 'Command Overview',
      icon: isCitizen || isResponder ? HeartPulse : LayoutDashboard,
      group: 'operations',
      roles: ['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN'],
    },
    {
      to: '/responder',
      label: 'Field Responder Mode',
      icon: HeartHandshake,
      group: 'operations',
      roles: ['RESPONDER'],
    },
    {
      to: '/emergencies',
      label: isCitizen ? 'My Emergency Alerts' : 'Live Incidents',
      icon: Radio,
      group: 'operations',
      roles: ['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN'],
      badgeKey: 'incidents',
    },
    {
      to: '/hospitals',
      label: 'Partner Hospitals',
      icon: Building2,
      group: 'network',
      roles: ['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN'],
    },
    {
      to: '/ambulances',
      label: 'Ambulance Fleet',
      icon: Ambulance,
      group: 'network',
      roles: ['ADMIN', 'HOSPITAL_STAFF'],
    },
    {
      to: '/responders',
      label: 'First Responders',
      icon: HeartHandshake,
      group: 'network',
      roles: ['ADMIN', 'HOSPITAL_STAFF'],
    },
    {
      to: '/patients',
      label: isCitizen ? 'My Medical ID' : 'Citizen / Patient Registry',
      icon: Users,
      group: 'network',
      roles: ['ADMIN', 'HOSPITAL_STAFF', 'CITIZEN'],
    },
    {
      to: '/devices',
      label: isCitizen ? 'My ESP32 & Watch' : 'Wearables & Hardware',
      icon: Cpu,
      group: 'network',
      roles: ['ADMIN', 'HOSPITAL_STAFF', 'CITIZEN'],
    },
    {
      to: '/simulation',
      label: 'Prototype Simulation',
      icon: FlaskConical,
      group: 'network',
      roles: ['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN'],
    },
    {
      to: '/ai-triage',
      label: isCitizen || isResponder ? 'AI First-Aid Guide' : 'AI Clinical Triage',
      icon: Sparkles,
      group: 'network',
      roles: ['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN'],
    },
    {
      to: '/admin/governance',
      label: 'RBAC & Governance',
      icon: ShieldCheck,
      group: 'system',
      roles: ['ADMIN'],
    },
    {
      to: '/audit-logs',
      label: 'Audit Logs',
      icon: FileText,
      group: 'system',
      roles: ['ADMIN'],
    },
    {
      to: '/settings',
      label: 'Settings & Profile',
      icon: Settings,
      group: 'system',
      roles: ['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN'],
    },
  ];

  const allowedItems = navItems.filter((item) => item.roles.includes(role));
  const groups: NavItem['group'][] = ['operations', 'network', 'system'];

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isExpanded = isMobileDrawer || !collapsed;

    return (
      <div className="flex h-full flex-col justify-between bg-[var(--bg-surface)] text-[var(--text-primary)]">
        {/* Top Brand + Nav Groups */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {/* Desktop Brand Header */}
          {!isMobileDrawer && (
            <div
              className={cn(
                'flex items-center pb-3 border-b border-[var(--border-color)]',
                isExpanded ? 'justify-between px-1' : 'justify-center'
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandIcon variant="container" size="md" />
                {isExpanded && (
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold tracking-tight text-[var(--text-primary)] truncate">
                      Emergency Alert
                    </p>
                    <p className="text-[11px] font-medium text-[#16B8C8] truncate">
                      &amp; Hospital Assistance
                    </p>
                  </div>
                )}
              </div>

              {isExpanded && (
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  aria-label="Collapse sidebar"
                  title="Collapse sidebar"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {!isMobileDrawer && collapsed && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Active User Role Summary */}
          {isExpanded && user && (
            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#38BDF8] truncate">
                  {activePortalDef.badgeText}
                </p>
                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {user.fullName}
                </p>
              </div>
              <StatusBadge status={role} variant="role" />
            </div>
          )}

          {/* Navigation Groups */}
          <nav aria-label="Main navigation" className="space-y-4">
            {groups.map((group) => {
              const items = allowedItems.filter((item) => item.group === group);
              if (!items.length) return null;

              return (
                <div key={group} className="space-y-1">
                  {isExpanded && (
                    <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      {GROUP_LABELS[group]}
                    </p>
                  )}
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      const Icon = item.icon;
                      const showIncidentCount =
                        item.badgeKey === 'incidents' && activeIncidents.length > 0;

                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={
                            item.to === '/' ||
                            item.to === '/citizen' ||
                            item.to === '/hospital' ||
                            item.to === '/admin'
                          }
                          onClick={isMobileDrawer ? onCloseMobile : undefined}
                          title={!isExpanded ? item.label : undefined}
                          className={({ isActive }) =>
                            cn(
                              'group flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                              !isExpanded && 'justify-center px-2',
                              isActive
                                ? 'bg-[#2563EB]/10 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA] font-semibold'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]'
                            )
                          }
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon className="h-4 w-4 shrink-0" />
                            {isExpanded && <span className="truncate">{item.label}</span>}
                          </div>

                          {showIncidentCount && isExpanded && (
                            <span className="rounded-full bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                              {activeIncidents.length}
                            </span>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Institutional Footer */}
        <div className="border-t border-[var(--border-color)] p-3 shrink-0">
          {isExpanded ? (
            <div className="flex items-center gap-2 rounded-lg bg-[var(--bg-surface-secondary)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
              <ShieldCheck className="h-4 w-4 text-[#16B8C8] shrink-0" />
              <div className="min-w-0 leading-tight">
                <p className="font-semibold text-[var(--text-primary)] truncate">
                  VVIT Nambur CSP
                </p>
                <p className="text-[10px] truncate">Emergency Assistance Grid</p>
              </div>
            </div>
          ) : (
            <div className="flex justify-center" title="VVIT Nambur CSP Network">
              <ShieldCheck className="h-4 w-4 text-[#16B8C8]" />
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Persistent Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex shrink-0 flex-col border-r border-[var(--border-color)] transition-[width] duration-200',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Responsive Mobile Navigation Drawer */}
      <ResponsiveDrawer
        isOpen={mobileOpen}
        onClose={() => onCloseMobile?.()}
        side="left"
        widthClassName="w-72"
        title={
          <div className="flex items-center gap-2.5">
            <BrandIcon variant="container" size="sm" />
            <div className="leading-tight min-w-0">
              <p className="text-[13px] font-bold text-[var(--text-primary)] truncate">
                Emergency Alert
              </p>
              <p className="text-[10px] font-medium text-[#16B8C8] truncate">
                &amp; Hospital Assistance System
              </p>
            </div>
          </div>
        }
      >
        {renderSidebarBody(true)}
      </ResponsiveDrawer>
    </>
  );
};

export const Sidebar = ApplicationSidebar;
