import fs from 'node:fs/promises';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import './setup.js';
import { createRequire } from 'node:module';
import app from '../../src/app.js';
import db from './testDatabase.js';
import helpers from './helpers.js';

const require = createRequire(import.meta.url);
const mercadoPagoService = require('../../src/services/mercadoPagoService.js');
const billingService = require('../../src/services/billing/billingService.js');
const appDb = require('../../src/config/database.js');
const { logger } = require('../../src/config/logger.js');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const { containsCanary, findSecretPropertyPaths } = require('../helpers/secretResponseAssertions');
const registrationDetails = {
  document_number: '12345678',
  emergency_contact_name: 'Test Contact',
  emergency_contact_phone: '+54 11 5555 0000',
  medical_allergies: 'Ninguna',
  medical_medication: 'Ninguna',
  medical_condition: 'Ninguna',
  password: 'TestPassword123!',
};

const {
  prepareDatabase,
  resetDatabase,
  seedBaseFixtures,
  createUser,
  createEvent,
  createRegistration,
  authHeaders,
  getQrImagePath,
} = helpers;

let fixtures;
let databaseReady = false;

beforeAll(() => {
  // SAFETY CHECK: Prevent running tests against the production database!
  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.includes('test')) {
    console.error("FATAL: Cannot run integration tests against a non-test database to prevent data loss!");
    process.exit(1);
  }

  try {
    prepareDatabase();
    databaseReady = true;
  } catch (error) {
    throw new Error(
      `No se pudo preparar la base de datos de tests. Verifica DATABASE_URL y que Postgres este disponible. ${error.message}`,
      { cause: error }
    );
  }
});

beforeEach(async () => {
  if (!databaseReady) {
    return;
  }

  await resetDatabase();
  fixtures = await seedBaseFixtures();
  vi.clearAllMocks();
});

afterAll(async () => {
  if (!databaseReady) {
    return;
  }

  await resetDatabase();
  await db.pool.end();
});

