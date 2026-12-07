import type { UserRole } from '../types';

export type PortalKey = 'citizen' | 'hospital' | 'admin';
export type BuildPortalMode = PortalKey | 'unified';

export interface PortalDefinition {
  key: PortalKey;
  title: string;
  shortLabel: string;
  badgeText: string;
  subtitle: string;
  homePath: string;
  allowedRoles: UserRole[];
  canSelfRegister: boolean;
  allowsCapabilities: string[];
  restrictedFrom: string[];
}

/**
 * Authoritative RBAC & Portal Segregation Policy.
 * Note: Citizen and Patient represent the same unified identity (`CITIZEN` role),
 * and Field Responder workflows (`RESPONDER`) live inside the Citizen/Patient portal
 * as an integrated Field Responder Mode tab.
 */
export const PORTAL_DEFINITIONS: Record<PortalKey, PortalDefinition> = {
  citizen: {
    key: 'citizen',
    title: 'Citizen / Patient Emergency Portal',
    shortLabel: 'Citizen / Patient',
    badgeText: 'CITIZEN / PATIENT PORTAL',
    subtitle:
      'Unified Citizen & Patient care portal with present-GPS SOS dispatch, Medical ID, hardware monitoring, and integrated Field Responder mode.',
    homePath: '/citizen',
    allowedRoles: ['CITIZEN', 'RESPONDER'],
    canSelfRegister: true,
    allowsCapabilities: [
      'One-tap Present-GPS SOS trigger (works online & locally offline) + live 500m Accident Zone map',
      'Unified Digital Medical ID, blood group, allergies, emergency contacts, medical uploads & personal invoices',
      'Integrated Field Responder Mode tab (claim nearby unclaimed emergencies & mission lifecycle for responder accounts)',
      'Personal ESP32 / smartwatch pairing, BLE & live vitals telemetry, AI First-Aid guidance, and Prototype Simulation Lab',
      'Read-only nearby Partner Hospitals directory & own Emergency Alerts tracker',
    ],
    restrictedFrom: [
      'Admin system metrics, user role/status moderation, partner approvals & global System Audit Logs',
      'Hospital ER intake Accept/Decline controls, trauma bay prep desk & hospital bed/ICU edits',
      'Global patient/user registries, fleet ambulance management & network responder administration',
    ],
  },
  hospital: {
    key: 'hospital',
    title: 'Hospital Staff Triage Portal',
    shortLabel: 'Hospital Staff',
    badgeText: 'HOSPITAL STAFF PORTAL',
    subtitle:
      'Dedicated Emergency Department command workspace for inbound casualty triage, trauma bay preparation, and ICU capacity.',
    homePath: '/hospital',
    allowedRoles: ['HOSPITAL_STAFF'],
    canSelfRegister: false,
    allowsCapabilities: [
      'Hospital Command Dashboard with live inbound casualty queue & Hospital Perimeter Accident Zone map',
      '1-click Accept / Decline inbound emergencies and 6-stage Trauma Bay Preparation tracker',
      'Assigned facility ICU beds, ER capacity, and stationed ambulance count updates',
      'Inbound Patient intake records, clinical expense verification, Ambulance Fleet & Responder coordination, and AI Clinical Triage',
    ],
    restrictedFrom: [
      'Personal Citizen SOS launcher, private contact vault & Field Responder bystander claim workflows',
      'Admin account moderation, role assignment, hospital/responder verification & System Audit Logs',
    ],
  },
  admin: {
    key: 'admin',
    title: 'System Administrator Command Portal',
    shortLabel: 'System Admin',
    badgeText: 'ADMIN COMMAND PORTAL',
    subtitle:
      'Central governance, cross-network live dispatch oversight, user role & partner verification, and immutable audit trails.',
    homePath: '/admin',
    allowedRoles: ['ADMIN'],
    canSelfRegister: false,
    allowsCapabilities: [
      'Network Command Overview with real-time KPIs, dispatch analytics, and system-wide SSE Accident Zone GIS',
      'Governance Console: activate/deactivate accounts, assign user roles, verify partner hospitals & certify responders',
      'Full cross-network operational access: Live Incidents, Hospitals, Ambulance Fleet, First Responders, Registered Users & Global ESP32 Fleet',
      'Immutable System Audit Logs, AI Clinical Triage, and Prototype Simulation Lab',
    ],
    restrictedFrom: [
      'Citizen/Patient personal self-care workspace & Hospital Staff shift-specific intake workflow',
    ],
  },
};

