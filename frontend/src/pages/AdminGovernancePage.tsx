import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  HeartHandshake,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
  XCircle,
} from 'lucide-react';
import { adminApi, type SystemStats } from '../api/admin';
import { patientApi } from '../api/patients';
import { hospitalApi } from '../api/hospitals';
import { responderApi } from '../api/responders';
import { useAuthStore } from '../store/authStore';
import { PORTAL_DEFINITIONS, ROLE_PERMISSION_SPECS, type PortalKey } from '../config/rbac';
import type { Hospital, Responder, User, UserRole } from '../types';
import { StatCard } from '../components/common/StatCard';
import { StatusBadge } from '../components/common/Badge';
import {
  EmergencyAlertBanner,
  EmptyState,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../components/ui';
import { cn } from '../utils/cn';

type GovernanceTab = 'matrix' | 'users' | 'hospitals' | 'responders';

const ROLE_OPTIONS: UserRole[] = ['CITIZEN', 'RESPONDER', 'HOSPITAL_STAFF', 'ADMIN'];
const PORTAL_ORDER: PortalKey[] = ['citizen', 'hospital', 'admin'];

export const AdminGovernancePage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.user);
  const [activeTab, setActiveTab] = useState<GovernanceTab>('matrix');
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [responders, setResponders] = useState<Responder[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(
    null
  );

  const loadGovernanceData = useCallback(async (showSpinner = true) => {
    if (showSpinner) {
      setIsLoading(true);
    }
    try {
      const [statsRes, usersRes, hospitalsRes, respondersRes] = await Promise.allSettled([
        adminApi.getSystemStats(),
        patientApi.getAllUsers(),
        hospitalApi.getHospitals(),
        responderApi.getResponders(),
      ]);

      if (statsRes.status === 'fulfilled') setStats(statsRes.value);
      if (usersRes.status === 'fulfilled') setUsers(usersRes.value);
      if (hospitalsRes.status === 'fulfilled') setHospitals(hospitalsRes.value);
      if (respondersRes.status === 'fulfilled') setResponders(respondersRes.value);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      adminApi.getSystemStats(),
      patientApi.getAllUsers(),
      hospitalApi.getHospitals(),
      responderApi.getResponders(),
    ]).then(([statsRes, usersRes, hospitalsRes, respondersRes]) => {
      if (!active) return;
      if (statsRes.status === 'fulfilled') setStats(statsRes.value);
      if (usersRes.status === 'fulfilled') setUsers(usersRes.value);
      if (hospitalsRes.status === 'fulfilled') setHospitals(hospitalsRes.value);
      if (respondersRes.status === 'fulfilled') setResponders(respondersRes.value);
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleUserStatus = async (target: User) => {
    const nextActive = target.isActive === false;
    setBusyKey(`user-status-${target.id}`);
    setFeedback(null);
    try {
      const updated = await adminApi.updateUserStatus(target.id, nextActive);
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, ...updated } : u)));
      setFeedback({
        tone: 'success',
        message: `${target.fullName} account ${nextActive ? 'activated' : 'suspended'}.`,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to update user status.';
      setFeedback({ tone: 'danger', message });
    } finally {
      setBusyKey(null);
    }
  };

  const handleChangeUserRole = async (target: User, nextRole: UserRole) => {
    if (target.role === nextRole) return;
    setBusyKey(`user-role-${target.id}`);
    setFeedback(null);
    try {
      const updated = await adminApi.updateUserRole(target.id, nextRole);
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, ...updated } : u)));
      setFeedback({
        tone: 'success',
        message: `Assigned ${target.fullName} to ${nextRole.replace(/_/g, ' ')}.`,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to assign role.';
      setFeedback({ tone: 'danger', message });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleHospital = async (hospital: Hospital) => {
    const nextActive = !hospital.isActive;
    setBusyKey(`hospital-${hospital.id}`);
    setFeedback(null);
    try {
      const updated = await adminApi.verifyHospital(hospital.id, nextActive);
      setHospitals((prev) => prev.map((h) => (h.id === hospital.id ? { ...h, ...updated } : h)));
      setFeedback({
        tone: 'success',
        message: `${hospital.name} marked ${nextActive ? 'ACTIVE & VERIFIED' : 'INACTIVE'}.`,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to verify hospital.';
      setFeedback({ tone: 'danger', message });
    } finally {
      setBusyKey(null);
    }
  };

  const handleVerifyResponder = async (responder: Responder, status: 'VERIFIED' | 'REJECTED') => {
    setBusyKey(`responder-${responder.id}`);
    setFeedback(null);
    try {
      const updated = await adminApi.verifyResponder(responder.id, status);
      setResponders((prev) =>
        prev.map((r) => (r.id === responder.id ? { ...r, ...updated } : r))
      );
      setFeedback({
        tone: 'success',
        message: `Responder ${responder.name} certification updated to ${status}.`,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to update responder status.';
      setFeedback({ tone: 'danger', message });
    } finally {
      setBusyKey(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
      const matchesSearch =
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phoneNumber || '').toLowerCase().includes(q);
      return matchesRole && matchesSearch;
    });
  }, [users, roleFilter, searchQuery]);

  const pendingRespondersCount = responders.filter(
    (r) => (r.verificationStatus || 'PENDING').toUpperCase() === 'PENDING'
  ).length;
  const activeHospitalsCount = hospitals.filter((h) => h.isActive).length;

  if (isLoading && users.length === 0 && hospitals.length === 0) {
    return <LoadingState message="Loading Admin Governance Console..." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Role Access & Partner Governance"
        description="Enforce portal segregation across Citizen / Patient, Hospital Staff, and System Admin websites, moderate accounts, and certify partners."
        icon={<ShieldCheck className="h-5 w-5 text-[#2563EB]" />}
        badge={
          <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
            <Lock className="h-3 w-3" />
            ADMIN PORTAL ONLY
          </span>
        }
        actions={
          <SecondaryButton
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void loadGovernanceData(true)}
          >
            Refresh Registry
          </SecondaryButton>
        }
      />

      {feedback && (
        <EmergencyAlertBanner
          tone={feedback.tone === 'danger' ? 'danger' : 'success'}
          badgeText={feedback.tone === 'danger' ? 'ACTION FAILED' : 'GOVERNANCE UPDATED'}
          title={feedback.message}
          actions={
            <SecondaryButton size="sm" onClick={() => setFeedback(null)}>
              Dismiss
            </SecondaryButton>
          }
        />
      )}

      {/* Top Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Accounts"
          value={stats?.totalUsers ?? users.length}
          subtitle={`${users.filter((u) => u.isActive !== false).length} active accounts`}
          icon={Users}
          color="blue"
          onClick={() => setActiveTab('users')}
        />
        <StatCard
          title="Partner Hospitals"
          value={stats?.totalHospitals ?? hospitals.length}
          subtitle={`${activeHospitalsCount} verified & active`}
          icon={Building2}
          color="cyan"
          onClick={() => setActiveTab('hospitals')}
        />
        <StatCard
          title="First Responders"
          value={responders.length}
          subtitle={`${pendingRespondersCount} pending verification`}
          icon={HeartHandshake}
          color="green"
          onClick={() => setActiveTab('responders')}
        />
        <StatCard
          title="Active Emergencies"
          value={stats?.activeEmergencies ?? 0}
          subtitle={`${stats?.resolvedEmergencies ?? 0} resolved emergencies`}
          icon={Activity}
          color="red"
        />
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-1.5">
        {(
          [
            { id: 'matrix', label: 'RBAC & Portal Segregation Matrix', count: 3 },
            { id: 'users', label: 'User Accounts & Roles', count: users.length },
            { id: 'hospitals', label: 'Hospital Verification', count: hospitals.length },
            { id: 'responders', label: 'Responder Certification', count: responders.length },
          ] as Array<{ id: GovernanceTab; label: string; count: number }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
              activeTab === tab.id
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]'
            )}
          >
            <span>{tab.label}</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                activeTab === tab.id
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
              )}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* TAB 1: RBAC Matrix */}
      {activeTab === 'matrix' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {PORTAL_ORDER.map((portalKey) => {
              const portal = PORTAL_DEFINITIONS[portalKey];
              return (
                <section
                  key={portal.key}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-full border border-[var(--border-color)] bg-[var(--bg-surface-secondary)] px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase text-[#2563EB] dark:text-[#38BDF8]">
                          {portal.badgeText}
                        </span>
                        <h3 className="mt-2 text-sm font-bold text-[var(--text-primary)]">
                          {portal.title}
                        </h3>
                      </div>
                      <span className="font-mono text-[11px] rounded border border-[var(--border-color)] px-2 py-0.5 text-[var(--text-secondary)]">
                        {portal.homePath}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {portal.subtitle}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Authorized Roles:
                      </span>
                      {portal.allowedRoles.map((role) => (
                        <StatusBadge key={role} status={role} variant="role" />
                      ))}
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        Permitted Capabilities
                      </p>
                      <ul className="space-y-1.5">
                        {portal.allowsCapabilities.map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-2 text-xs text-[var(--text-secondary)]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#10B981] mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                        Strictly Restricted From
                      </p>
                      <ul className="space-y-1.5">
                        {portal.restrictedFrom.map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-2 text-xs text-[var(--text-secondary)]"
                          >
                            <XCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626] mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--border-color)] flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Public Self-Registration</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {portal.canSelfRegister ? 'Enabled (Citizen / Responder)' : 'Admin Provisioned Only'}
                    </span>
                  </div>
                </section>
              );
            })}
          </div>

          {/* Role-Level Access Boundaries */}
          <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                Per-Role Route & API Access Policy
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Patient &amp; Citizen share the unified <span className="font-mono">CITIZEN</span> identity and portal; First Responders operate via Field Responder Mode inside the same portal.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {ROLE_OPTIONS.map((roleKey) => {
                const spec = ROLE_PERMISSION_SPECS[roleKey];
                return (
                  <div
                    key={spec.role}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)]/40 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[var(--text-primary)]">
                          {spec.displayName}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          {spec.summary}
                        </p>
                      </div>
                      <StatusBadge status={spec.role} variant="role" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                      <div className="rounded-lg border border-emerald-200/70 dark:border-emerald-900/50 bg-[var(--bg-surface)] p-3 space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          Allowed Routes
                        </p>
                        <ul className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                          {spec.canAccess.map((routeText) => (
                            <li key={routeText}>• {routeText}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-lg border border-rose-200/70 dark:border-rose-900/50 bg-[var(--bg-surface)] p-3 space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                          Blocked Routes &amp; APIs
                        </p>
                        <ul className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                          {spec.cannotAccess.map((routeText) => (
                            <li key={routeText}>✕ {routeText}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Users & Role Assignment */}
      {activeTab === 'users' && (
        <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by full name, email, or phone..."
                className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)]/50 pl-9 pr-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', ...ROLE_OPTIONS] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={cn(
                    'rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer',
                    roleFilter === r
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {r === 'ALL' ? 'All Roles' : r === 'CITIZEN' ? 'CITIZEN / PATIENT' : r.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No matching accounts"
              description="Adjust your role filter or search query."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-color)] text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                    <th className="py-2.5 px-3 font-semibold">User</th>
                    <th className="py-2.5 px-3 font-semibold">Portal Scope</th>
                    <th className="py-2.5 px-3 font-semibold">Assigned Role</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {filteredUsers.map((account) => {
                    const isSelf = currentUser?.id === account.id;
                    const isActive = account.isActive !== false;
                    return (
                      <tr key={account.id} className="hover:bg-[var(--bg-surface-secondary)]/30">
                        <td className="py-3 px-3">
                          <p className="font-semibold text-[var(--text-primary)]">
                            {account.fullName}
                            {isSelf && (
                              <span className="ml-2 text-[10px] font-bold text-[#2563EB] dark:text-[#38BDF8]">
                                (You)
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {account.email} {account.phoneNumber ? `· ${account.phoneNumber}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                            {account.role === 'HOSPITAL_STAFF'
                              ? 'Hospital Staff Portal'
                              : account.role === 'ADMIN'
                                ? 'Admin Command Portal'
                                : 'Citizen / Patient Portal'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <StatusBadge status={account.role} variant="role" />
                            <select
                              aria-label={`Role for ${account.fullName}`}
                              disabled={isSelf || busyKey === `user-role-${account.id}`}
                              value={account.role}
                              onChange={(e) =>
                                handleChangeUserRole(account, e.target.value as UserRole)
                              }
                              className="rounded border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-primary)] disabled:opacity-50"
                            >
                              {ROLE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt === 'CITIZEN' ? 'CITIZEN (Patient/Citizen)' : opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold',
                              isActive
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                            )}
                          >
                            {isActive ? 'ACTIVE' : 'SUSPENDED'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <SecondaryButton
                            size="sm"
                            tone={isActive ? 'danger' : 'blue'}
                            disabled={isSelf || busyKey === `user-status-${account.id}`}
                            leftIcon={
                              isActive ? (
                                <UserX className="h-3.5 w-3.5" />
                              ) : (
                                <UserCheck className="h-3.5 w-3.5" />
                              )
                            }
                            onClick={() => handleToggleUserStatus(account)}
                          >
                            {isActive ? 'Suspend' : 'Activate'}
                          </SecondaryButton>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Partner Hospitals Verification */}
      {activeTab === 'hospitals' && (
        <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
          {hospitals.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="No hospitals registered"
              description="Register partner hospitals from the Hospitals directory."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {hospitals.map((hospital) => (
                <div
                  key={hospital.id}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)]/30 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-[var(--text-primary)]">
                        {hospital.name}
                      </h4>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        {hospital.address}
                      </p>
                      <p className="text-[11px] font-mono text-[var(--text-secondary)] mt-1">
                        ICU: {hospital.availableIcus} · ER Cap: {hospital.emergencyCapacity} · Amb:{' '}
                        {hospital.availableAmbulances}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-[10px] font-bold',
                        hospital.isActive
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                      )}
                    >
                      {hospital.isActive ? 'ACTIVE PARTNER' : 'SUSPENDED'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)]">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      {hospital.phoneNumber}
                    </span>
                    <SecondaryButton
                      size="sm"
                      tone={hospital.isActive ? 'danger' : 'blue'}
                      disabled={busyKey === `hospital-${hospital.id}`}
                      onClick={() => handleToggleHospital(hospital)}
                    >
                      {hospital.isActive ? 'Deactivate Partner' : 'Verify & Activate'}
                    </SecondaryButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: Responder Certification */}
      {activeTab === 'responders' && (
        <section className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
          {responders.length === 0 ? (
            <EmptyState
              icon={<HeartHandshake className="h-5 w-5" />}
              title="No community responders registered"
              description="Responders appear here once registered inside the Citizen / Patient Portal."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {responders.map((responder) => {
                const status = (responder.verificationStatus || 'PENDING').toUpperCase();
                return (
                  <div
                    key={responder.id}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-secondary)]/30 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-[var(--text-primary)]">
                          {responder.name}
                        </h4>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {responder.organization || 'Volunteer Network'} · {responder.specialization}
                        </p>
                        {responder.certificateDetails && (
                          <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                            Cert: {responder.certificateDetails}
                          </p>
                        )}
                      </div>
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-[10px] font-bold',
                          status === 'VERIFIED'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : status === 'REJECTED'
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                        )}
                      >
                        {status}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-color)]">
                      {status !== 'REJECTED' && (
                        <SecondaryButton
                          size="sm"
                          tone="danger"
                          disabled={busyKey === `responder-${responder.id}`}
                          leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
                          onClick={() => handleVerifyResponder(responder, 'REJECTED')}
                        >
                          Reject
                        </SecondaryButton>
                      )}
                      {status !== 'VERIFIED' && (
                        <PrimaryButton
                          size="sm"
                          disabled={busyKey === `responder-${responder.id}`}
                          leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
                          onClick={() => handleVerifyResponder(responder, 'VERIFIED')}
                        >
                          Verify Responder
                        </PrimaryButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
