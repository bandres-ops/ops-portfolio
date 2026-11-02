import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import './setup.js';
import app from '../../src/app.js';
import database from './testDatabase.js';
import helpers from './helpers.js';

const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const { generateSync, verifySync } = require('otplib');
const { JWT_SECRET } = require('../../src/config/env');
const { decryptData } = require('../../src/utils/crypto');
let fixtures;

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const headers = (user = fixtures.admin) => ({ Authorization: `Bearer ${jwt.sign({
  id: user.id, role: user.role, email: user.email, organizationId: user.organization_id, tokenVersion: 0,
}, JWT_SECRET, { expiresIn: '1h', issuer: 'identifikte-api', audience: 'identifikte-admin' })}` });
const post = (url, body, user = fixtures.admin) => request(app).post(`/api/auth/mfa/${url}`).set(headers(user)).send(body);
const otp = (secret) => generateSync({ secret });
const badOtp = (secret) => {
  let code = '000000';
  while (verifySync({ token: code, secret, epochTolerance: 1 }).valid) code = String(Number(code) + 1).padStart(6, '0');
  return code;
};
const setup = async (user = fixtures.admin) => {
  const response = await post('setup', {}, user);
  expect(response.status).toBe(200);
  return response.body.data;
};
const activate = async (user = fixtures.admin) => {
  const draft = await setup(user);
  const response = await post('enable', { setupToken: draft.setupToken, code: otp(draft.secret) }, user);
  expect(response.status).toBe(200);
  return { ...draft, recoveryCodes: response.body.data.recoveryCodes };
};
const challenge = (user = fixtures.admin, options = {}) => jwt.sign({ userId: user.id, mfaChallenge: true }, JWT_SECRET, {
  expiresIn: '5m', issuer: 'identifikte-api', audience: 'identifikte-admin', ...options,
});
const state = async (user = fixtures.admin) => {
  const current = await database.query('SELECT mfa_enabled, mfa_secret, last_login FROM users WHERE id = $1', [user.id]);
  const codes = await database.query('SELECT id, code_hash, used FROM user_mfa_recovery_codes WHERE user_id = $1 ORDER BY id', [user.id]);
  const sessions = await database.query('SELECT jti, token_hash, revoked_at FROM auth_refresh_sessions WHERE user_id = $1 ORDER BY jti', [user.id]);
  return { user: current.rows[0], codes: codes.rows, sessions: sessions.rows };
};

