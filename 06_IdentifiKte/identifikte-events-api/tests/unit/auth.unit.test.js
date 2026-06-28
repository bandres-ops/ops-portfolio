import { describe, it, expect, vi } from 'vitest';
import { 
  hasPermission, 
  mergePermissions, 
  requireRole, 
  PERMISSIONS 
} from '../../src/middleware/auth';

describe('Auth Middleware', () => {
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