describe('Auth flow', () => {
  const synchronizeRefreshLocks = (scope, { pauseJti, pauseLockKey, watchLockKey, watchAfter = 1, synchronize = false } = {}) => {
    const originalConnect = appDb.pool.connect.bind(appDb.pool);
    let arrivals = 0;
    let callsIntoPostgres = 0;
    let releaseStart;
    const startBarrier = new Promise((resolve) => { releaseStart = resolve; });
    let signalLockHeld;
    const lockHeld = new Promise((resolve) => { signalLockHeld = resolve; });
    let releaseHeldLock;
    const heldLockBarrier = new Promise((resolve) => { releaseHeldLock = resolve; });
    let signalWatchedLock;
    const watchedLock = new Promise((resolve) => { signalWatchedLock = resolve; });
    let watchedLockArrivals = 0;
    let paused = false;
    const connectSpy = vi.spyOn(appDb.pool, 'connect').mockImplementation(async () => {
      const client = await originalConnect();
      const query = client.query.bind(client);
      client.query = async (...args) => {
        const sql = typeof args[0] === 'string' ? args[0] : args[0]?.text || '';
        const params = Array.isArray(args[1]) ? args[1] : [];
        if (/pg_advisory_xact_lock/i.test(sql) && String(params[0] || '').includes(`identifikte:refresh:${scope}:`)) {
          if (watchLockKey && String(params[0] || '').includes(watchLockKey)) {
            watchedLockArrivals += 1;
            if (watchedLockArrivals === watchAfter) signalWatchedLock?.();
          }
          if (synchronize) {
            arrivals += 1;
            if (arrivals === 2) releaseStart();
            await startBarrier;
            callsIntoPostgres += 1;
            if (callsIntoPostgres === 2) signalWatchedLock?.();
          }
        }

        const result = await query(...args);
        if (pauseLockKey && !paused
          && /pg_advisory_xact_lock/i.test(sql)
          && String(params[0] || '').includes(pauseLockKey)) {
          paused = true;
          signalLockHeld();
          await heldLockBarrier;
        }
        if (pauseJti && !paused
          && new RegExp(`SELECT \\* FROM ${scope === 'admin' ? 'auth_refresh_sessions' : 'attendee_refresh_sessions'} WHERE jti`, 'i').test(sql)
          && /FOR UPDATE/i.test(sql)
          && params[0] === pauseJti) {
          paused = true;
          signalLockHeld();
          await heldLockBarrier;
        }
        return result;
      };
      return client;
    });
    return {
      connectSpy,
      getArrivals: () => arrivals,
      waitForLockHeld: () => lockHeld,
      releaseHeldLock,
      waitForWatchedLock: () => watchedLock,
    };
  };

  const expectFamilyFullyRevoked = async (tableName, familyId, initialJti, expectedCount) => {
    const result = await db.query(
      `SELECT id, jti, family_id, revoked_at, replaced_by_jti
       FROM ${tableName} WHERE family_id = $1`,
      [familyId]
    );
    expect(result.rows).toHaveLength(expectedCount);
    const sessions = new Map(result.rows.map((session) => [session.jti, session]));
    let current = sessions.get(initialJti);
    expect(current).toBeTruthy();
    const traversed = [current];
    while (current.replaced_by_jti) {
      current = sessions.get(current.replaced_by_jti);
      expect(current).toBeTruthy();
      expect(current.family_id).toBe(familyId);
      traversed.push(current);
    }
    expect(traversed).toHaveLength(expectedCount);
    expect(traversed.at(-1).replaced_by_jti).toBeNull();
    expect(traversed.every((session) => session.revoked_at)).toBe(true);
    expect(traversed.filter((session) => session.replaced_by_jti)).toHaveLength(expectedCount - 1);
    const active = await db.query(
      `SELECT count(*)::int AS count FROM ${tableName} WHERE family_id = $1 AND revoked_at IS NULL AND expires_at > NOW()`,
      [familyId]
    );
    expect(active.rows[0].count).toBe(0);
    return traversed;
  };

  const reportRefreshRaceState = async ({ scenario, tableName, familyId, originalJti, statuses }) => {
    if (process.env.SEC003_REPORT_STATE !== '1') return;
    const sessions = await db.query(
      `SELECT id, jti, family_id, revoked_at, replaced_by_jti
       FROM ${tableName} WHERE family_id = $1 ORDER BY created_at, id`,
      [familyId]
    );
    const active = await db.query(
      `SELECT count(*)::int AS count FROM ${tableName}
       WHERE family_id = $1 AND revoked_at IS NULL AND expires_at > NOW()`,
      [familyId]
    );
    console.info('SEC003_POSTGRES_STATE', JSON.stringify({
      scenario,
      statuses,
      family_id: familyId,
      original_jti: originalJti,
      rows: sessions.rows,
      successors_created: sessions.rows.filter((row) => row.jti !== originalJti).length,
      active_sessions: active.rows[0].count,
    }));
  };

  const refreshCookie = (response) => response.headers['set-cookie'][0].split(';')[0];
  const rawCookieValue = (cookie) => cookie.slice(cookie.indexOf('=') + 1);

  it('logs in and sets a refresh cookie', async () => {
    const response = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.accessToken).toBeTruthy();
    expect(response.headers['set-cookie'][0]).toContain('identifikte_refresh_token=');
  });

  it('rotates the refresh token on refresh', async () => {
    const agent = request.agent(app);

    const login = await agent.post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });

    const refresh = await agent.post('/api/auth/refresh').set('Origin', 'http://localhost:5173').send({});

    expect(refresh.status).toBe(200);
    expect(refresh.body.success).toBe(true);
    expect(refresh.body.data.accessToken).toBeTruthy();
    expect(refresh.body.data.accessToken).not.toBe(login.body.data.accessToken);
    expect(refresh.headers['set-cookie'][0]).toContain('identifikte_refresh_token=');
    expect(refresh.headers['set-cookie'][0]).not.toBe(login.headers['set-cookie'][0]);
  });

  it('allows at most one simultaneous admin refresh and preserves replay revocation', async () => {
    const login = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const barrier = synchronizeRefreshLocks('admin', { synchronize: true });
    try {
      const responses = await Promise.all([
        request(app).post('/api/auth/refresh').set('Origin', 'http://localhost:5173').set('Cookie', cookie).send({}),
        request(app).post('/api/auth/refresh').set('Origin', 'http://localhost:5173').set('Cookie', cookie).send({}),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
      const replay = responses.find((response) => response.status === 401);
      expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');
      const parentJti = jwt.decode(rawCookieValue(cookie)).jti;
      const parent = await db.query('SELECT family_id, replaced_by_jti FROM auth_refresh_sessions WHERE jti = $1', [parentJti]);
      expect(parent.rows[0].replaced_by_jti).toBeTruthy();
      await expectFamilyFullyRevoked('auth_refresh_sessions', parent.rows[0].family_id, parentJti, 2);
      await reportRefreshRaceState({ scenario: 'A admin modern same-token', tableName: 'auth_refresh_sessions', familyId: parent.rows[0].family_id, originalJti: parentJti, statuses: responses.map((response) => response.status) });
    } finally {
      barrier.connectSpy.mockRestore();
    }
  });

  it('allows at most one simultaneous attendee refresh and preserves replay revocation', async () => {
    const password = 'AttendeePassword123!';
    const passwordHash = await bcrypt.hash(password, 4);
    const inserted = await db.query(
      `INSERT INTO attendees (email, full_name, password_hash)
       VALUES ($1, $2, $3) RETURNING id, email`,
      ['refresh-race@example.test', 'Refresh Race', passwordHash]
    );
    const login = await request(app).post('/api/attendee/auth/login').send({
      email: inserted.rows[0].email,
      password,
    });
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const barrier = synchronizeRefreshLocks('attendee', { synchronize: true });
    try {
      const responses = await Promise.all([
        request(app).post('/api/attendee/auth/refresh').set('Origin', 'http://localhost:5173').set('Cookie', cookie).send({}),
        request(app).post('/api/attendee/auth/refresh').set('Origin', 'http://localhost:5173').set('Cookie', cookie).send({}),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
      const replay = responses.find((response) => response.status === 401);
      expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');
      const parentJti = jwt.decode(rawCookieValue(cookie)).jti;
      const parent = await db.query('SELECT family_id, replaced_by_jti FROM attendee_refresh_sessions WHERE jti = $1', [parentJti]);
      expect(parent.rows[0].replaced_by_jti).toBeTruthy();
      await expectFamilyFullyRevoked('attendee_refresh_sessions', parent.rows[0].family_id, parentJti, 2);
      await reportRefreshRaceState({ scenario: 'B attendee modern same-token', tableName: 'attendee_refresh_sessions', familyId: parent.rows[0].family_id, originalJti: parentJti, statuses: responses.map((response) => response.status) });
    } finally {
      barrier.connectSpy.mockRestore();
    }
  });

  it('serializes simultaneous admin legacy refreshes without leaking a database error', async () => {
    const token = jwt.sign({ id: fixtures.admin.id }, process.env.JWT_REFRESH_SECRET, {
      expiresIn: '1h', algorithm: 'HS256', issuer: 'identifikte-api', audience: 'identifikte-admin',
    });
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const cookie = `identifikte_refresh_token=${token}`;
    const barrier = synchronizeRefreshLocks('admin', { synchronize: true });
    try {
      const responses = await Promise.all([
        request(app).post('/api/auth/refresh').set('Origin', 'http://localhost:5173').set('Cookie', cookie).send({}),
        request(app).post('/api/auth/refresh').set('Origin', 'http://localhost:5173').set('Cookie', cookie).send({}),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
      expect(responses.find((response) => response.status === 401).body.error.code).toBe('REFRESH_TOKEN_REUSED');
      const parent = await db.query('SELECT jti, family_id, replaced_by_jti FROM auth_refresh_sessions WHERE token_hash = $1', [tokenHash]);
      expect(parent.rows).toHaveLength(1);
      expect(parent.rows[0].replaced_by_jti).toBeTruthy();
      await expectFamilyFullyRevoked('auth_refresh_sessions', parent.rows[0].family_id, parent.rows[0].jti, 2);
      await reportRefreshRaceState({ scenario: 'C admin legacy without jti', tableName: 'auth_refresh_sessions', familyId: parent.rows[0].family_id, originalJti: parent.rows[0].jti, statuses: responses.map((response) => response.status) });
    } finally {
      barrier.connectSpy.mockRestore();
    }
  });

  it('revokes a concurrently refreshed descendant when its ancestor is replayed', async () => {
    const login = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email, password: fixtures.password,
    });
    const ancestorCookie = refreshCookie(login);
    const ancestorJti = jwt.decode(rawCookieValue(ancestorCookie)).jti;
    const firstRotation = await request(app).post('/api/auth/refresh').set('Origin', 'http://localhost:5173').set('Cookie', ancestorCookie).send({});
    expect(firstRotation.status).toBe(200);
    const descendantCookie = refreshCookie(firstRotation);
    const descendantJti = jwt.decode(rawCookieValue(descendantCookie)).jti;
    const parent = await db.query('SELECT family_id, replaced_by_jti FROM auth_refresh_sessions WHERE jti = $1', [ancestorJti]);
    expect(parent.rows[0].replaced_by_jti).toBe(descendantJti);

    const barrier = synchronizeRefreshLocks('admin', {
      pauseLockKey: parent.rows[0].family_id,
      watchLockKey: parent.rows[0].family_id,
      watchAfter: 2,
    });
    try {
      const descendantRefresh = request(app)
        .post('/api/auth/refresh')
        .set('Origin', 'http://localhost:5173')
        .set('Cookie', descendantCookie)
        .send({})
        .then((response) => response);
      await barrier.waitForLockHeld();
      const ancestorReplay = request(app)
        .post('/api/auth/refresh')
        .set('Origin', 'http://localhost:5173')
        .set('Cookie', ancestorCookie)
        .send({})
        .then((response) => response);
      await barrier.waitForWatchedLock();
      barrier.releaseHeldLock();
      const [successor, replay] = await Promise.all([descendantRefresh, ancestorReplay]);
      expect(successor.status).toBe(200);
      expect(replay.status).toBe(401);
      expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');
      await expectFamilyFullyRevoked('auth_refresh_sessions', parent.rows[0].family_id, ancestorJti, 3);
      await reportRefreshRaceState({ scenario: 'D ancestor replay vs descendant refresh', tableName: 'auth_refresh_sessions', familyId: parent.rows[0].family_id, originalJti: ancestorJti, statuses: [successor.status, replay.status] });
    } finally {
      barrier.releaseHeldLock();
      barrier.connectSpy.mockRestore();
    }
  });

  it('logs out idempotently, revokes only the current tenant session, and clears the cookie', async () => {
    const login = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });
    const refreshCookie = login.headers['set-cookie'][0].split(';')[0];
    const sessionJti = jwt.decode(rawCookieValue(refreshCookie)).jti;
    const otherOrganization = await db.query(
      `INSERT INTO organizations (name, active_plan_id)
       SELECT 'Logout isolation organization', id FROM plans WHERE plan_code = 'standard'
       RETURNING id`
    );
    const otherUser = await createUser({
      email: 'logout-other-tenant@example.test',
      password: fixtures.password,
      fullName: 'Other Tenant User',
      role: 'admin',
      organizationId: otherOrganization.rows[0].id,
    });
    const otherLogin = await request(app).post('/api/auth/login').send({
      email: otherUser.email,
      password: fixtures.password,
    });
    expect(otherLogin.status).toBe(200);
    const otherCookie = otherLogin.headers['set-cookie'][0].split(';')[0];
    const otherSessionJti = jwt.decode(rawCookieValue(otherCookie)).jti;

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Origin', 'http://localhost:5173')
      .set(authHeaders(login.body.data.accessToken))
      .set('Cookie', refreshCookie)
      .send({});

    expect(logout.status).toBe(200);
    expect(logout.body.success).toBe(true);
    expect(logout.headers['set-cookie'][0]).toContain('identifikte_refresh_token=;');
    const revokedSession = await db.query(
      'SELECT user_id, organization_id, family_id, revoked_at FROM auth_refresh_sessions WHERE jti = $1',
      [sessionJti]
    );
    expect(revokedSession.rows[0]).toMatchObject({
      user_id: fixtures.admin.id,
      organization_id: fixtures.admin.organization_id,
    });
    expect(revokedSession.rows[0].revoked_at).toBeTruthy();
    const otherSession = await db.query(
      'SELECT user_id, organization_id, revoked_at FROM auth_refresh_sessions WHERE jti = $1',
      [otherSessionJti]
    );
    expect(otherSession.rows[0]).toMatchObject({ user_id: otherUser.id, organization_id: otherOrganization.rows[0].id, revoked_at: null });

    const repeatedLogout = await request(app)
      .post('/api/auth/logout')
      .set('Origin', 'http://localhost:5173')
      .set(authHeaders(login.body.data.accessToken))
      .set('Cookie', refreshCookie)
      .send({});
    expect(repeatedLogout.status).toBe(200);
    expect(repeatedLogout.headers['set-cookie'][0]).toContain('identifikte_refresh_token=;');
    const stillRevoked = await db.query('SELECT revoked_at FROM auth_refresh_sessions WHERE jti = $1', [sessionJti]);
    expect(stillRevoked.rows[0].revoked_at).toBeTruthy();
    const stillIsolated = await db.query('SELECT revoked_at FROM auth_refresh_sessions WHERE jti = $1', [otherSessionJti]);
    expect(stillIsolated.rows[0].revoked_at).toBeNull();

    const refreshAfterLogout = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', refreshCookie)
      .send({});

    expect(refreshAfterLogout.status).toBe(401);
    expect(refreshAfterLogout.body.error.code).toBe('REFRESH_TOKEN_REUSED');
  });

  it('clears cookies and leaves all sessions untouched when logout credentials are invalid', async () => {
    const login = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const jti = jwt.decode(rawCookieValue(cookie)).jti;
    const response = await request(app)
      .post('/api/auth/logout')
      .set('Origin', 'http://localhost:5173')
      .set('Authorization', 'Bearer malformed-access-token')
      .set('Cookie', 'identifikte_refresh_token=malformed-refresh-token')
      .send({});
    expect(response.status).toBe(401);
    expect(response.headers['set-cookie'][0]).toContain('identifikte_refresh_token=;');
    const session = await db.query('SELECT revoked_at FROM auth_refresh_sessions WHERE jti = $1', [jti]);
    expect(session.rows[0].revoked_at).toBeNull();
  });

  it('revokes an attendee session and clears its cookie on logout', async () => {
    const password = 'AttendeePassword123!';
    const passwordHash = await bcrypt.hash(password, 4);
    const attendee = await db.query(
      `INSERT INTO attendees (email, full_name, password_hash)
       VALUES ($1, $2, $3) RETURNING id, email`,
      ['attendee-logout@example.test', 'Logout Attendee', passwordHash]
    );
    const login = await request(app).post('/api/attendee/auth/login').send({
      email: attendee.rows[0].email,
      password,
    });
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const jti = jwt.decode(rawCookieValue(cookie)).jti;
    const response = await request(app)
      .post('/api/attendee/auth/logout')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', cookie)
      .send({});
    expect(response.status).toBe(200);
    expect(response.headers['set-cookie'][0]).toContain('identifikte_attendee_refresh_token=;');
    const session = await db.query(
      'SELECT attendee_id, revoked_at FROM attendee_refresh_sessions WHERE jti = $1',
      [jti]
    );
    expect(session.rows[0].attendee_id).toBe(attendee.rows[0].id);
    expect(session.rows[0].revoked_at).toBeTruthy();
  });

  it('queues a password reset email job instead of sending inline', async () => {
    const response = await request(app).post('/api/auth/password-reset/request').send({
      email: fixtures.admin.email,
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    const jobs = await db.query(
      `
        SELECT job_type, recipient_email, status, attempts
        FROM email_jobs
        WHERE job_type = 'password_reset'
          AND recipient_email = $1
        ORDER BY created_at DESC
        LIMIT 1
      `,
      [fixtures.admin.email]
    );

    expect(jobs.rows.length).toBe(1);
    expect(jobs.rows[0].status).toBe('pending');
    expect(Number(jobs.rows[0].attempts)).toBe(0);
  });
});

describe('Observability endpoints', () => {
  it('exposes live and ready health checks', async () => {
    const liveResponse = await request(app).get('/health/live');
    expect(liveResponse.status).toBe(200);
    expect(liveResponse.body.status).toBe('ok');
    expect(liveResponse.body.service).toBe('identifikte-events-api');
    expect(liveResponse.body.runtime.uptimeSeconds).toBeGreaterThanOrEqual(0);

    const readyResponse = await request(app).get('/health/ready');
    expect(readyResponse.status).toBe(200);
    expect(readyResponse.body.status).toBe('ok');
    expect(readyResponse.body.checks.database.status).toBe('up');

    const healthResponse = await request(app).get('/health');
    expect(healthResponse.status).toBe(200);
    expect(healthResponse.body.status).toBe('ok');
    expect(healthResponse.body.checks.ready.status).toBe('up');
  });

  it('exposes Prometheus metrics', async () => {
    await request(app).get('/health');
    await request(app).get('/health/live');

    const metricsResponse = await request(app).get('/metrics');

    expect(metricsResponse.status).toBe(200);
    expect(metricsResponse.text).toContain('# HELP identifikte_http_requests_total');
    expect(metricsResponse.text).toContain('# HELP identifikte_http_request_duration_seconds');
    expect(metricsResponse.text).toContain('# HELP identifikte_http_errors_total');
    expect(metricsResponse.text).toContain('# HELP identifikte_process_resident_memory_bytes');
    expect(metricsResponse.text).toContain('# HELP identifikte_process_cpu_usage_ratio');
  });
});

describe('Boot hardening', () => {
  it('starts with payments disabled and no Mercado Pago config', () => {
    const envPath = fileURLToPath(new URL('../../src/config/env.js', import.meta.url));
    const env = {
      ...process.env,
      NODE_ENV: 'test',
      PAYMENTS_ENABLED: 'false',
      PORT: process.env.PORT || '3000',
      DATABASE_URL: process.env.TEST_DATABASE_URL
        || 'postgresql://unit_tests_disabled:disabled@127.0.0.1:1/unit_tests_disabled',
      JWT_SECRET: process.env.TEST_JWT_SECRET || 'test-jwt-secret',
      JWT_REFRESH_SECRET: process.env.TEST_JWT_REFRESH_SECRET || 'test-refresh-secret',
      FRONTEND_URL: process.env.TEST_FRONTEND_URL || 'http://localhost:5173',
      PUBLIC_API_URL: process.env.TEST_PUBLIC_API_URL || 'http://localhost:3000',
      AUTH_COOKIE_SECURE: process.env.TEST_AUTH_COOKIE_SECURE || 'false',
      AUTH_COOKIE_SAMESITE: process.env.TEST_AUTH_COOKIE_SAMESITE || 'lax',
      MERCADOPAGO_CURRENCY_ID: process.env.TEST_MERCADOPAGO_CURRENCY_ID || 'ARS',
      LOG_LEVEL: 'silent',
      MERCADOPAGO_ACCESS_TOKEN: '',
    };

    delete env.MERCADOPAGO_WEBHOOK_URL;

    const result = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(envPath)}); process.exit(0)`], {
      cwd: os.tmpdir(),
      env,
      encoding: 'utf8',
    });

    expect(result.status).toBe(0);
    expect(result.stderr).not.toContain('Configuracion de Mercado Pago incompleta');
  });

  it('rejects enabled payments when required Mercado Pago configuration is missing', () => {
    const envPath = fileURLToPath(new URL('../../src/config/env.js', import.meta.url));
    const env = {
      ...process.env, NODE_ENV: 'test', APP_ENV: 'test', PAYMENTS_ENABLED: 'true',
      PORT: '3000', DATABASE_URL: 'postgresql://test:secret@127.0.0.1:5432/test',
      JWT_SECRET: 'test-jwt-secret', JWT_REFRESH_SECRET: 'test-refresh-secret',
      FRONTEND_URL: 'http://localhost:5173',
    };
    delete env.MERCADOPAGO_ACCESS_TOKEN;
    delete env.MERCADOPAGO_WEBHOOK_URL;
    const result = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(envPath)})`], { cwd: os.tmpdir(), env, encoding: 'utf8' });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('PAYMENTS_ENABLED=true');
  });
});