// Faults are raised by PostgreSQL itself, inside the real application transaction.
const clearFaults = async () => {
  for (const [table, name] of [
    ['user_mfa_recovery_codes', 'f03_insert'], ['user_mfa_recovery_codes', 'f03_delete'],
    ['users', 'f03_login'], ['auth_refresh_sessions', 'f03_session'],
    ['user_mfa_recovery_codes', 'f03_codes_commit'], ['auth_refresh_sessions', 'f03_session_commit'],
  ]) {
    await database.query(`DROP TRIGGER IF EXISTS ${name} ON ${table}`);
    await database.query(`DROP FUNCTION IF EXISTS ${name}()`);
  }
};
const failThirdCodeInsert = async () => {
  await database.query(`CREATE FUNCTION f03_insert() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF (SELECT COUNT(*) FROM user_mfa_recovery_codes WHERE user_id = NEW.user_id) >= 2 THEN
        RAISE EXCEPTION 'Synthetic MFA insert failure';
      END IF;
      RETURN NEW;
    END $$`);
  await database.query('CREATE TRIGGER f03_insert BEFORE INSERT ON user_mfa_recovery_codes FOR EACH ROW EXECUTE FUNCTION f03_insert()');
};
const failWrite = async (table, name, operation, deferred = false) => {
  await database.query(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'Synthetic MFA write failure'; END $$`);
  const timing = deferred ? 'CONSTRAINT TRIGGER' : 'TRIGGER';
  const phase = deferred ? 'AFTER' : 'BEFORE';
  const deferral = deferred ? 'DEFERRABLE INITIALLY DEFERRED' : '';
  await database.query(`CREATE ${timing} ${name} ${phase} ${operation} ON ${table} ${deferral} FOR EACH ROW EXECUTE FUNCTION ${name}()`);
};

beforeAll(() => { helpers.assertTestDatabaseTarget(); helpers.prepareDatabase(); });
beforeEach(async () => { await clearFaults(); await helpers.resetDatabase(); fixtures = await helpers.seedBaseFixtures(); });
afterEach(clearFaults);
afterAll(async () => { await clearFaults(); await helpers.resetDatabase(); await database.pool.end(); });

describe('MFA confirmation and disable atomicity', () => {
  it('setup does not persist a secret or recovery codes before confirmation', async () => {
    const before = await state();
    await setup();
    expect(await state()).toEqual(before);
  });

  it('commits the encrypted secret and exactly ten hashed recovery codes together', async () => {
    const configured = await activate();
    const stored = await state();
    expect(stored.user.mfa_enabled).toBe(true);
    expect(decryptData(stored.user.mfa_secret)).toBe(configured.secret);
    expect(stored.user.mfa_secret).not.toBe(configured.secret);
    expect(stored.codes).toHaveLength(10);
    expect(configured.recoveryCodes.every((code) => /^[A-Za-z0-9_-]{22}$/.test(code))).toBe(true);
    expect(new Set(configured.recoveryCodes).size).toBe(10);
    expect(stored.codes.map((code) => code.code_hash).sort()).toEqual(configured.recoveryCodes.map(sha256).sort());
    expect(stored.codes.every((code) => !code.used)).toBe(true);
  });

  it('rolls back activation and restores stale codes when the third insert fails', async () => {
    await database.query('INSERT INTO user_mfa_recovery_codes(user_id,code_hash,used) VALUES ($1,$2,TRUE)', [fixtures.admin.id, sha256('synthetic-stale-code')]);
    const draft = await setup();
    const before = await state();
    await failThirdCodeInsert();
    const response = await post('enable', { setupToken: draft.setupToken, code: otp(draft.secret) });
    expect(response.status).toBe(500);
    expect(response.body.data).toBeUndefined();
    expect(await state()).toEqual(before);
  });

  it('rolls back the enabled flag if removal of an old recovery set fails', async () => {
    await database.query('INSERT INTO user_mfa_recovery_codes(user_id,code_hash) VALUES ($1,$2)', [fixtures.admin.id, sha256('synthetic-old-code')]);
    const draft = await setup();
    const before = await state();
    await failWrite('user_mfa_recovery_codes', 'f03_delete', 'DELETE');
    expect((await post('enable', { setupToken: draft.setupToken, code: otp(draft.secret) })).status).toBe(500);
    expect(await state()).toEqual(before);
  });

  it('does not publish recovery codes when activation fails at COMMIT', async () => {
    const draft = await setup();
    const before = await state();
    await failWrite('user_mfa_recovery_codes', 'f03_codes_commit', 'INSERT', true);
    const response = await post('enable', { setupToken: draft.setupToken, code: otp(draft.secret) });
    expect(response.status).toBe(500);
    expect(response.body.data).toBeUndefined();
    expect(await state()).toEqual(before);
  });

  it('serializes two setup confirmations so only one recovery set is committed', async () => {
    const first = await setup();
    const second = await setup();
    const responses = await Promise.all([first, second].map((draft) => post('enable', { setupToken: draft.setupToken, code: otp(draft.secret) })));
    expect(responses.map((response) => response.status).sort()).toEqual([200, 400]);
    const winner = responses.findIndex((response) => response.status === 200);
    const stored = await state();
    expect(decryptData(stored.user.mfa_secret)).toBe([first, second][winner].secret);
    expect(stored.codes).toHaveLength(10);
    expect(stored.codes.map((code) => code.code_hash).sort()).toEqual(responses[winner].body.data.recoveryCodes.map(sha256).sort());
  });

  it.each(['expired', 'other-user', 'bad-factor'])('rejects %s confirmation without mutations', async (kind) => {
    const draft = await setup();
    let setupToken = draft.setupToken;
    if (kind !== 'bad-factor') setupToken = jwt.sign({ tempSecret: draft.secret, userId: kind === 'other-user' ? fixtures.staffUser.id : fixtures.admin.id }, JWT_SECRET, { expiresIn: kind === 'expired' ? -1 : '15m' });
    const before = await state();
    expect((await post('enable', { setupToken, code: kind === 'bad-factor' ? badOtp(draft.secret) : otp(draft.secret) })).status).toBe(400);
    expect(await state()).toEqual(before);
  });

  it('rolls back disable if deleting recovery codes fails', async () => {
    const configured = await activate();
    const before = await state();
    await failWrite('user_mfa_recovery_codes', 'f03_delete', 'DELETE');
    const response = await post('disable', { password: fixtures.password, code: otp(configured.secret) });
    expect(response.status).toBe(500);
    expect(await state()).toEqual(before);
  });

  it('disables the factor and removes the complete recovery set', async () => {
    const configured = await activate();
    expect((await post('disable', { password: fixtures.password, code: otp(configured.secret) })).status).toBe(200);
    const stored = await state();
    expect(stored.user.mfa_enabled).toBe(false);
    expect(stored.user.mfa_secret).toBeNull();
    expect(stored.codes).toHaveLength(0);
  });

  it.each(['password', 'totp'])('rejects an invalid %s during disable without mutations', async (factor) => {
    const configured = await activate();
    const before = await state();
    const response = await post('disable', { password: factor === 'password' ? 'incorrect-synthetic-password' : fixtures.password, code: factor === 'totp' ? badOtp(configured.secret) : otp(configured.secret) });
    expect(response.status).toBe(401);
    expect(await state()).toEqual(before);
  });
});

describe('MFA session and recovery atomicity', () => {
  it.each(['last-login', 'session-insert'])('restores a recovery code after a %s failure, then accepts a retry', async (step) => {
    const configured = await activate();
    const before = await state();
    if (step === 'last-login') await failWrite('users', 'f03_login', 'UPDATE OF last_login');
    else await failWrite('auth_refresh_sessions', 'f03_session', 'INSERT');
    const body = { challengeToken: challenge(), recoveryCode: configured.recoveryCodes[0] };
    const response = await request(app).post('/api/auth/mfa/verify-recovery').send(body);
    expect(response.status).toBe(500);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.body.data).toBeUndefined();
    expect(await state()).toEqual(before);
    await clearFaults();
    expect((await request(app).post('/api/auth/mfa/verify-recovery').send(body)).status).toBe(200);
  });

  it('restores recovery and session state when COMMIT fails after all statements succeed', async () => {
    const configured = await activate();
    const before = await state();
    await failWrite('auth_refresh_sessions', 'f03_session_commit', 'INSERT', true);
    const response = await request(app).post('/api/auth/mfa/verify-recovery').send({ challengeToken: challenge(), recoveryCode: configured.recoveryCodes[0] });
    expect(response.status).toBe(500);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.body.data).toBeUndefined();
    expect(await state()).toEqual(before);
  });

  it('does not update last_login or issue cookies when TOTP session creation fails', async () => {
    const configured = await activate();
    const before = await state();
    await failWrite('auth_refresh_sessions', 'f03_session', 'INSERT');
    const response = await request(app).post('/api/auth/mfa/verify-login').send({ challengeToken: challenge(), code: otp(configured.secret) });
    expect(response.status).toBe(500);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(await state()).toEqual(before);
  });

  it('consumes one recovery code and creates exactly one session under concurrent requests', async () => {
    const configured = await activate();
    const body = { challengeToken: challenge(), recoveryCode: configured.recoveryCodes[0] };
    const responses = await Promise.all([1, 2].map(() => request(app).post('/api/auth/mfa/verify-recovery').send(body)));
    expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
    const stored = await state();
    expect(stored.codes.filter((code) => code.used)).toHaveLength(1);
    expect(stored.sessions).toHaveLength(1);
    expect(stored.user.last_login).not.toBeNull();
    const success = responses.find((response) => response.status === 200);
    expect(success.headers['set-cookie']).toBeTruthy();
    expect(jwt.verify(success.body.data.accessToken, JWT_SECRET).sid).toBe(stored.sessions[0].jti);
  });

  it('creates a TOTP session for staff with event permissions resolved on the transaction client', async () => {
    const user = fixtures.staffUser;
    const configured = await activate(user);
    const response = await request(app).post('/api/auth/mfa/verify-login').send({ challengeToken: challenge(user), code: otp(configured.secret) });
    expect(response.status).toBe(200);
    expect(response.body.data.user.staffId).toBeTruthy();
    expect(response.body.data.user.eventId).toBe(fixtures.paidEvent.id);
    expect((await state(user)).sessions).toHaveLength(1);
  });

  it('rejects an inactive user despite a valid recovery factor and challenge', async () => {
    const configured = await activate();
    const challengeToken = challenge();
    await database.query("UPDATE users SET status = 'inactive' WHERE id = $1", [fixtures.admin.id]);
    const before = await state();
    const response = await request(app).post('/api/auth/mfa/verify-recovery').send({ challengeToken, recoveryCode: configured.recoveryCodes[0] });
    expect(response.status).toBe(400);
    expect(await state()).toEqual(before);
  });

  it.each(['totp', 'recovery', 'expired-challenge', 'disabled'])('rejects %s without consuming codes or creating a session', async (kind) => {
    const configured = await activate();
    if (kind === 'disabled') await post('disable', { password: fixtures.password, code: otp(configured.secret) });
    const before = await state();
    const isRecovery = kind !== 'totp';
    const response = await request(app).post(`/api/auth/mfa/${isRecovery ? 'verify-recovery' : 'verify-login'}`).send({
      challengeToken: challenge(fixtures.admin, kind === 'expired-challenge' ? { expiresIn: -1 } : {}),
      code: badOtp(configured.secret), recoveryCode: kind === 'recovery' ? 'invalid-synthetic-recovery' : configured.recoveryCodes[0],
    });
    expect([400, 401]).toContain(response.status);
    expect(await state()).toEqual(before);
  });
});