export interface RolePermissionSpec {
  role: UserRole;
  displayName: string;
  portalKey: PortalKey;
  summary: string;
  canAccess: string[];
  cannotAccess: string[];
}

export const ROLE_PERMISSION_SPECS: Record<UserRole, RolePermissionSpec> = {
  CITIZEN: {
    role: 'CITIZEN',
    displayName: 'Citizen / Patient (Unified Role)',
    portalKey: 'citizen',
    summary:
      'Patient and Citizen share one unified portal for personal SOS dispatch, Accident Zones, Medical ID, and wearables.',
    canAccess: [
      '/citizen (Citizen / Patient Dashboard, SOS trigger, Accident Zone map)',
      '/emergencies (Own emergency incidents & active zones)',
      '/patients (Own Digital Medical ID, contacts, documents & expenses)',
      '/devices (Own paired ESP32 / Smartwatch monitoring)',
      '/hospitals (Read-only partner hospital directory)',
      '/ai-triage (AI First-Aid guidance)',
      '/simulation (CSP Prototype Simulation Lab)',
      '/settings (Own account profile)',
    ],
    cannotAccess: [
      '/admin & /admin/governance (Admin Command & User/Partner Moderation)',
      '/hospital (Hospital Staff Intake Command)',
      '/audit-logs (System Audit Logs)',
      '/ambulances & /responders (Fleet & Responder directories)',
    ],
  },
  RESPONDER: {
    role: 'RESPONDER',
    displayName: 'Volunteer First Responder (inside Citizen / Patient Portal)',
    portalKey: 'citizen',
    summary:
      'Operates inside the Citizen / Patient portal with an enabled Field Responder Mode tab alongside personal emergency tools.',
    canAccess: [
      '/citizen & Field Responder Mode tab (Claim nearby alerts, duty status, rescue pipeline & Accident Zone map)',
      '/emergencies (Eligible & active emergency dispatch feed)',
      '/hospitals (Read-only partner hospital directory)',
      '/ai-triage (AI First-Aid & Responder guidance)',
      '/simulation (CSP Prototype Simulation Lab)',
      '/settings (Account & responder profile)',
    ],
    cannotAccess: [
      '/admin & /admin/governance (Admin Command & Partner Moderation)',
      '/hospital (Hospital Staff Intake Command)',
      '/audit-logs (System Audit Logs)',
      '/patients (Global Patient Directory)',
    ],
  },
  HOSPITAL_STAFF: {
    role: 'HOSPITAL_STAFF',
    displayName: 'Hospital Staff (Trauma & ER Operations)',
    portalKey: 'hospital',
    summary:
      'Operates exclusively in the dedicated Hospital Staff Portal for casualty triage, trauma prep, and bed capacity.',
    canAccess: [
      '/hospital (Hospital Command, Inbound Accident Zones, Accept/Decline & Trauma Bay Prep)',
      '/emergencies (Network & inbound hospital emergencies)',
      '/hospitals (Network directory + update assigned hospital capacity)',
      '/ambulances (Fleet dispatch tracking & status updates)',
      '/responders (Field responder dispatch coordination)',
      '/patients (Inbound patient intake info & expense verification)',
      '/devices (Inbound ESP32 hardware telemetry feed)',
      '/ai-triage (AI Clinical Triage)',
      '/simulation (CSP Prototype Simulation Lab)',
      '/settings (Hospital staff account profile)',
    ],
    cannotAccess: [
      '/citizen (Citizen Personal SOS Portal)',
      '/admin & /admin/governance (Admin Governance)',
      '/audit-logs (System Audit Logs)',
    ],
  },
  ADMIN: {
    role: 'ADMIN',
    displayName: 'System Administrator',
    portalKey: 'admin',
    summary:
      'Operates in the dedicated System Administrator Portal governing users, verification, fleet, incidents, and audit trails.',
    canAccess: [
      '/admin (Central Network Command Dashboard & Analytics)',
      '/admin/governance (User roles/status, hospital & responder verification)',
      '/emergencies (All network incidents & manual dispatch/resolve)',
      '/hospitals (Create, verify & manage partner hospitals)',
      '/ambulances (Full ambulance fleet registration & telemetry)',
      '/responders (Verify & oversee community responders)',
      '/patients (Registered citizens/patients directory & expenses)',
      '/devices (Global hardware & smartwatch fleet)',
      '/ai-triage (AI Clinical Triage)',
      '/simulation (CSP Prototype Simulation Lab)',
      '/audit-logs (Immutable compliance audit logs)',
      '/settings (Admin account settings)',
    ],
    cannotAccess: [
      '/citizen (Dedicated Citizen/Patient self-service portal)',
      '/hospital (Dedicated Hospital Staff ER desk)',
    ],
  },
};