describe('RBAC', () => {
  it('allows only a superadmin to assign a historical pending invoice currency exactly once', async () => {
    const superadminLogin = await request(app).post('/api/auth/login').send({ email: fixtures.superadmin.email, password: fixtures.password });
    const adminLogin = await request(app).post('/api/auth/login').send({ email: fixtures.admin.email, password: fixtures.password });
    const organizationId = (await db.query('SELECT organization_id FROM events WHERE id = $1', [fixtures.freeEvent.id])).rows[0].organization_id;
    const invoice = (await db.query(`INSERT INTO invoices (organization_id, amount, currency, status) VALUES ($1, 42.50, NULL, 'pending') RETURNING id, amount`, [organizationId])).rows[0];
    const endpoint = `/api/superadmin/saas/billing/invoices/${invoice.id}/currency`;

    const forbidden = await request(app).patch(endpoint).set(authHeaders(adminLogin.body.data.accessToken)).send({ currency: 'ARS' });
    expect(forbidden.status).toBe(403);
    const checkoutBlocked = await billingService.processPayment({
      organizationId, invoiceId: invoice.id,
      adapter: { createCheckout: vi.fn() },
    }).catch((error) => error);
    expect(checkoutBlocked.code).toBe('INVOICE_CURRENCY_REQUIRED');
    expect((await db.query('SELECT COUNT(*)::int AS count FROM payments WHERE invoice_id = $1', [invoice.id])).rows[0].count).toBe(0);

    const assigned = await request(app).patch(endpoint).set(authHeaders(superadminLogin.body.data.accessToken)).send({ currency: 'ARS' });
    expect(assigned.status).toBe(200);
    const persisted = (await db.query('SELECT currency, amount, status FROM invoices WHERE id = $1', [invoice.id])).rows[0];
    expect(persisted.currency).toBe('ARS');
    expect(persisted.amount).toBe('42.50');
    expect(persisted.status).toBe('pending');
    const audit = await db.query("SELECT action, user_id, organization_id, details FROM audit_logs WHERE entity = 'saas_invoice' AND entity_id = $1 ORDER BY timestamp DESC LIMIT 1", [invoice.id]);
    expect(audit.rows[0]).toMatchObject({ action: 'invoice_currency_assigned', user_id: fixtures.superadmin.id, organization_id: organizationId });
    expect(audit.rows[0].details).toMatchObject({ currency: persisted.currency });

    const changeAttempt = await request(app).patch(endpoint).set(authHeaders(superadminLogin.body.data.accessToken)).send({ currency: 'USD' });
    expect(changeAttempt.status).toBe(409);
    expect((await db.query('SELECT currency FROM invoices WHERE id = $1', [invoice.id])).rows[0].currency).toBe(persisted.currency);

    const adapter = { createCheckout: vi.fn(async () => ({ preferenceId: 'mock-pref', checkoutUrl: 'https://mock.invalid/checkout' })) };
    await billingService.processPayment({ organizationId, invoiceId: invoice.id, adapter });
    expect(adapter.createCheckout).toHaveBeenCalledOnce();
    expect(adapter.createCheckout.mock.calls[0][0]).toMatchObject({ currency: 'ARS', amount: '42.50' });
  });

  it('serializes concurrent historical invoice currency assignments without last-write-wins', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: fixtures.superadmin.email, password: fixtures.password });
    const organizationId = (await db.query('SELECT organization_id FROM events WHERE id = $1', [fixtures.freeEvent.id])).rows[0].organization_id;
    const invoice = (await db.query(`INSERT INTO invoices (organization_id, amount, currency, status) VALUES ($1, 55, NULL, 'pending') RETURNING id`, [organizationId])).rows[0];
    const endpoint = `/api/superadmin/saas/billing/invoices/${invoice.id}/currency`;
    const responses = await Promise.all(['ARS', 'USD'].map((currency) => request(app)
      .patch(endpoint).set(authHeaders(login.body.data.accessToken)).send({ currency })));
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const persisted = (await db.query('SELECT currency FROM invoices WHERE id = $1', [invoice.id])).rows[0].currency;
    expect(['ARS', 'USD']).toContain(persisted);
    const audits = await db.query("SELECT details FROM audit_logs WHERE action = 'invoice_currency_assigned' AND entity_id = $1", [invoice.id]);
    expect(audits.rows).toHaveLength(1);
    expect(audits.rows[0].details).toMatchObject({ currency: persisted });
  });

  it('refuses currency remediation for paid or nonexistent invoices and unsupported currencies', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: fixtures.superadmin.email, password: fixtures.password });
    const organizationId = (await db.query('SELECT organization_id FROM events WHERE id = $1', [fixtures.freeEvent.id])).rows[0].organization_id;
    const paid = (await db.query(`INSERT INTO invoices (organization_id, amount, currency, status, paid_at) VALUES ($1, 10, NULL, 'paid', NOW()) RETURNING id`, [organizationId])).rows[0];
    const overdue = (await db.query(`INSERT INTO invoices (organization_id, amount, currency, status, created_at) VALUES ($1, 27.25, NULL, 'overdue', NOW() - interval '60 days') RETURNING id`, [organizationId])).rows[0];
    const paidResponse = await request(app).patch(`/api/superadmin/saas/billing/invoices/${paid.id}/currency`).set(authHeaders(login.body.data.accessToken)).send({ currency: 'ARS' });
    expect(paidResponse.status).toBe(409);
    const invalidCurrency = await request(app).patch(`/api/superadmin/saas/billing/invoices/${paid.id}/currency`).set(authHeaders(login.body.data.accessToken)).send({ currency: 'ZZZ' });
    expect(invalidCurrency.status).toBe(400);
    const missing = await request(app).patch('/api/superadmin/saas/billing/invoices/00000000-0000-4000-8000-000000000000/currency').set(authHeaders(login.body.data.accessToken)).send({ currency: 'ARS' });
    expect(missing.status).toBe(404);
    expect((await db.query('SELECT currency FROM invoices WHERE id = $1', [paid.id])).rows[0].currency).toBeNull();
    const platform = await request(app).get('/api/superadmin/platform-dashboard').query({ period: '12' }).set(authHeaders(login.body.data.accessToken));
    expect(platform.status).toBe(200);
    expect(platform.body.data.alertDetails.find((item) => item.id === overdue.id)).toMatchObject({ amount: 27.25, currency: 'UNKNOWN', currencyUnavailable: true });
  });

  it('stores the organization currency and exposes it as the public event default', async () => {
    const superadminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.superadmin.email,
      password: fixtures.password,
    });
    const organizationResult = await db.query(
      'SELECT organization_id FROM events WHERE id = $1',
      [fixtures.freeEvent.id]
    );
    const organizationId = organizationResult.rows[0].organization_id;

    const updateResponse = await request(app)
      .patch(`/api/superadmin/organizations/${organizationId}`)
      .set(authHeaders(superadminLogin.body.data.accessToken))
      .send({ currency: 'MXN' });

    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.currency).toBe('MXN');

    const publicEventResponse = await request(app).get(`/api/public/events/${fixtures.freeEvent.slug}`);
    expect(publicEventResponse.status).toBe(200);
    expect(publicEventResponse.body.data.event.organization.currency).toBe('MXN');

    const organization = await db.query('SELECT currency FROM organizations WHERE id = $1', [organizationId]);
    expect(organization.rows[0].currency).toBe('MXN');
  });

  it('allows superadmin and denies admin on superadmin routes', async () => {
    const superadminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.superadmin.email,
      password: fixtures.password,
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });

    const superadminResponse = await request(app)
      .get('/api/superadmin/events')
      .query({ page: 1, limit: 10 })
      .set(authHeaders(superadminLogin.body.data.accessToken));

    expect(superadminResponse.status).toBe(200);
    expect(Array.isArray(superadminResponse.body.data.events)).toBe(true);

    const deniedResponse = await request(app)
      .get('/api/superadmin/admins')
      .query({ page: 1, limit: 10 })
      .set(authHeaders(adminLogin.body.data.accessToken));

    expect(deniedResponse.status).toBe(403);
    expect(deniedResponse.body.error.code).toBe('FORBIDDEN');
  });

  it('lists admins with search and pagination', async () => {
    const superadminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.superadmin.email,
      password: fixtures.password,
    });

    await createUser({
      email: 'another.admin@example.test',
      password: fixtures.password,
      fullName: 'Another Admin',
      role: 'admin',
    });

    const response = await request(app)
      .get('/api/superadmin/admins')
      .query({ page: 1, limit: 1, search: 'admin' })
      .set(authHeaders(superadminLogin.body.data.accessToken));

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.admins.length).toBe(1);
    expect(response.body.data.pagination.total).toBe(2);
    expect(response.body.data.pagination.pages).toBe(2);
    expect(response.body.data.admins[0].email).toContain('admin');
  });

  it('creates the first event after admins are loaded independently of existing events', async () => {
    await db.query('TRUNCATE TABLE events_base CASCADE');

    const superadminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.superadmin.email,
      password: fixtures.password,
    });

    const adminsResponse = await request(app)
      .get('/api/superadmin/admins')
      .query({ page: 1, limit: 20 })
      .set(authHeaders(superadminLogin.body.data.accessToken));

    expect(adminsResponse.status).toBe(200);
    expect(adminsResponse.body.data.admins.length).toBeGreaterThan(0);

    const adminId = adminsResponse.body.data.admins[0].id;
    const createResponse = await request(app)
      .post('/api/superadmin/events')
      .set(authHeaders(superadminLogin.body.data.accessToken))
      .send({
        name: 'First Event',
        description: 'Created after clearing events',
        dates: {
          startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          endDate: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        },
        location: { address: 'Test venue' },
        settings: { capacity: 100, price: 100 },
        adminId,
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.data.event.id).toBeTruthy();
    expect(createResponse.body.data.event.admin_id).toBe(adminId);
  });

  it('keeps FREE_EVENTS denied on Standard and enabled on Pro', async () => {
    const standardSuperadmin = await createUser({
      email: 'standard-free-event@example.test',
      password: fixtures.password,
      fullName: 'Standard Plan Operator',
      role: 'superadmin',
      organizationId: fixtures.admin.organization_id,
    });
    const standardLogin = await request(app).post('/api/auth/login').send({
      email: standardSuperadmin.email,
      password: fixtures.password,
    });
    const freeEventBody = (name) => ({
      name,
      description: 'Explicit free event entitlement fixture',
      dates: {
        startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        endDate: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
      },
      location: { address: 'Test venue' },
      settings: { capacity: 100, price: 0 },
      adminId: fixtures.admin.id,
    });
    const denied = await request(app)
      .post('/api/superadmin/events')
      .set(authHeaders(standardLogin.body.data.accessToken))
      .send(freeEventBody('Standard Free Event Denied'));
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FEATURE_NOT_AVAILABLE');
    expect(denied.body.error.feature).toBe('FREE_EVENTS');

    const proOrganization = await db.query(
      `INSERT INTO organizations (name, active_plan_id)
       SELECT 'Pro free event fixture', id FROM plans WHERE plan_code = 'pro'
       RETURNING id`
    );
    await helpers.grantCurrentSubscription(proOrganization.rows[0].id);
    const proSuperadmin = await createUser({
      email: 'pro-free-event@example.test',
      password: fixtures.password,
      fullName: 'Pro Plan Operator',
      role: 'superadmin',
      organizationId: proOrganization.rows[0].id,
    });
    const proLogin = await request(app).post('/api/auth/login').send({
      email: proSuperadmin.email,
      password: fixtures.password,
    });
    const allowed = await request(app)
      .post('/api/superadmin/events')
      .set(authHeaders(proLogin.body.data.accessToken))
      .send(freeEventBody('Pro Free Event Allowed'));
    expect(allowed.status).toBe(201);
    expect(allowed.body.data.event.settings.price).toBe(0);
  });
});

