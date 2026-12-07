import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PORTAL_DEFINITIONS,
  ROLE_PERMISSION_SPECS,
  canAccessPortal,
  canAccessRoute,
  getHomePathForRole,
  getPortalForRole,
} from '../src/config/rbac.ts';

test('Patient and Citizen belong to the same unified Citizen/Patient portal', () => {
  assert.equal(getPortalForRole('CITIZEN'), 'citizen');
  assert.equal(getPortalForRole('RESPONDER'), 'citizen');
  assert.deepEqual(PORTAL_DEFINITIONS.citizen.allowedRoles, ['CITIZEN', 'RESPONDER']);
  assert.equal(ROLE_PERMISSION_SPECS.CITIZEN.portalKey, 'citizen');
  assert.equal(ROLE_PERMISSION_SPECS.RESPONDER.portalKey, 'citizen');
  assert.equal(getHomePathForRole('CITIZEN', 'unified'), '/citizen');
  assert.equal(getHomePathForRole('RESPONDER', 'unified'), '/citizen');
});

test('Hospital Staff and Admin are segregated to dedicated portals', () => {
  assert.equal(getPortalForRole('HOSPITAL_STAFF'), 'hospital');
  assert.equal(getPortalForRole('ADMIN'), 'admin');
  assert.equal(getHomePathForRole('HOSPITAL_STAFF', 'unified'), '/hospital');
  assert.equal(getHomePathForRole('ADMIN', 'unified'), '/admin');

  assert.equal(canAccessPortal('CITIZEN', 'hospital'), false);
  assert.equal(canAccessPortal('CITIZEN', 'admin'), false);
  assert.equal(canAccessPortal('RESPONDER', 'hospital'), false);
  assert.equal(canAccessPortal('RESPONDER', 'admin'), false);
  assert.equal(canAccessPortal('HOSPITAL_STAFF', 'citizen'), false);
  assert.equal(canAccessPortal('HOSPITAL_STAFF', 'admin'), false);
  assert.equal(canAccessPortal('ADMIN', 'citizen'), false);
  assert.equal(canAccessPortal('ADMIN', 'hospital'), false);
});

test('Unified route-level RBAC guards block unauthorized modules', () => {
  // CITIZEN
  assert.equal(canAccessRoute('CITIZEN', '/citizen', 'unified'), true);
  assert.equal(canAccessRoute('CITIZEN', '/patients', 'unified'), true);
  assert.equal(canAccessRoute('CITIZEN', '/devices', 'unified'), true);
  assert.equal(canAccessRoute('CITIZEN', '/admin', 'unified'), false);
  assert.equal(canAccessRoute('CITIZEN', '/admin/governance', 'unified'), false);
  assert.equal(canAccessRoute('CITIZEN', '/hospital', 'unified'), false);
  assert.equal(canAccessRoute('CITIZEN', '/audit-logs', 'unified'), false);
  assert.equal(canAccessRoute('CITIZEN', '/ambulances', 'unified'), false);

  // RESPONDER inside Citizen/Patient Portal
  assert.equal(canAccessRoute('RESPONDER', '/citizen', 'unified'), true);
  assert.equal(canAccessRoute('RESPONDER', '/responder', 'unified'), true);
  assert.equal(canAccessRoute('RESPONDER', '/ambulances', 'unified'), false);
  assert.equal(canAccessRoute('RESPONDER', '/patients', 'unified'), false);
  assert.equal(canAccessRoute('RESPONDER', '/hospital', 'unified'), false);
  assert.equal(canAccessRoute('RESPONDER', '/admin', 'unified'), false);

  // HOSPITAL_STAFF
  assert.equal(canAccessRoute('HOSPITAL_STAFF', '/hospital', 'unified'), true);
  assert.equal(canAccessRoute('HOSPITAL_STAFF', '/ambulances', 'unified'), true);
  assert.equal(canAccessRoute('HOSPITAL_STAFF', '/patients', 'unified'), true);
  assert.equal(canAccessRoute('HOSPITAL_STAFF', '/citizen', 'unified'), false);
  assert.equal(canAccessRoute('HOSPITAL_STAFF', '/admin', 'unified'), false);
  assert.equal(canAccessRoute('HOSPITAL_STAFF', '/audit-logs', 'unified'), false);

  // ADMIN
  assert.equal(canAccessRoute('ADMIN', '/admin', 'unified'), true);
  assert.equal(canAccessRoute('ADMIN', '/admin/governance', 'unified'), true);
  assert.equal(canAccessRoute('ADMIN', '/audit-logs', 'unified'), true);
  assert.equal(canAccessRoute('ADMIN', '/hospital', 'unified'), false);
  assert.equal(canAccessRoute('ADMIN', '/citizen', 'unified'), false);
});

test('Segregated portal build modes enforce strict portal isolation', () => {
  assert.equal(canAccessRoute('CITIZEN', '/citizen', 'citizen'), true);
  assert.equal(canAccessRoute('ADMIN', '/admin', 'citizen'), false);
  assert.equal(canAccessRoute('HOSPITAL_STAFF', '/hospital', 'citizen'), false);

  assert.equal(canAccessRoute('HOSPITAL_STAFF', '/hospital', 'hospital'), true);
  assert.equal(canAccessRoute('ADMIN', '/admin', 'hospital'), false);
  assert.equal(canAccessRoute('CITIZEN', '/citizen', 'hospital'), false);

  assert.equal(canAccessRoute('ADMIN', '/admin', 'admin'), true);
  assert.equal(canAccessRoute('ADMIN', '/admin/governance', 'admin'), true);
  assert.equal(canAccessRoute('HOSPITAL_STAFF', '/hospital', 'admin'), false);
  assert.equal(canAccessRoute('CITIZEN', '/citizen', 'admin'), false);
});

test('Only Citizen/Patient portal allows self-registration', () => {
  assert.equal(PORTAL_DEFINITIONS.citizen.canSelfRegister, true);
  assert.equal(PORTAL_DEFINITIONS.hospital.canSelfRegister, false);
  assert.equal(PORTAL_DEFINITIONS.admin.canSelfRegister, false);
});
