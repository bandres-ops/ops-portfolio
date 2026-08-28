import { describe, expect, it } from 'vitest';
const {
  PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  EVENT_PERMISSION_KEYS,
  buildEventPermissions,
} = require('../../src/middleware/auth');

describe('incident permissions', () => {
  it('exposes the incident action catalog through the canonical event permission map', () => {
    expect(EVENT_PERMISSION_KEYS).toEqual(expect.arrayContaining([
      PERMISSIONS.INCIDENT_VIEW,
      PERMISSIONS.INCIDENT_CREATE,
      PERMISSIONS.INCIDENT_UPDATE_OWN,
      PERMISSIONS.INCIDENT_CHANGE_SEVERITY,
      PERMISSIONS.INCIDENT_ASSIGN,
      PERMISSIONS.INCIDENT_RESOLVE,
    ]));
  });

  it('keeps the operational defaults scoped to the real staff roles', () => {
    expect(ROLE_DEFAULT_PERMISSIONS.kiosk).not.toHaveProperty(PERMISSIONS.INCIDENT_VIEW);
    expect(ROLE_DEFAULT_PERMISSIONS.checker).toMatchObject({
      [PERMISSIONS.INCIDENT_VIEW]: true,
      [PERMISSIONS.INCIDENT_CREATE]: true,
      [PERMISSIONS.INCIDENT_UPDATE_OWN]: true,
    });
    expect(ROLE_DEFAULT_PERMISSIONS.checker).not.toHaveProperty(PERMISSIONS.INCIDENT_RESOLVE);
    expect(ROLE_DEFAULT_PERMISSIONS.lead).toHaveProperty(PERMISSIONS.INCIDENT_RESOLVE, true);
    expect(ROLE_DEFAULT_PERMISSIONS.coordinator).toMatchObject({
      [PERMISSIONS.INCIDENT_CHANGE_SEVERITY]: true,
      [PERMISSIONS.INCIDENT_ASSIGN]: true,
      [PERMISSIONS.INCIDENT_RESOLVE]: true,
    });
  });

  it('does not allow a stored override to introduce permissions outside the canonical event map', () => {
    const permissions = buildEventPermissions({ [PERMISSIONS.INCIDENT_VIEW]: true, 'incident.delete': true });
    expect(permissions).toHaveProperty(PERMISSIONS.INCIDENT_VIEW, true);
    expect(permissions).not.toHaveProperty('incident.delete');
  });
});