describe('Multi-currency financial reporting', () => {
  it('keeps registration history in transaction currency after organization default changes', async () => {
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });
    expect(adminLogin.status).toBe(200);

    await db.query(`
      INSERT INTO registrations_base (
        event_id, organization_id, full_name, email, phone, ticket_type,
        ticket_price, payment_status, additional_data, currency, base_amount,
        buyer_total, paid_at
      ) VALUES
        ($1, $2, 'ARS Buyer', 'ars-buyer@example.test', '+54 11 4000 0000', 'General', 100, 'paid', '{}'::jsonb, 'ARS', 100, 108, NOW()),
        ($1, $2, 'USD Buyer', 'usd-buyer@example.test', '+54 11 4000 0001', 'General', 20, 'paid', '{}'::jsonb, 'USD', 20, 22, NOW())
    `, [fixtures.paidEvent.id, fixtures.admin.organization_id]);
    await db.query(`
      INSERT INTO financial_ledger_entries (
        organization_id, event_id, registration_id, provider, currency, amount,
        platform_fee, entry_type, status, idempotency_key
      )
      SELECT r.organization_id, r.event_id, r.id, 'test', r.currency, r.base_amount,
        COALESCE(r.identifikte_fee_amount, 0), 'payment_approved', 'posted', 'multi-currency-test:' || r.id::text
      FROM registrations_base r
      WHERE r.event_id = $1 AND r.email IN ($2, $3)
    `, [fixtures.paidEvent.id, 'ars-buyer@example.test', 'usd-buyer@example.test']);
    await db.query('UPDATE organizations SET currency = $1 WHERE id = $2', ['USD', fixtures.admin.organization_id]);
    await db.query("UPDATE events SET settings = settings || '{\"currency\":\"ARS\"}'::jsonb WHERE id = $1", [fixtures.freeEvent.id]);
    await db.query("UPDATE events SET settings = settings || '{\"currency\":\"USD\"}'::jsonb WHERE id = $1", [fixtures.paidEvent.id]);

    const financeResponse = await request(app)
      .get(`/api/events/${fixtures.paidEvent.id}/finance-dashboard`)
      .set(authHeaders(adminLogin.body.data.accessToken));
    const statsResponse = await request(app)
      .get(`/api/events/${fixtures.paidEvent.id}/stats`)
      .set(authHeaders(adminLogin.body.data.accessToken));

    expect(financeResponse.status).toBe(200);
    expect(financeResponse.body.data.summary).toMatchObject({ totalIncome: null, currency: null, mixedCurrencies: true });
    expect(financeResponse.body.data.summary.totalsByCurrency).toEqual(expect.arrayContaining([
      expect.objectContaining({ currency: 'ARS', totalIncome: 100, averagePerRegistration: 108 }),
      expect.objectContaining({ currency: 'USD', totalIncome: 20, averagePerRegistration: 22 }),
    ]));
    expect(financeResponse.body.data.events[0]).toMatchObject({ income: null, mixedCurrencies: true });
    expect(financeResponse.body.data.events[0].totalsByCurrency).toEqual(expect.arrayContaining([
      expect.objectContaining({ currency: 'ARS', income: 100 }),
      expect.objectContaining({ currency: 'USD', income: 20 }),
    ]));
    expect(financeResponse.body.data.ticketCategories[0]).toMatchObject({ income: null, mixedCurrencies: true });
    const monthWithIncome = financeResponse.body.data.monthly.find((month) => (month.totalsByCurrency || []).some((bucket) => Number(bucket.income) > 0));
    expect(monthWithIncome?.totalsByCurrency).toEqual(expect.arrayContaining([
      expect.objectContaining({ currency: 'ARS', income: 100 }),
      expect.objectContaining({ currency: 'USD', income: 20 }),
    ]));
    expect(monthWithIncome?.totalsByCurrency).toEqual(expect.arrayContaining([
      expect.objectContaining({ currency: 'ARS', netMovement: 100 }),
      expect.objectContaining({ currency: 'USD', netMovement: 20 }),
    ]));
    const dayWithIncome = financeResponse.body.data.daily.find((day) => (day.totalsByCurrency || []).some((bucket) => Number(bucket.income) > 0));
    expect(dayWithIncome?.totalsByCurrency).toEqual(expect.arrayContaining([
      expect.objectContaining({ currency: 'ARS', income: 100 }),
      expect.objectContaining({ currency: 'USD', income: 20 }),
    ]));

    expect(statsResponse.status).toBe(200);
    expect(statsResponse.body.data).toMatchObject({ revenue: null, mixed_currencies: true });
    expect(statsResponse.body.data.revenue_by_currency).toEqual(expect.arrayContaining([
      expect.objectContaining({ currency: 'ARS', revenue: 100 }),
      expect.objectContaining({ currency: 'USD', revenue: 20 }),
    ]));

    const historical = await db.query('SELECT currency, base_amount, buyer_total FROM registrations_base WHERE event_id = $1 AND email IN ($2, $3) ORDER BY currency', [fixtures.paidEvent.id, 'ars-buyer@example.test', 'usd-buyer@example.test']);
    expect(historical.rows).toEqual([
      expect.objectContaining({ currency: 'ARS', base_amount: '100.00', buyer_total: '108.00' }),
      expect.objectContaining({ currency: 'USD', base_amount: '20.00', buyer_total: '22.00' }),
    ]);

    const superadminLogin = await request(app).post('/api/auth/login').send({ email: fixtures.superadmin.email, password: fixtures.password });
    const superadminMetrics = await request(app).get('/api/superadmin/metrics/dashboard').set(authHeaders(superadminLogin.body.data.accessToken));
    expect(superadminMetrics.status).toBe(200);
    expect(superadminMetrics.body.data.stats).toMatchObject({ revenue: null, revenueCurrency: null, mixedCurrencies: true });
    expect(superadminMetrics.body.data.stats.revenueByCurrency).toEqual(expect.arrayContaining([
      expect.objectContaining({ currency: 'ARS', amount: 100 }),
      expect.objectContaining({ currency: 'USD', amount: 20 }),
    ]));
    const superadminFinance = await request(app).get('/api/superadmin/finance-dashboard').set(authHeaders(superadminLogin.body.data.accessToken));
    expect(superadminFinance.status).toBe(200);
    expect(superadminFinance.body.data.summary).toMatchObject({ totalIncome: null, mixedCurrencies: true, projectedRevenue: null, projectedMixedCurrencies: true });
    expect(superadminFinance.body.data.summary.projectedTotalsByCurrency.map((bucket) => bucket.currency)).toEqual(['ARS', 'USD']);

    const saasOwner = await createUser({
      email: 'saas-owner-currency@example.test', password: fixtures.password, fullName: 'SaaS Owner Currency', role: 'saas_owner', organizationId: fixtures.admin.organization_id,
    });
    const ownerLogin = await request(app).post('/api/auth/login').send({ email: saasOwner.email, password: fixtures.password });
    const ownerFinance = await request(app).get('/api/owner/finance').set(authHeaders(ownerLogin.body.data.accessToken));
    expect(ownerFinance.status).toBe(200);
    expect(ownerFinance.body.data.stats).toMatchObject({ total_income: null, currency: null, mixed_currencies: true });
    expect(ownerFinance.body.data.stats.totals_by_currency).toEqual(expect.arrayContaining([
      expect.objectContaining({ currency: 'ARS', total_income: 100 }),
      expect.objectContaining({ currency: 'USD', total_income: 20 }),
    ]));
  }, 15000);
});

