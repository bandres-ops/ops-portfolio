import { describe, it, expect, vi } from 'vitest';
import bcrypt from 'bcryptjs';
const { BCRYPT_ROUNDS, hashPassword, verifyPassword } = require('../../src/controllers/authController');
const { revokeAllSessionsForUser } = require('../../src/services/refreshSessionStore');

describe('verifyPassword (Internal Users Auth)', () => {
  it('should return valid=true for a correct bcrypt password', async () => {
    const password = 'mySecretPassword123';
    const hash = await bcrypt.hash(password, 4); // fast hash for testing
    
    const result = await verifyPassword(password, hash);
    expect(result.valid).toBe(true);
    expect(result.needsRehash).toBe(false);
    expect(result.needsPasswordReset).toBe(false);
    expect(result.hashType).toBe('bcrypt');
  });

  it('should return valid=false for an incorrect bcrypt password', async () => {
    const password = 'mySecretPassword123';
    const hash = await bcrypt.hash(password, 4);
    
    const result = await verifyPassword('wrongpassword', hash);
    expect(result.valid).toBe(false);
    expect(result.needsRehash).toBe(false);
    expect(result.needsPasswordReset).toBe(false);
  });

  it('should return valid=false for invalid/empty hashes', async () => {
    expect((await verifyPassword('password', null)).valid).toBe(false);
    expect((await verifyPassword('password', '')).valid).toBe(false);
    expect((await verifyPassword('password', undefined)).valid).toBe(false);
  });

  it('should REJECT plaintext password fallbacks', async () => {
    const password = 'mySecretPassword123';
    const stored = 'mySecretPassword123'; // stored in plaintext
    
    const result = await verifyPassword(password, stored);
    expect(result.valid).toBe(false); // MUST be false now
    expect(result.needsPasswordReset).toBe(true);
    expect(result.hashType).toBe('plaintext-or-unknown');
  });

  it('should REJECT legacy md5 fallbacks', async () => {
    const crypto = require('crypto');
    const password = 'mySecretPassword123';
    const stored = crypto.createHash('md5').update(password).digest('hex');
    
    const result = await verifyPassword(password, stored);
    expect(result.valid).toBe(false);
    expect(result.needsPasswordReset).toBe(true);
    expect(result.hashType).toBe('md5');
  });

  it('should REJECT legacy sha256 fallbacks', async () => {
    const crypto = require('crypto');
    const password = 'mySecretPassword123';
    const stored = crypto.createHash('sha256').update(password).digest('hex');
    
    const result = await verifyPassword(password, stored);
    expect(result.valid).toBe(false);
    expect(result.needsPasswordReset).toBe(true);
    expect(result.hashType).toBe('sha256');
  });

  it('should REJECT legacy hmac-sha256 fallbacks', async () => {
    const crypto = require('crypto');
    const password = 'mySecretPassword123';
    const salt = 'randomSalt';
    const hash = crypto.createHmac('sha256', salt).update(password).digest('hex');
    const stored = `${salt}:${hash}`;
    
    const result = await verifyPassword(password, stored);
    expect(result.valid).toBe(false);
    expect(result.needsPasswordReset).toBe(true);
    expect(result.hashType).toBe('hmac-sha256');
  });

  it('should store a password reset result as bcrypt with IdentifiKTe cost factor', async () => {
    const hash = await hashPassword('resetPassword123!');

    expect(hash).toMatch(new RegExp(`^\\$2[aby]\\$${String(BCRYPT_ROUNDS).padStart(2, '0')}\\$`));
    expect(await bcrypt.compare('resetPassword123!', hash)).toBe(true);
  });

  it('should preserve MFA compatibility with bcrypt credentials', async () => {
    const hash = await hashPassword('mfaPassword123!');
    const result = await verifyPassword('mfaPassword123!', hash);

    expect(result.valid).toBe(true);
    expect(result.hashType).toBe('bcrypt');
    expect(result.needsPasswordReset).toBe(false);
  });

  it('revokes all active refresh sessions for a password reset', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rowCount: 2, rows: [] }) };

    await revokeAllSessionsForUser(client, 'user-1', 'password_reset');

    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE auth_refresh_sessions'),
      ['user-1', 'password_reset']
    );
  });
});