export function getActiveBuildPortal(): BuildPortalMode {
  const envVal = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_PORTAL;
  if (envVal === 'citizen' || envVal === 'hospital' || envVal === 'admin') {
    return envVal;
  }
  return 'unified';
}

export function getPortalForRole(role?: UserRole): PortalKey {
  switch (role) {
    case 'HOSPITAL_STAFF':
      return 'hospital';
    case 'ADMIN':
      return 'admin';
    case 'RESPONDER':
    case 'CITIZEN':
    default:
      return 'citizen';
  }
}

export function getHomePathForRole(
  role?: UserRole,
  buildMode: BuildPortalMode = getActiveBuildPortal()
): string {
  if (buildMode !== 'unified') {
    return PORTAL_DEFINITIONS[buildMode].homePath;
  }
  return PORTAL_DEFINITIONS[getPortalForRole(role)].homePath;
}

export function canAccessPortal(role: UserRole | undefined, portal: PortalKey): boolean {
  if (!role) return false;
  return PORTAL_DEFINITIONS[portal].allowedRoles.includes(role);
}

export const ROUTE_ALLOWED_ROLES: Array<{ prefix: string; roles: UserRole[] }> = [
  { prefix: '/admin/governance', roles: ['ADMIN'] },
  { prefix: '/admin', roles: ['ADMIN'] },
  { prefix: '/audit-logs', roles: ['ADMIN'] },
  { prefix: '/hospital', roles: ['HOSPITAL_STAFF'] },
  { prefix: '/citizen', roles: ['CITIZEN', 'RESPONDER'] },
  { prefix: '/responder', roles: ['CITIZEN', 'RESPONDER'] },
  { prefix: '/ambulances', roles: ['ADMIN', 'HOSPITAL_STAFF'] },
  { prefix: '/responders', roles: ['ADMIN', 'HOSPITAL_STAFF'] },
  { prefix: '/patients', roles: ['ADMIN', 'HOSPITAL_STAFF', 'CITIZEN'] },
  { prefix: '/devices', roles: ['ADMIN', 'HOSPITAL_STAFF', 'CITIZEN'] },
  { prefix: '/emergencies', roles: ['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN'] },
  { prefix: '/hospitals', roles: ['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN'] },
  { prefix: '/simulation', roles: ['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN'] },
  { prefix: '/ai-triage', roles: ['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN'] },
  { prefix: '/settings', roles: ['ADMIN', 'HOSPITAL_STAFF', 'RESPONDER', 'CITIZEN'] },
];

export function canAccessRoute(
  role: UserRole | undefined,
  pathname: string,
  buildMode: BuildPortalMode = getActiveBuildPortal()
): boolean {
  if (!role) return false;
  if (buildMode !== 'unified' && !canAccessPortal(role, buildMode)) {
    return false;
  }
  const clean = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  if (clean === '/') {
    return true;
  }
  const match = ROUTE_ALLOWED_ROLES.find(
    (rule) => clean === rule.prefix || clean.startsWith(`${rule.prefix}/`)
  );
  if (!match) return false;
  return match.roles.includes(role);
}