describe('Public registration', () => {
  it('never returns Mercado Pago secrets in public, event-settings, or superadmin responses', async () => {
    const tokenA = `SEC002_MP_ACCESS_TOKEN_A_${crypto.randomBytes(32).toString('hex')}`;
    const tokenB = `SEC002_MP_ACCESS_TOKEN_B_${crypto.randomBytes(32).toString('hex')}`;
    const expectSanitized = (response) => {
      expect(findSecretPropertyPaths(response.body)).toEqual([]);
      expect(containsCanary(response.body, tokenA)).toBe(false);
      expect(containsCanary(response.body, tokenB)).toBe(false);
    };

    const uncachedPublicSlug = `sec002-${crypto.randomBytes(12).toString('hex')}`;
    await db.query(
      `UPDATE events SET slug = $2, settings = settings || $3::jsonb WHERE id = $1`,
      [fixtures.freeEvent.id, uncachedPublicSlug, JSON.stringify({
        payment_methods: {
          mercado_pago: { enabled: true, access_token: tokenA, public_key: 'public-fixture' },
          manual: { enabled: true, alias: 'fixture.alias' },
        },
      })]
    );

    const publicResponse = await request(app).get(`/api/public/events/${uncachedPublicSlug}`);
    expect(publicResponse.status).toBe(200);
    expectSanitized(publicResponse);
    expect(publicResponse.body.data.event.settings.payment_methods.mercado_pago).toEqual({
      enabled: true,
      public_key: 'public-fixture',
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });
    const adminSettingsResponse = await request(app)
      .get(`/api/events/${fixtures.freeEvent.id}/settings`)
      .set(authHeaders(adminLogin.body.data.accessToken));
    expect(adminSettingsResponse.status).toBe(200);
    expectSanitized(adminSettingsResponse);
    expect(adminSettingsResponse.body.data.event.settings).not.toHaveProperty('payment_methods');
    const adminEventList = await request(app)
      .get('/api/superadmin/events')
      .query({ page: 1, limit: 20 })
      .set(authHeaders(adminLogin.body.data.accessToken));
    expect(adminEventList.status).toBe(200);
    expectSanitized(adminEventList);
    for (const listedEvent of adminEventList.body.data.events) {
      expect(listedEvent.settings).not.toHaveProperty('payment_methods');
    }

    await createUser({
      email: 'owner@example.test',
      password: fixtures.password,
      fullName: 'Organization Owner',
      role: 'owner',
    });
    const ownerLogin = await request(app).post('/api/auth/login').send({
      email: 'owner@example.test',
      password: fixtures.password,
    });
    const ownerSettingsResponse = await request(app)
      .get(`/api/events/${fixtures.freeEvent.id}/settings`)
      .set(authHeaders(ownerLogin.body.data.accessToken));
    expect(ownerSettingsResponse.status).toBe(200);
    expectSanitized(ownerSettingsResponse);
    expect(ownerSettingsResponse.body.data.event.settings.payment_methods.mercado_pago.access_token_configured).toBe(true);

    const superadminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.superadmin.email,
      password: fixtures.password,
    });
    const superadminEventsResponse = await request(app)
      .get('/api/superadmin/events')
      .query({ page: 1, limit: 20 })
      .set(authHeaders(superadminLogin.body.data.accessToken));
    expect(superadminEventsResponse.status).toBe(200);
    expectSanitized(superadminEventsResponse);
    expect(superadminEventsResponse.body.data.events.some((event) => (
      event.settings.payment_methods?.mercado_pago?.access_token_configured === true
    ))).toBe(true);

    const createdEvent = await request(app)
      .post('/api/superadmin/events')
      .set(authHeaders(superadminLogin.body.data.accessToken))
      .send({
        name: 'Credential Isolation Event',
        description: 'Unique event fixture for a write-only credential security regression.',
        dates: {
          startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          endDate: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        },
        location: { name: 'Test venue' },
        settings: {
          capacity: 50,
          price: 1500,
          payment_methods: { mercado_pago: { enabled: true, access_token: tokenA, public_key: 'public-fixture' } },
        },
        adminId: fixtures.admin.id,
      });
    expect(createdEvent.status).toBe(201);
    expectSanitized(createdEvent);
    expect(createdEvent.body.data.event.settings.payment_methods.mercado_pago.access_token_configured).toBe(true);

    const updatedEvent = await request(app)
      .patch(`/api/superadmin/events/${createdEvent.body.data.event.id}`)
      .set(authHeaders(superadminLogin.body.data.accessToken))
      .send({ settings: { payment_methods: { mercado_pago: { enabled: true, access_token: '', public_key: 'public-updated' } } } });
    expect(updatedEvent.status).toBe(200);
    expectSanitized(updatedEvent);
    expect(updatedEvent.body.data.event.settings.payment_methods.mercado_pago.access_token_configured).toBe(true);

    const replacementEvent = await request(app)
      .patch(`/api/superadmin/events/${createdEvent.body.data.event.id}`)
      .set(authHeaders(superadminLogin.body.data.accessToken))
      .send({ settings: { payment_methods: { mercado_pago: { enabled: true, access_token: tokenB, public_key: 'public-replaced' } } } });
    expect(replacementEvent.status).toBe(200);
    expectSanitized(replacementEvent);
    expect(replacementEvent.body.data.event.settings.payment_methods.mercado_pago.access_token_configured).toBe(true);
    const storedReplacement = await db.query('SELECT settings FROM events WHERE id = $1', [createdEvent.body.data.event.id]);
    expect(storedReplacement.rows[0].settings.payment_methods.mercado_pago.access_token).toBe(tokenB);

    const eventId = createdEvent.body.data.event.id;
    const eventOrganization = await db.query('SELECT organization_id FROM events WHERE id = $1', [eventId]);
    let auditRows = { rows: [] };
    const auditDeadline = Date.now() + 2000;
    while (auditRows.rows.length < 3 && Date.now() < auditDeadline) {
      auditRows = await db.query(
        `SELECT * FROM audit_logs WHERE entity = 'event' AND entity_id = $1 ORDER BY timestamp`,
        [eventId]
      );
      if (auditRows.rows.length < 3) await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(auditRows.rows.map((row) => row.action)).toEqual(['create_event', 'edit_event', 'edit_event']);
    for (const row of auditRows.rows) {
      expect(row.user_id).toBe(fixtures.superadmin.id);
      expect(row.role).toBe('superadmin');
      expect(row.entity).toBe('event');
      expect(row.entity_id).toBe(eventId);
      expect(row.event_id).toBe(eventId);
      expect(row.organization_id).toBe(eventOrganization.rows[0].organization_id);
      expect(findSecretPropertyPaths(row.details)).toEqual([]);
    }
    expect(containsCanary(auditRows.rows, tokenA)).toBe(false);
    expect(containsCanary(auditRows.rows, tokenB)).toBe(false);
  });

  const waitForCondition = async (condition, timeoutMs = 2000) => {
    const startedAt = Date.now();

    while (!condition()) {
      if (Date.now() - startedAt > timeoutMs) {
        throw new Error('Timed out waiting for the registration flow to reach the expected state');
      }

      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };

  it('creates a free registration and generates a QR', async () => {
    await db.query(
      `UPDATE organizations SET active_plan_id = (SELECT id FROM plans WHERE plan_code = 'pro') WHERE id = $1`,
      [fixtures.admin.organization_id]
    );
    await helpers.grantCurrentSubscription(fixtures.admin.organization_id);
    await db.query(`UPDATE events_base SET registration_mode = 'basic' WHERE id = $1`, [fixtures.freeEvent.id]);
    const eventResponse = await request(app).get(`/api/public/events/${fixtures.freeEvent.slug}`);

    if (eventResponse.status !== 200) {
      console.log('TEST FAILED. RESPONSE:', eventResponse.body);
    }
    expect(eventResponse.status).toBe(200);
    expect(eventResponse.body.data.event.slug).toBe(fixtures.freeEvent.slug);
    expect(eventResponse.body.data.event.registrationClosed).toBe(false);
    expect(eventResponse.body.data.event.registrationFormSchema.sections[0].fields.map((field) => field.key)).toEqual(expect.arrayContaining(['full_name', 'email', 'phone']));

    const registrationResponse = await request(app)
      .post(`/api/public/events/${fixtures.freeEvent.slug}/registrations`)
      .send({
        full_name: 'Public Guest',
        email: 'guest@example.test',
        phone: '+54 11 5555 1234',
        ticket_type: 'General',
        additional_data: registrationDetails,
      });

    expect(registrationResponse.status).toBe(201);
    expect(registrationResponse.body.success).toBe(true);
    expect(registrationResponse.body.data.registration.payment_status).toBe('paid');
    expect(registrationResponse.body.data.registration.qr_code).toBeTruthy();
    expect(registrationResponse.body.data.registration.qr_image_url).toMatch(/\/uploads\/qr-codes\/[^/]+\.png$/);

    await expect(
      fs.access(getQrImagePath(registrationResponse.body.data.registration.qr_code))
    ).resolves.toBeUndefined();

    const jobs = await db.query(
      `
        SELECT job_type, recipient_email, status, attempts
        FROM email_jobs
        WHERE job_type = 'registration_qr'
          AND recipient_email = $1
        ORDER BY created_at DESC
        LIMIT 1
      `,
      ['guest@example.test']
    );

    expect(jobs.rows.length).toBe(1);
    expect(jobs.rows[0].status).toBe('pending');
    expect(Number(jobs.rows[0].attempts)).toBe(0);
  });

  it('persists removal of optional system fields, preserves historical answers and accepts new registrations without them', async () => {
    await db.query(`UPDATE organizations SET active_plan_id = (SELECT id FROM plans WHERE plan_code = 'pro') WHERE id = $1`, [fixtures.admin.organization_id]);
    await helpers.grantCurrentSubscription(fixtures.admin.organization_id);
    await db.query(`UPDATE events_base SET registration_mode = 'custom' WHERE id = $1`, [fixtures.freeEvent.id]);
    const oldRegistration = await createRegistration({ eventId: fixtures.freeEvent.id, fullName: 'Historical Guest', email: 'historical@example.test', paymentStatus: 'paid', ticketPrice: 0 });
    await db.query(`UPDATE registrations SET additional_data = $1::jsonb WHERE id = $2`, [JSON.stringify({ document_number: 'OLD-123', medical_allergies: 'Dato histórico' }), oldRegistration.id]);

    const login = await request(app).post('/api/auth/login').send({ email: fixtures.admin.email, password: fixtures.password });
    const headers = authHeaders(login.body.data.accessToken);
    const current = await request(app).get(`/api/events/${fixtures.freeEvent.id}/form-schema`).set(headers);
    expect(current.status).toBe(200);
    const removedKeys = ['document_number', 'medical_allergies', 'emergency_contact_name', 'emergency_contact_phone', 'medical_medication', 'medical_condition'];
    const requested = structuredClone(current.body.data.registrationFormSchema);
    requested.sections[0].fields = requested.sections[0].fields.filter((field) => !removedKeys.includes(field.key));
    const invalidRequiredRemoval = structuredClone(requested);
    invalidRequiredRemoval.sections[0].fields = invalidRequiredRemoval.sections[0].fields.filter((field) => field.key !== 'phone');
    const rejected = await request(app).put(`/api/events/${fixtures.freeEvent.id}/form-schema`).set(headers).send({ registrationFormSchema: invalidRequiredRemoval });
    expect(rejected.status).toBe(400);
    expect(rejected.body.error.code).toBe('REQUIRED_FORM_FIELDS_PROTECTED');

    const saved = await request(app).put(`/api/events/${fixtures.freeEvent.id}/form-schema`).set(headers).send({ registrationFormSchema: requested });
    expect(saved.status).toBe(200);
    const reloaded = await request(app).get(`/api/events/${fixtures.freeEvent.id}/form-schema`).set(headers);
    expect(reloaded.body.data.registrationFormSchema.sections[0].fields.map((field) => field.key)).not.toEqual(expect.arrayContaining(removedKeys));

    const publicEvent = await request(app).get(`/api/public/events/${fixtures.freeEvent.slug}`);
    expect(publicEvent.status).toBe(200);
    expect(publicEvent.body.data.event.registrationFormSchema.sections[0].fields.map((field) => field.key)).not.toEqual(expect.arrayContaining(removedKeys));
    const registration = await request(app).post(`/api/public/events/${fixtures.freeEvent.slug}/registrations`).send({
      full_name: 'New Guest', email: 'new@example.test', phone: '+54 11 5555 2222', ticket_type: 'General',
    });
    expect(registration.status).toBe(201);
    const historical = await db.query(`SELECT additional_data FROM registrations WHERE id = $1`, [oldRegistration.id]);
    expect(historical.rows[0].additional_data).toEqual({ document_number: 'OLD-123', medical_allergies: 'Dato histórico' });
  });

  it('lists only explicitly discoverable future events in the anonymous public catalog', async () => {
    const discoverableEvent = await createEvent({
      superadminId: fixtures.superadmin.id,
      adminId: fixtures.admin.id,
      name: 'Discoverable Fixture Event',
      slug: 'discoverable-fixture-event',
      price: 0,
      capacity: 25,
    });
    const privateEvent = await createEvent({
      superadminId: fixtures.superadmin.id,
      adminId: fixtures.admin.id,
      name: 'Private Fixture Event',
      slug: 'private-fixture-event',
      price: 0,
      capacity: 25,
    });
    await db.query(`UPDATE events_base SET settings = settings || '{"discoverable":true}'::jsonb WHERE id = $1`, [discoverableEvent.id]);

    const response = await request(app).get('/api/public/events').query({ search: 'Fixture Event', page: 1, limit: 10 });
    expect(response.status).toBe(200);
    expect(response.body.data.events.map((event) => event.slug)).toEqual(['discoverable-fixture-event']);
    expect(response.body.data.events[0]).toMatchObject({
      name: 'Discoverable Fixture Event',
      organization: { name: 'IdentifiKte Integration Test Organization' },
      price: 0,
      publicUrl: expect.stringContaining('/public/event/discoverable-fixture-event'),
    });
    expect(response.body.data.pagination).toMatchObject({ page: 1, limit: 10, total: 1, pages: 1, hasMore: false });
    expect(privateEvent.slug).toBe('private-fixture-event');
  });

  it('shows finished events publicly but rejects new registrations', async () => {
    const finishedEvent = await createEvent({
      superadminId: fixtures.superadmin.id,
      adminId: fixtures.admin.id,
      name: 'Finished Public Event',
      slug: 'finished-public-event',
      price: 0,
      capacity: 50,
      status: 'finished',
    });

    const eventResponse = await request(app).get(`/api/public/events/${finishedEvent.slug}`);

    expect(eventResponse.status).toBe(200);
    expect(eventResponse.body.data.event.slug).toBe(finishedEvent.slug);
    expect(eventResponse.body.data.event.status).toBe('finished');
    expect(eventResponse.body.data.event.registrationClosed).toBe(true);

    const registrationResponse = await request(app)
      .post(`/api/public/events/${finishedEvent.slug}/registrations`)
      .send({
        full_name: 'Late Guest',
        email: 'late-guest@example.test',
        phone: '+54 11 5555 7777',
        ticket_type: 'General',
        additional_data: registrationDetails,
      });

    expect(registrationResponse.status).toBe(410);
    expect(registrationResponse.body.error.code).toBe('EVENT_FINISHED');
    expect(registrationResponse.body.error.message).toContain('finalizo');
  });

  it('closes an active event after end_date even when it still has seats, before registration or file storage', async () => {
    const expiredEvent = await createEvent({
      superadminId: fixtures.superadmin.id,
      adminId: fixtures.admin.id,
      name: 'Expired Public Event',
      slug: 'expired-public-event',
      price: 0,
      capacity: 50,
    });
    await db.query(
      `UPDATE organizations SET active_plan_id = (SELECT id FROM plans WHERE plan_code = 'pro') WHERE id = $1`,
      [fixtures.admin.organization_id]
    );
    await helpers.grantCurrentSubscription(fixtures.admin.organization_id);
    const historicalResponse = await request(app)
      .post(`/api/public/events/${expiredEvent.slug}/registrations`)
      .send({
        full_name: 'Earlier Guest',
        email: 'earlier-guest@example.test',
        phone: '+54 11 5555 7776',
        ticket_type: 'General',
        additional_data: registrationDetails,
      });
    expect(historicalResponse.status).toBe(201);
    const historicalRegistrationId = historicalResponse.body.data.registration.id;

    await db.query('UPDATE events_base SET start_date=$1, end_date=$2 WHERE id=$3', [
      new Date(Date.now() - 48 * 60 * 60_000).toISOString().replace('T', ' ').replace('Z', ''),
      new Date(Date.now() - 24 * 60 * 60_000).toISOString().replace('T', ' ').replace('Z', ''),
      expiredEvent.id,
    ]);

    const eventResponse = await request(app).get(`/api/public/events/${expiredEvent.slug}`);
    expect(eventResponse.status).toBe(200);
    expect(eventResponse.headers['cache-control']).toBe('no-store');
    expect(eventResponse.body.data.event).toMatchObject({ status: 'active', registrationClosed: true, availableSpots: 49 });

    const uploadResponse = await request(app).post(`/api/public/events/${expiredEvent.slug}/upload`);
    expect(uploadResponse.status).toBe(410);
    expect(uploadResponse.body.error.code).toBe('EVENT_FINISHED');

    const registrationResponse = await request(app)
      .post(`/api/public/events/${expiredEvent.slug}/registrations`)
      .send({
        full_name: 'Late Guest',
        email: 'late-after-end@example.test',
        phone: '+54 11 5555 7777',
        ticket_type: 'General',
        additional_data: registrationDetails,
      });
    expect(registrationResponse.status).toBe(410);
    expect(registrationResponse.body.error.code).toBe('EVENT_FINISHED');
    const registrationCount = await db.query('SELECT count(*)::int AS count FROM registrations_base WHERE event_id=$1', [expiredEvent.id]);
    expect(registrationCount.rows[0].count).toBe(1);
    const historicalStatus = await request(app)
      .get(`/api/public/registrations/${historicalRegistrationId}/status`)
      .query({ email: 'earlier-guest@example.test' });
    expect(historicalStatus.status).toBe(200);
    expect(historicalStatus.body.data.payment_status).toBe('paid');
  });

  it('prevents overbooking when two paid registrations race for the last seat', async () => {
    const limitedEvent = await createEvent({
      superadminId: fixtures.superadmin.id,
      adminId: fixtures.admin.id,
      name: 'Limited Capacity Event',
      slug: 'limited-capacity-event',
      price: 1500,
      capacity: 1,
    });
    await db.query(
      `UPDATE events SET settings = jsonb_set(
         settings,
         '{payment_methods}',
         COALESCE(settings->'payment_methods', '{}'::jsonb) || jsonb_build_object(
           'mercado_pago', '{"enabled":true,"access_token":"test-fixture-mp-token"}'::jsonb
         ),
         true
       ) WHERE id = $1`,
      [limitedEvent.id]
    );
    const sellerId = `api-race-seller-${limitedEvent.id}`;
    await db.query(
      `INSERT INTO billing_details (organization_id, mp_user_id, mp_access_token)
       SELECT organization_id, $2, $3 FROM events_base WHERE id = $1
       ON CONFLICT (organization_id) DO UPDATE
         SET mp_user_id = EXCLUDED.mp_user_id, mp_access_token = EXCLUDED.mp_access_token`,
      [limitedEvent.id, sellerId, `api-race-token-${limitedEvent.id}`]
    );

    const checkoutGate = {};
    checkoutGate.promise = new Promise((resolve) => {
      checkoutGate.resolve = resolve;
    });

    mercadoPagoService.createCheckoutPreference.mockImplementationOnce(async () => {
      await checkoutGate.promise;

      return {
        preferenceId: 'pref_concurrency_test',
        checkoutUrl: 'https://example.com/checkout',
        sandboxCheckoutUrl: 'https://example.com/sandbox',
      };
    });

    const firstResponsePromise = request(app)
      .post(`/api/public/events/${limitedEvent.slug}/registrations`)
      .send({
        full_name: 'Concurrent Guest One',
        email: 'concurrent-1@example.test',
        phone: '+54 11 5555 0001',
        ticket_type: 'General',
        additional_data: registrationDetails,
      })
      .then((response) => response);

    await waitForCondition(() => mercadoPagoService.createCheckoutPreference.mock.calls.length === 1);

    const secondResponsePromise = request(app)
      .post(`/api/public/events/${limitedEvent.slug}/registrations`)
      .send({
        full_name: 'Concurrent Guest Two',
        email: 'concurrent-2@example.test',
        phone: '+54 11 5555 0002',
        ticket_type: 'General',
        additional_data: registrationDetails,
      })
      .then((response) => response);

    await new Promise((resolve) => setTimeout(resolve, 25));
    checkoutGate.resolve();

    const [firstResponse, secondResponse] = await Promise.all([
      firstResponsePromise,
      secondResponsePromise,
    ]);

    const responses = [firstResponse, secondResponse].sort((a, b) => a.status - b.status);

    expect(responses[0].status).toBe(201);
    expect(responses[0].body.success).toBe(true);
    expect(responses[1].status).toBe(409);
    expect(responses[1].body.error.code).toBe('SOLD_OUT');

    const countResult = await db.query(
      `
        SELECT COUNT(*) AS total
        FROM registrations
        WHERE event_id = $1
      `,
      [limitedEvent.id]
    );

    expect(Number(countResult.rows[0].total)).toBe(1);
  });
});

