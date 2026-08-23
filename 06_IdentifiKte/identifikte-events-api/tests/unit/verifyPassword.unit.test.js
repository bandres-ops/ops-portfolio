import { describe, it, expect } from 'vitest';
import bcrypt from 'bcryptjs';
const { verifyPassword } = require('../../src/controllers/authController');

describe('verifyPassword (Internal Users Auth)', () => {
  it('should return valid=true for a correct bcrypt password', async () => {
    const password = 'mySecretPassword123';
    const hash = await bcrypt.hash(password, 4); // fast hash for testing
    
    const result = await verifyPassword(password, hash);
    expect(result.valid).toBe(true);
    expect(result.needsRehash).toBe(false);
  });

  it('should return valid=false for an incorrect bcrypt password', async () => {
    const password = 'mySecretPassword123';
    const hash = await bcrypt.hash(password, 4);
    
    const result = await verifyPassword('wrongpassword', hash);
    expect(result.valid).toBe(false);
    expect(result.needsRehash).toBe(false);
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
  });

  it('should REJECT legacy md5 fallbacks', async () => {
    const crypto = require('crypto');
    const password = 'mySecretPassword123';
    const stored = crypto.createHash('md5').update(password).digest('hex');
    
    const result = await verifyPassword(password, stored);
    expect(result.valid).toBe(false);
  });

  it('should REJECT legacy sha256 fallbacks', async () => {
    const crypto = require('crypto');
    const password = 'mySecretPassword123';
    const stored = crypto.createHash('sha256').update(password).digest('hex');
    
    const result = await verifyPassword(password, stored);
    expect(result.valid).toBe(false);
  });

  it('should REJECT legacy hmac-sha256 fallbacks', async () => {
    const crypto = require('crypto');
    const password = 'mySecretPassword123';
    const salt = 'randomSalt';
    const hash = crypto.createHmac('sha256', salt).update(password).digest('hex');
    const stored = `${salt}:${hash}`;
    
    const result = await verifyPassword(password, stored);
    expect(result.valid).toBe(false);
  });
});
