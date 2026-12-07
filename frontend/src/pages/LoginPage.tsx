import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  HeartPulse,
  Lock,
  Mail,
  MapPin,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useThemeStore } from '../store/themeStore';
import { BrandIcon } from '../components/common/BrandIcon';
import { Modal } from '../components/common/Modal';
import { FormField, FormInput, FormSelect, PrimaryButton, SecondaryButton } from '../components/ui';
import {
  PORTAL_DEFINITIONS,
  canAccessPortal,
  getActiveBuildPortal,
  getHomePathForRole,
  getPortalForRole,
  type PortalKey,
} from '../config/rbac';
import { cn } from '../utils/cn';
import type { UserRole } from '../types';

const LOGIN_PORTAL_TABS: Array<{ key: PortalKey; label: string; icon: React.ReactNode }> = [
  { key: 'citizen', label: 'Citizen / Patient', icon: <HeartPulse className="h-3.5 w-3.5" /> },
  { key: 'hospital', label: 'Hospital Staff', icon: <Building2 className="h-3.5 w-3.5" /> },
  { key: 'admin', label: 'System Admin', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
];

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, register, logout, isLoading } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const buildPortal = getActiveBuildPortal();
  const [selectedPortal, setSelectedPortal] = useState<PortalKey>(
    buildPortal === 'unified' ? 'citizen' : buildPortal
  );
  const effectivePortal: PortalKey = buildPortal === 'unified' ? selectedPortal : buildPortal;
  const portalSpec = PORTAL_DEFINITIONS[effectivePortal];

  // Sign-In Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Registration Modal State
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('CITIZEN');
  const [regBloodGroup, setRegBloodGroup] = useState('');
  const [regAllergies, setRegAllergies] = useState('');
  const [regConditions, setRegConditions] = useState('');
  const [regError, setRegError] = useState<string | null>(null);

  const redirectByRole = (role?: UserRole) => {
    navigate(getHomePathForRole(role, buildPortal), { replace: true });
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!email.trim() || !password) {
      setLoginError('Please enter your email address and password.');
      return;
    }
    try {
      await login(email, password);
      const currentUser = useAuthStore.getState().user;
      if (!canAccessPortal(currentUser?.role, effectivePortal)) {
        const expectedPortal = PORTAL_DEFINITIONS[getPortalForRole(currentUser?.role)];
        logout();
        setLoginError(
          `Access denied for ${portalSpec.shortLabel} sign-in: your account (${currentUser?.role}) belongs to the ${expectedPortal.shortLabel} portal.`
        );
        return;
      }
      redirectByRole(currentUser?.role);
    } catch (err: any) {
      setLoginError(err.message || 'Authentication failed. Check your credentials.');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);

    if (!regFullName.trim() || !regEmail.trim() || !regPhone.trim() || !regPassword) {
      setRegError('All required fields must be filled in.');
      return;
    }
    const phoneDigits = regPhone.replace(/[\s\-()+]/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 15 || !/^\d+$/.test(phoneDigits)) {
      setRegError('Enter a valid phone number (e.g. +91 98765 43210).');
      return;
    }
    if (regPassword.length < 6) {
      setRegError('Password must be at least 6 characters.');
      return;
    }

    try {
      await register({
        fullName: regFullName.trim(),
        email: regEmail.trim(),
        phoneNumber: regPhone.trim(),
        password: regPassword,
        role: regRole,
        bloodGroup: regBloodGroup || undefined,
        allergies: regAllergies.trim() || undefined,
        medicalConditions: regConditions.trim() || undefined,
      });
      setIsRegisterOpen(false);
      const currentUser = useAuthStore.getState().user;
      redirectByRole(currentUser?.role);
    } catch (err: any) {
      setRegError(err.message || 'Registration failed.');
    }
  };

  return (
    <div className="min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--text-primary)] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Hero Panel (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between bg-[#102A43] text-white p-10 xl:p-14 border-r border-slate-800 relative overflow-hidden">
        {/* Subtle structural grid lines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #94A3B8 1px, transparent 1px), linear-gradient(to bottom, #94A3B8 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <BrandIcon variant="container" size="lg" />
          <div>
            <p className="text-sm font-bold tracking-tight text-white">Emergency Alert</p>
            <p className="text-xs text-cyan-200">&amp; Hospital Assistance System</p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl space-y-6 my-auto py-8">
          <div className="inline-flex items-center gap-2 rounded-md border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-200">
            <Activity className="h-3.5 w-3.5 text-[#16B8C8]" />
            {buildPortal === 'unified' ? 'Role-Segregated Emergency Portals' : portalSpec.badgeText}
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl xl:text-4xl font-bold tracking-tight leading-tight text-white">
              Emergency Alert & Hospital Assistance System
            </h1>
            <p className="text-base font-medium text-cyan-200">
              Every Second Matters. Connected Healthcare. Faster Emergency Response.
            </p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Coordinating automatic ESP32 sensor impact alerts, live GPS location telemetry,
              first-responder dispatch, and hospital trauma-bay preparation on one reliable grid.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-lg border border-slate-700/80 bg-slate-900/45 p-4 space-y-1.5">
              <Cpu className="h-4.5 w-4.5 text-[#16B8C8]" />
              <p className="text-xs font-bold text-white">Hardware Triage</p>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                ESP32 MPU6050 impact & MAX30102 SpO2/pulse monitoring.
              </p>
            </div>
            <div className="rounded-lg border border-slate-700/80 bg-slate-900/45 p-4 space-y-1.5">
              <MapPin className="h-4.5 w-4.5 text-[#60A5FA]" />
              <p className="text-xs font-bold text-white">Spatial Routing</p>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Live OpenStreetMap tracking with offline regional tile cache.
              </p>
            </div>
            <div className="rounded-lg border border-slate-700/80 bg-slate-900/45 p-4 space-y-1.5">
              <ShieldCheck className="h-4.5 w-4.5 text-[#10B981]" />
              <p className="text-xs font-bold text-white">Role Command</p>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Dedicated workspaces for Citizens, Responders, Hospitals & Admins.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 border-t border-slate-800 pt-5">
          <span>Vasireddy Venkatadri Institute of Technology (VVIT) · CSE</span>
          <span>SSE Telemetry Enabled</span>
        </div>
      </aside>

      {/* Right Authentication Column */}
      <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-5 sm:p-8 lg:p-12">
        <div className="flex items-center justify-between">
          <div className="flex lg:hidden items-center gap-2.5">
            <BrandIcon variant="container" size="md" />
            <div className="leading-tight">
              <p className="text-sm font-bold text-[var(--text-primary)]">Emergency Alert</p>
              <p className="text-[11px] font-medium text-[#16B8C8]">
                &amp; Hospital Assistance System
              </p>
            </div>
          </div>
          <div className="hidden lg:block" />

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span>Dark Mode</span>
              </>
            )}
          </button>
        </div>

        <div className="mx-auto w-full max-w-md mt-6 mb-auto lg:my-auto py-4 lg:py-8 space-y-5">
          <div className="space-y-1.5">
            <span className="inline-flex items-center rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#38BDF8]">
              {portalSpec.badgeText}
            </span>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {portalSpec.title}
            </h2>
            <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed">
              {portalSpec.subtitle}
            </p>
          </div>

          {buildPortal === 'unified' && (
            <div
              role="tablist"
              aria-label="Select portal login type"
              className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-1"
            >
              {LOGIN_PORTAL_TABS.map((tab) => {
                const isSelected = effectivePortal === tab.key;
                return (
                  <button
                    key={tab.key}
                    role="tab"
                    aria-selected={isSelected}
                    type="button"
                    onClick={() => {
                      setSelectedPortal(tab.key);
                      setLoginError(null);
                    }}
                    className={cn(
                      'flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-semibold transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-[#2563EB] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {tab.icon}
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xs space-y-5">
            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)]/50 p-3 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Authorized Scope ({portalSpec.allowedRoles.join(' / ')})
              </p>
              <ul className="space-y-1">
                {portalSpec.allowsCapabilities.slice(0, 2).map((cap) => (
                  <li
                    key={cap}
                    className="flex items-start gap-1.5 text-[11px] text-[var(--text-secondary)]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#10B981] mt-0.5" />
                    <span>{cap}</span>
                  </li>
                ))}
              </ul>
            </div>

            {loginError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 p-3 text-xs text-[#DC2626] dark:text-rose-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <FormField label="Email Address" htmlFor="loginEmail" required>
                <FormInput
                  id="loginEmail"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    effectivePortal === 'hospital'
                      ? 'hospitalstaff@email.com'
                      : effectivePortal === 'admin'
                        ? 'admin@email.com'
                        : 'you@email.com'
                  }
                  leftIcon={<Mail className="h-4 w-4" />}
                  required
                />
              </FormField>

              <FormField label="Password" htmlFor="loginPassword" required>
                <FormInput
                  id="loginPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  leftIcon={<Lock className="h-4 w-4" />}
                  rightAdornment={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  }
                  required
                />
              </FormField>

              <PrimaryButton
                type="submit"
                size="lg"
                fullWidth
                isLoading={isLoading}
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Sign In to Portal
              </PrimaryButton>
            </form>

            {portalSpec.canSelfRegister ? (
              <div className="pt-4 border-t border-[var(--border-color)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs">
                <span className="text-[var(--text-secondary)]">
                  New Citizen / Patient or volunteer responder?
                </span>
                <SecondaryButton
                  size="sm"
                  tone="blue"
                  leftIcon={<UserPlus className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setRegError(null);
                    setIsRegisterOpen(true);
                  }}
                >
                  Register Emergency Profile
                </SecondaryButton>
              </div>
            ) : (
              <div className="pt-4 border-t border-[var(--border-color)] space-y-2.5 text-[11px] text-[var(--text-secondary)]">
                <p>
                  {portalSpec.shortLabel} accounts are provisioned by System Administrators and
                  cannot be self-registered.
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-secondary)]/60 px-3 py-2">
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[var(--text-primary)]">
                      Sample {portalSpec.shortLabel}:{' '}
                      <code className="font-mono">
                        {effectivePortal === 'hospital'
                          ? 'hospitalstaff@email.com'
                          : 'admin@email.com'}
                      </code>
                    </p>
                    <p>
                      Password: <code className="font-mono font-semibold">Password@123</code>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(
                        effectivePortal === 'hospital'
                          ? 'hospitalstaff@email.com'
                          : 'admin@email.com'
                      );
                      setPassword('Password@123');
                      setLoginError(null);
                    }}
                    className="rounded-md border border-[#2563EB]/40 bg-[#2563EB]/10 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/15 cursor-pointer"
                  >
                    Use Sample
                  </button>
                </div>
              </div>
            )}
          </div>

          <p className="text-[11px] text-center text-[var(--text-secondary)] lg:hidden">
            Emergency Alert & Hospital Assistance System · VVIT CSP
          </p>
        </div>

        <div className="text-[11px] text-[var(--text-secondary)] flex items-center justify-between">
          <span>Encrypted JWT Session</span>
          <span>Live OpenStreetMap + SSE Telemetry</span>
        </div>
      </main>

      {/* Registration Modal */}
      <Modal
        isOpen={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        title="Register Emergency Profile"
        subtitle="Create a Citizen or Verified Volunteer Responder account"
        maxWidth="md"
      >
        <form onSubmit={handleRegisterSubmit} className="space-y-4">
          {regError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 p-3 text-xs text-[#DC2626] dark:text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{regError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Full Name" htmlFor="regFullName" required>
              <FormInput
                id="regFullName"
                type="text"
                value={regFullName}
                onChange={(e) => setRegFullName(e.target.value)}
                placeholder="e.g. Karthik Reddy"
                leftIcon={<UserIcon className="h-3.5 w-3.5" />}
                required
              />
            </FormField>

            <FormField label="Account Role" htmlFor="regRole" required>
              <FormSelect
                id="regRole"
                value={regRole}
                onChange={(e) => setRegRole(e.target.value as UserRole)}
              >
                <option value="CITIZEN">Citizen / Patient</option>
                <option value="RESPONDER">Volunteer First Responder</option>
              </FormSelect>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Email Address" htmlFor="regEmail" required>
              <FormInput
                id="regEmail"
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="you@email.com"
                leftIcon={<Mail className="h-3.5 w-3.5" />}
                required
              />
            </FormField>

            <FormField label="Mobile Number" htmlFor="regPhone" required>
              <FormInput
                id="regPhone"
                type="tel"
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                placeholder="+91 98765 43210"
                leftIcon={<Phone className="h-3.5 w-3.5" />}
                required
              />
            </FormField>
          </div>

          <FormField
            label="Password"
            htmlFor="regPassword"
            required
            hint="Minimum 6 characters."
          >
            <FormInput
              id="regPassword"
              type="password"
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              placeholder="Create a secure password"
              leftIcon={<Lock className="h-3.5 w-3.5" />}
              minLength={6}
              required
            />
          </FormField>

          <div className="pt-3 border-t border-[var(--border-color)] space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Optional Emergency Medical Info
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormField label="Blood Group" htmlFor="regBloodGroup">
                <FormSelect
                  id="regBloodGroup"
                  value={regBloodGroup}
                  onChange={(e) => setRegBloodGroup(e.target.value)}
                >
                  <option value="">Not specified</option>
                  <option value="A+">A+</option>
                  <option value="A-">A-</option>
                  <option value="B+">B+</option>
                  <option value="B-">B-</option>
                  <option value="AB+">AB+</option>
                  <option value="AB-">AB-</option>
                  <option value="O+">O+</option>
                  <option value="O-">O-</option>
                </FormSelect>
              </FormField>

              <FormField label="Known Allergies" htmlFor="regAllergies">
                <FormInput
                  id="regAllergies"
                  type="text"
                  value={regAllergies}
                  onChange={(e) => setRegAllergies(e.target.value)}
                  placeholder="e.g. Penicillin, Peanuts"
                />
              </FormField>
            </div>

            <FormField label="Medical Conditions" htmlFor="regConditions">
              <FormInput
                id="regConditions"
                type="text"
                value={regConditions}
                onChange={(e) => setRegConditions(e.target.value)}
                placeholder="e.g. Asthma, Diabetes, Hypertension"
              />
            </FormField>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
            <SecondaryButton size="sm" onClick={() => setIsRegisterOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isLoading}>
              Create Emergency Account
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