describe('Mercado Pago webhook', () => {
  it('marks a pending registration as paid and generates a QR', async () => {
    const sellerId = `api-test-seller-${fixtures.paidEvent.id}`;
    const sellerToken = `api-test-token-${fixtures.paidEvent.id}`;
    await db.query(
      `INSERT INTO billing_details (organization_id, mp_user_id, mp_access_token)
       SELECT organization_id, $2, $3 FROM events_base WHERE id = $1
       ON CONFLICT (organization_id) DO UPDATE
         SET mp_user_id = EXCLUDED.mp_user_id, mp_access_token = EXCLUDED.mp_access_token`,
      [fixtures.paidEvent.id, sellerId, sellerToken]
    );
    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-123',
      status: 'approved',
      collector_id: sellerId,
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      total_amount: 1500,
    });

    const webhookTimestamp = Math.floor(Date.now() / 1000);
    const webhookRequestId = 'api-integration-webhook';
    const webhookManifest = `id:payment-123;request-id:${webhookRequestId};ts:${webhookTimestamp};`;
    const webhookSignature = crypto
      .createHmac('sha256', process.env.MERCADOPAGO_WEBHOOK_SECRET)
      .update(webhookManifest)
      .digest('hex');
    const webhookResponse = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set('x-signature', `ts=${webhookTimestamp},v1=${webhookSignature}`)
      .set('x-request-id', webhookRequestId)
      .send({ data: { id: 'payment-123' }, user_id: sellerId });

    expect(webhookResponse.status, JSON.stringify(webhookResponse.body)).toBe(200);
    expect(webhookResponse.body.success).toBe(true);
    expect(webhookResponse.body.data.paymentStatus).toBe('paid');
    expect(mercadoPagoService.fetchPayment).toHaveBeenCalledWith('payment-123', sellerToken);

    const result = await db.query(
      `
        SELECT payment_status, payment_id, qr_code, qr_image_url
        FROM registrations
        WHERE id = $1
        LIMIT 1
      `,
      [fixtures.pendingRegistration.id]
    );

    expect(result.rows[0].payment_status).toBe('paid');
    expect(result.rows[0].payment_id).toBe('payment-123');
    expect(result.rows[0].qr_code).toBeTruthy();
    expect(result.rows[0].qr_image_url).toMatch(/\/uploads\/qr-codes\/[^/]+\.png$/);
  });
});

