import React from 'react';
import { Link } from 'react-router-dom';
import { Lock, LogOut, ShieldAlert } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import {
  getActiveBuildPortal,
  getHomePathForRole,
  PORTAL_DEFINITIONS,
  ROLE_PERMISSION_SPECS,
  canAccessPortal,
  type PortalKey,
} from '../../config/rbac';
import type { UserRole } from '../../types';
import { buttonClasses, SecondaryButton } from '../ui';

interface RoleProtectedRouteProps {
  allowedRoles: UserRole[];
  requiredPortal?: PortalKey;
  attemptedArea?: string;
  children: React.ReactNode;
}

export const RoleProtectedRoute: React.FC<RoleProtectedRouteProps> = ({
  allowedRoles,
  requiredPortal,
  attemptedArea,
  children,
}) => {
  const { user, logout } = useAuthStore();
  const buildMode = getActiveBuildPortal();

  if (!user) {
    return null;
  }

  const portalAllowed =
    (buildMode === 'unified' || canAccessPortal(user.role, buildMode)) &&
    (!requiredPortal || canAccessPortal(user.role, requiredPortal));
  const routeAllowed = allowedRoles.includes(user.role);

  if (portalAllowed && routeAllowed) {
    return <>{children}</>;
  }

  const roleSpec = ROLE_PERMISSION_SPECS[user.role];
  const homePath = getHomePathForRole(user.role, 'unified');
  const buildDef = buildMode !== 'unified' ? PORTAL_DEFINITIONS[buildMode] : null;
  const areaLabel =
    attemptedArea || (requiredPortal ? PORTAL_DEFINITIONS[requiredPortal].title : undefined);

  return (
    <div className="mx-auto max-w-2xl py-8 px-4 space-y-5">
      <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-[var(--bg-surface)] p-6 space-y-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-400 border border-rose-200 dark:border-rose-900/60">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 dark:bg-rose-950/60 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#DC2626] dark:text-rose-300">
              <Lock className="h-3 w-3" />
              Role-Based Access Restricted
            </span>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              {buildDef
                ? `This standalone website is locked to ${buildDef.shortLabel} accounts`
                : `Restricted Section${areaLabel ? `: ${areaLabel}` : ''}`}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              You are signed in as <strong>{roleSpec.displayName}</strong> ({user.email}).{' '}
              {buildDef
                ? `This dedicated ${buildDef.title} only permits roles: ${buildDef.allowedRoles.join(', ')}.`
                : `Only ${allowedRoles.join(', ')} accounts are authorized to open this module.`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-color)] text-xs">
          <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-1.5">
            <p className="font-bold text-emerald-800 dark:text-emerald-300">
              Authorized for Your Role ({user.role})
            </p>
            <ul className="space-y-1 text-[11px] text-[var(--text-secondary)] list-disc list-inside">
              {roleSpec.canAccess.slice(0, 5).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 p-3 space-y-1.5">
            <p className="font-bold text-rose-800 dark:text-rose-300">
              Blocked for Your Role
            </p>
            <ul className="space-y-1 text-[11px] text-[var(--text-secondary)] list-disc list-inside">
              {roleSpec.cannotAccess.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--border-color)]">
          <SecondaryButton
            size="sm"
            leftIcon={<LogOut className="h-3.5 w-3.5" />}
            onClick={logout}
          >
            Sign Out &amp; Switch Login Type
          </SecondaryButton>
          {buildMode === 'unified' && (
            <Link to={homePath} className={buttonClasses({ variant: 'primary', size: 'sm' })}>
              Go to My Authorized Portal
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};
