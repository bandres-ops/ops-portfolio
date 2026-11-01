import jwt from 'jsonwebtoken';
import { createRequire } from 'node:module';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { JWT_SECRET } from '../../src/config/env';
import { 
  buildEventPermissions,
  requirePermission,
  hasPermission, 
  mergePermissions, 
  requireRole, 
  PERMISSIONS,
  verifyAccessToken,
} from '../../src/middleware/auth';

const require = createRequire(import.meta.url);
const db = require('../../src/config/database');

afterEach(() => vi.restoreAllMocks());

describe('Auth Middleware', () => {
  it('uses the current server-side role instead of a stale role signed into the token', async () => {
    vi.spyOn(db, 'query').mockResolvedValue({ rows: [{
      id: 'user-1', email: 'user@example.test', role: 'admin', status: 'active',
      token_version: 0, organization_id: 'org-1',
    }] });
    const token = jwt.sign(
      { id: 'user-1', role: 'staff', tokenVersion: 0 },
      JWT_SECRET,
      { algorithm: 'HS256', issuer: 'identifikte-api', audience: 'identifikte-admin', expiresIn: '5m' },
    );

    const verified = await verifyAccessToken(token);

    expect(verified).toMatchObject({ id: 'user-1', role: 'admin', organizationId: 'org-1' });
  });

  it('preserves independent staff permissions and explicit revocation', () => {
    const permissions = buildEventPermissions({ 'event.form.manage': true }, { 'audit.read': true, 'cashless.access': true, 'event.form.manage': false });
    expect(permissions['audit.read']).toBe(true);
    expect(permissions['cashless.access']).toBe(true);
    expect(permissions['event.form.manage']).toBe(false);
    expect(buildEventPermissions({'staff.read': true})['audit.read']).toBe(false);
  });
  it('denies unrelated grants and accepts explicit section grants', () => {
    for (const permission of [PERMISSIONS.AUDIT_READ, PERMISSIONS.CASHLESS_ACCESS]) {
      const next = vi.fn();
      const res = {status: vi.fn().mockReturnThis(), json: vi.fn()};
      requirePermission(permission)({user: {role: 'staff'}, eventAccess: {scope: 'staff', permissions: {'staff.read': true, 'event.form.manage': true}}}, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
      requirePermission(permission)({user: {role: 'staff'}, eventAccess: {scope: 'staff', permissions: {[permission]: true}}}, res, next);
      expect(next).toHaveBeenCalledOnce();
    }
  });
  describe('mergePermissions', () => {
    it('should merge objects and ensure boolean values', () => {
      const p1 = { 'registrations.read': true, 'staff.read': false };
      const p2 = { 'staff.read': true, 'location.read': true };
      
      const merged = mergePermissions(p1, p2);
      expect(merged['registrations.read']).toBe(true);
      expect(merged['staff.read']).toBe(true);
      expect(merged['location.read']).toBe(true);
    });

    it('should handle undefined or non-object inputs gracefully', () => {
      const merged = mergePermissions({ 'registrations.read': true }, null, undefined, 'string');
      expect(merged).toEqual({ 'registrations.read': true });
    });
  });

  describe('hasPermission', () => {
    it('should return true if super wildcard * is present', () => {
      expect(hasPermission({ '*': true }, PERMISSIONS.STAFF_READ)).toBe(true);
    });

    it('should return true for domain wildcards', () => {
      expect(hasPermission({ 'registrations.*': true }, PERMISSIONS.REGISTRATIONS_UPDATE)).toBe(true);
      expect(hasPermission({ 'registrations.*': true }, PERMISSIONS.STAFF_READ)).toBe(false);
    });

    it('should return true if alias matches', () => {
      // REGISTRATIONS_UPDATE is alias for CANCEL and MARK_PAID
      expect(hasPermission({ [PERMISSIONS.REGISTRATIONS_MARK_PAID]: true }, PERMISSIONS.REGISTRATIONS_UPDATE)).toBe(true);
    });

    it('should return false if permission is missing', () => {
      expect(hasPermission({ [PERMISSIONS.STAFF_READ]: true }, PERMISSIONS.STAFF_UPDATE)).toBe(false);
    });
  });

  describe('requireRole', () => {
    it('should call next if role is allowed', () => {
      const req = { user: { role: 'admin' } };
      const res = {};
      const next = vi.fn();
      
      const middleware = requireRole('admin', 'superadmin');
      middleware(req, res, next);
      
      expect(next).toHaveBeenCalledOnce();
    });

    it('should return 403 if role is forbidden', () => {
      const req = { user: { role: 'staff' } };
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn()
      };
      const next = vi.fn();
      
      const middleware = requireRole('admin', 'superadmin');
      middleware(req, res, next);
      
      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    });
  });
});