describe('QR generation and check-in', () => {
  it('keeps the emailed QR for kits and validates a permanent credential on event scan', async () => {
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });
    const staffLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.staffUser.email,
      password: fixtures.password,
    });

    const markPaidResponse = await request(app)
      .post(
        `/api/events/${fixtures.paidEvent.id}/registrations/${fixtures.pendingRegistration.id}/mark-paid`
      )
      .set(authHeaders(adminLogin.body.data.accessToken))
      .send({ notes: 'Pago en puerta' });

    expect(markPaidResponse.status).toBe(200);
    expect(markPaidResponse.body.data.qrGenerated).toBe(true);

    const qrCode = markPaidResponse.body.data.registration.qr_code;
    expect(qrCode).toBeTruthy();

    await expect(fs.access(getQrImagePath(qrCode))).resolves.toBeUndefined();

    const kitOnly = await request(app)
      .post(`/api/events/${fixtures.paidEvent.id}/scanner/scan`)
      .set(authHeaders(staffLogin.body.data.accessToken))
      .send({ code: qrCode });
    expect(kitOnly.status).toBe(200);
    expect(kitOnly.body.data.status).toBe('kit_only');
    const unchanged = await db.query('SELECT checked_in FROM registrations_base WHERE id=$1', [fixtures.pendingRegistration.id]);
    expect(unchanged.rows[0].checked_in).toBe(false);

    // Synthetic identity in the disposable test database; never real issued QR.
    const identity = await db.query('INSERT INTO participant_identities(created_in_organization_id) VALUES($1) RETURNING id', [fixtures.admin.organization_id]);
    const profile = await db.query(`INSERT INTO organization_participant_profiles(organization_id,participant_identity_id,full_name)
      VALUES($1,$2,'Synthetic scanner participant') RETURNING id`, [fixtures.admin.organization_id, identity.rows[0].id]);
    await db.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [profile.rows[0].id, fixtures.pendingRegistration.id]);
    const issued = await request(app)
      .post(`/api/organization/participant-profiles/${profile.rows[0].id}/credentials`)
      .set(authHeaders(adminLogin.body.data.accessToken)).send({});
    expect(issued.status).toBe(201);
    const permanentCode = issued.body.data.qrPayload;

    const auditWriteError = vi.spyOn(logger, 'error').mockImplementation(() => logger);
    let checkinAudit;
    try {
      const scanResponse = await request(app)
        .post(`/api/events/${fixtures.paidEvent.id}/scanner/scan`)
        .set(authHeaders(staffLogin.body.data.accessToken))
        .send({ code: permanentCode });

      expect(scanResponse.status).toBe(200);
      expect(scanResponse.body.data.status).toBe('valid');
      expect(scanResponse.body.data.registration.checked_in).toBe(true);

      await vi.waitFor(async () => {
        const auditResult = await db.pool.query(
          `SELECT action, entity, entity_id, event_id, user_id, role,
                  organization_id, timestamp, details
           FROM audit_logs
           WHERE action = 'checkin_qr' AND entity_id = $1
           ORDER BY timestamp DESC
           LIMIT 1`,
          [fixtures.pendingRegistration.id]
        );
        checkinAudit = auditResult.rows[0];
        if (!checkinAudit) throw new Error('QR check-in audit row is not persisted yet');
      }, { timeout: 1500, interval: 20 });

      expect(checkinAudit).toMatchObject({
        action: 'checkin_qr',
        entity: 'registration',
        entity_id: fixtures.pendingRegistration.id,
        event_id: fixtures.paidEvent.id,
        user_id: fixtures.staffUser.id,
        role: 'staff',
        organization_id: fixtures.paidEvent.organization_id,
      });
      expect(checkinAudit.timestamp).toBeInstanceOf(Date);
      expect(checkinAudit.details).toMatchObject({ checkin_method: 'QR_PERMANENT' });
      expect(JSON.stringify(checkinAudit)).not.toContain(qrCode);
      expect(JSON.stringify(checkinAudit)).not.toContain(permanentCode);
      expect(auditWriteError.mock.calls.flat().some((entry) =>
        entry?.action === 'checkin_qr' && entry?.errorCode === 'AUDIT_WRITE_FAILED'
      )).toBe(false);
    } finally {
      auditWriteError.mockRestore();
    }

    const scanResult = await db.query(
      `
        SELECT checked_in, checked_in_at, qr_code
        FROM registrations
        WHERE id = $1
        LIMIT 1
      `,
      [fixtures.pendingRegistration.id]
    );

    expect(scanResult.rows[0].checked_in).toBe(true);
    expect(scanResult.rows[0].qr_code).toBe(qrCode);

    const scanLog = await db.query(
      `
        SELECT id
        FROM scans
        WHERE registration_id = $1
        LIMIT 1
      `,
      [fixtures.pendingRegistration.id]
    );

    expect(scanLog.rows.length).toBe(1);
  });
});

