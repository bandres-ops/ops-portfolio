import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { canJoinAttendanceRoom } = require('../../src/services/socketAttendanceAuthorization');
const permissionCheck = (permissions, key) => Boolean(permissions?.[key]);

describe('attendance Socket.IO room authorization', () => {
  it('allows an authorized event administrator', () => {
    expect(canJoinAttendanceRoom({ role: 'admin' }, { allowed: true, scope: 'admin' }, permissionCheck)).toBe(true);
  });

  it('allows event staff only with registrations.read', () => {
    expect(canJoinAttendanceRoom({ role: 'staff' }, { allowed: true, scope: 'staff', permissions: { 'registrations.read': true } }, permissionCheck)).toBe(true);
    expect(canJoinAttendanceRoom({ role: 'staff' }, { allowed: true, scope: 'staff', permissions: { 'registrations.read': false } }, permissionCheck)).toBe(false);
  });

  it('never joins a room when event authorization failed', () => {
    expect(canJoinAttendanceRoom({ role: 'superadmin' }, { allowed: false, scope: 'admin' }, permissionCheck)).toBe(false);
  });
});
