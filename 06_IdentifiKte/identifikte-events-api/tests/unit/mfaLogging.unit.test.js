import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';

describe('MFA log redaction', () => {
  it('omits factors and setup/recovery secrets while retaining the diagnostic error code', () => {
    const values = {
      setupToken: 'synthetic-setup-never-log', challengeToken: 'synthetic-challenge-never-log',
      recoveryCode: 'synthetic-recovery-never-log', recoveryCodes: ['synthetic-recovery-set-never-log'],
      secret: 'synthetic-totp-secret-never-log', otpauthUrl: 'synthetic-otp-url-never-log',
    };
    const source = `const {logger}=require('./src/config/logger'); logger.info({ ...${JSON.stringify(values)}, mfa_secret: 'synthetic-encrypted-never-log', req: { body: { ...${JSON.stringify(values)}, code: '654321' } }, code: 'INVALID_MFA_CODE' }, 'MFA diagnostic'); logger.flush();`;
    const result = spawnSync(process.execPath, ['-e', source], { cwd: process.cwd(), env: { ...process.env, LOG_LEVEL: 'info' }, encoding: 'utf8' });
    expect(result.status).toBe(0);
    for (const value of Object.values(values).flat().concat('synthetic-encrypted-never-log', '654321')) expect(result.stdout).not.toContain(value);
    expect(result.stdout).toContain('INVALID_MFA_CODE');
  });
});