describe('transaction currency in exports', () => {
  it('exports each registration amount with its persisted transaction currency', async () => {
    await db.query('UPDATE registrations SET currency = $1 WHERE id = $2', ['USD', fixtures.pendingRegistration.id]);
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });

    const registrationExport = await request(app)
      .get(`/api/events/${fixtures.paidEvent.id}/exports/registrations?format=csv`)
      .set(authHeaders(adminLogin.body.data.accessToken));
    const paymentExport = await request(app)
      .get(`/api/events/${fixtures.paidEvent.id}/exports/payments?status=pending&format=csv`)
      .set(authHeaders(adminLogin.body.data.accessToken));

    expect(registrationExport.status).toBe(200);
    expect(registrationExport.text).toContain('Importe,Moneda');
    expect(registrationExport.text).toContain('1500,USD');
    expect(paymentExport.status).toBe(200);
    expect(paymentExport.text).toContain('Monto,Moneda');
    expect(paymentExport.text).toContain('1500,USD');
  });
});

describe('checkpoint crossing from the installed staff HTTP location client', () => {
  it('persists one OUTSIDE-to-INSIDE crossing and accepts repeated in-radius updates without duplicate visits', async () => {
    const staffLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.staffUser.email,
      password: fixtures.password,
    });
    const crossingAt = new Date(Date.now() - 30_000).toISOString();
    await db.query(
      `UPDATE events_base SET name = 'Event A', status = 'active', start_date = $1, end_date = $2 WHERE id = $3`,
      [new Date(Date.now() - 10 * 60_000).toISOString(), new Date(Date.now() + 2 * 60 * 60_000).toISOString(), fixtures.paidEvent.id]
    );
    await db.query(`UPDATE staff SET full_name = 'Ale' WHERE user_id = $1 AND event_id = $2`, [fixtures.staffUser.id, fixtures.paidEvent.id]);
    await db.query(
      `UPDATE events_base
          SET settings = jsonb_set(COALESCE(settings, '{}'::jsonb), '{checkpoints}', $1::jsonb, TRUE)
        WHERE id = $2 AND organization_id = $3`,
      [JSON.stringify([{ id: 'local-checkpoint-x', name: 'Checkpoint X', lat: -34.6, lng: -58.4, radius: 50 }]), fixtures.paidEvent.id, fixtures.paidEvent.organization_id]
    );
    await db.query(
      `UPDATE organizations
          SET plan_overrides = jsonb_set(
            jsonb_set(
              jsonb_set(
                jsonb_set(COALESCE(plan_overrides, '{}'::jsonb), '{allows_gps_tracking}', 'true'::jsonb, TRUE),
                '{allows_checkpoints}', 'true'::jsonb, TRUE
              ),
              '{allows_live_map}', 'true'::jsonb, TRUE
            ),
            '{allows_live_operations}', 'true'::jsonb, TRUE
          )
        WHERE id = $1`,
      [fixtures.paidEvent.organization_id]
    );

    const outside = await request(app)
      .post(`/api/events/${fixtures.paidEvent.id}/location`)
      .set(authHeaders(staffLogin.body.data.accessToken))
      .send({ latitude: -34.602, longitude: -58.4, accuracy: 8, timestamp: crossingAt });
    const inside = await request(app)
      .post(`/api/events/${fixtures.paidEvent.id}/location`)
      .set(authHeaders(staffLogin.body.data.accessToken))
      .send({ latitude: -34.6, longitude: -58.4, accuracy: 8, timestamp: new Date(new Date(crossingAt).getTime() + 10_000).toISOString() });
    const stillInside = await request(app)
      .post(`/api/events/${fixtures.paidEvent.id}/location`)
      .set(authHeaders(staffLogin.body.data.accessToken))
      .send({ latitude: -34.60001, longitude: -58.4, accuracy: 8, timestamp: new Date(new Date(crossingAt).getTime() + 20_000).toISOString() });
    const outsideAgain = await request(app)
      .post(`/api/events/${fixtures.paidEvent.id}/location`)
      .set(authHeaders(staffLogin.body.data.accessToken))
      .send({ latitude: -34.602, longitude: -58.4, accuracy: 8, timestamp: new Date(new Date(crossingAt).getTime() + 30_000).toISOString() });

    expect(outside.status, JSON.stringify(outside.body)).toBe(201);
    expect(inside.status, JSON.stringify(inside.body)).toBe(201);
    expect(stillInside.status, JSON.stringify(stillInside.body)).toBe(201);
    expect(outsideAgain.status, JSON.stringify(outsideAgain.body)).toBe(201);
    const persisted = await db.query(
      `SELECT cv.id AS visit_id, cv.entered_at, cv.exited_at, gs.is_inside,
              (SELECT COUNT(*)::int FROM operational_events oe WHERE oe.event_id = cv.event_id AND oe.type = 'CHECKPOINT_REACHED' AND oe.checkpoint_id = cv.checkpoint_id AND oe.actor_staff_id = cv.staff_id) AS crossing_events
         FROM checkpoint_visits cv
         JOIN staff_geofence_status gs ON gs.staff_id = cv.staff_id AND gs.event_id = cv.event_id AND gs.checkpoint_id = cv.checkpoint_id
         JOIN staff s ON s.id = cv.staff_id AND s.user_id = $4
        WHERE cv.organization_id = $1 AND cv.event_id = $2 AND cv.checkpoint_id = $3`,
      [fixtures.paidEvent.organization_id, fixtures.paidEvent.id, 'local-checkpoint-x', fixtures.staffUser.id]
    );
    expect(persisted.rows).toHaveLength(1);
    expect(persisted.rows[0]).toMatchObject({ is_inside: false, crossing_events: 1 });
    expect(persisted.rows[0].exited_at).not.toBeNull();

    const adminLogin = await request(app).post('/api/auth/login').send({ email: fixtures.admin.email, password: fixtures.password });
    const latestLocations = await request(app)
      .get(`/api/events/${fixtures.paidEvent.id}/locations`)
      .set(authHeaders(adminLogin.body.data.accessToken));
    expect(latestLocations.status, JSON.stringify(latestLocations.body)).toBe(200);
    expect(latestLocations.body.data.locations).toEqual(expect.arrayContaining([
      expect.objectContaining({ full_name: 'Ale', is_online: true }),
    ]));
    const checkpointHistory = await request(app)
      .get(`/api/events/${fixtures.paidEvent.id}/settings/checkpoints`)
      .set(authHeaders(adminLogin.body.data.accessToken));
    expect(checkpointHistory.status, JSON.stringify(checkpointHistory.body)).toBe(200);
    expect(checkpointHistory.body.data.checkpoints[0].crossings).toEqual([
      expect.objectContaining({ staffName: 'Ale', crossingCount: 1 }),
    ]);
    const activity = await request(app)
      .get(`/api/events/${fixtures.paidEvent.id}/operations/timeline?type=CHECKPOINTS`)
      .set(authHeaders(adminLogin.body.data.accessToken));
    expect(activity.status, JSON.stringify(activity.body)).toBe(200);
    expect(activity.body.data.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: 'Checkpoint cruzado', message: 'Ale cruzó Checkpoint X' }),
    ]));
    const crossingIncident = await db.query(
      `SELECT id FROM incidents WHERE event_id = $1 AND title = 'Ale cruzó Checkpoint X' LIMIT 1`,
      [fixtures.paidEvent.id]
    );
    expect(crossingIncident.rows).toHaveLength(0);

    const reportedIncident = await request(app)
      .post(`/api/events/${fixtures.paidEvent.id}/incidents`)
      .set(authHeaders(adminLogin.body.data.accessToken))
      .send({ type: 'MEDICAL', severity: 'CRITICAL', title: 'Emergencia médica', description: 'Requiere intervención.' });
    expect(reportedIncident.status, JSON.stringify(reportedIncident.body)).toBe(201);
    const overview = await request(app)
      .get(`/api/events/${fixtures.paidEvent.id}/operations/overview`)
      .set(authHeaders(adminLogin.body.data.accessToken));
    expect(overview.status, JSON.stringify(overview.body)).toBe(200);
    expect(overview.body.data.incidents).toMatchObject({ open: 1, critical: 1 });
    expect(overview.body.data.alerts).toMatchObject({ open: 0, critical: 0 });
    expect(overview.body.data.recentActivity).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: 'Incidente reportado', message: expect.stringContaining('Emergencia médica') }),
    ]));
    const automaticAlerts = await request(app)
      .get(`/api/events/${fixtures.paidEvent.id}/operations/alerts?excludeSourceType=incident`)
      .set(authHeaders(adminLogin.body.data.accessToken));
    expect(automaticAlerts.status, JSON.stringify(automaticAlerts.body)).toBe(200);
    expect(automaticAlerts.body.data.items).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceType: 'incident' }),
    ]));
  });
});
