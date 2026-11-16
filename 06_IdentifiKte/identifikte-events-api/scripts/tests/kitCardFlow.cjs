// Run with node --test scripts/tests/kitCardFlow.cjs.
// PGlite must be installed separately; IDK_TEST_PGLITE_MODULE can point to its CJS entry.
// All SQL runs in a fresh, in-memory PostgreSQL engine. No DATABASE_URL is used.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { PGlite } = require(process.env.IDK_TEST_PGLITE_MODULE || '@electric-sql/pglite');
const root = path.resolve(__dirname, '../..');
let pg;
const audit = [];
const cache = new Map();
class AppError extends Error { constructor(message, statusCode, code) { super(message); this.statusCode = statusCode; this.code = code; } }
const adapt = (connection) => ({ query: async (sql, values) => { const r = await connection.query(sql, values); return { ...r, rowCount: r.affectedRows || r.rows.length }; } });
let client;
const db = {
  pool: { query: (...args) => client.query(...args) },
  withTransaction: (fn) => pg.transaction((tx) => fn(adapt(tx))),
  withTenantTransaction: (_org, fn) => pg.transaction((tx) => fn(adapt(tx))),
};
const realModules = new Set(['participantProfileNameService', 'kitPickupService', 'importCardProfiles', 'registrationParticipantService', 'participantIdentityService', 'participantCredentialService', 'participantCardService', 'cardDataService', 'qrCrypto', 'scannerQrParser', 'adminController', 'registrationProfileLinkController', 'attendanceControlController', 'kitPickupController']);
function load(file) {
  const filename = path.resolve(root, 'src', file);
  if (cache.has(filename)) return cache.get(filename).exports;
  const module = { exports: {} }; cache.set(filename, module);
  const localRequire = (name) => {
    if (name.includes('/shared/') && name.endsWith('.cjs')) return require(path.resolve(path.dirname(filename), name));
    if (name === 'crypto') return crypto;
    if (name.endsWith('/errorHandler')) return { AppError };
    if (name.endsWith('/database')) return db;
    if (name.endsWith('/logger')) return { logger: { info() {}, warn() {}, error() {} } };
    if (name.endsWith('/requestSchemas')) return { registrationSortFields: [] };
    if (name.endsWith('/auditLogger')) return { recordAuditLog: async (entry) => audit.push(entry), getRequestIp: () => null, getRequestUserAgent: () => null };
    if (realModules.has(path.basename(name))) return load(path.relative(path.join(root, 'src'), path.resolve(path.dirname(filename), name + '.js')));
    // Unrelated controller dependencies are not exercised by these tests.
    return {};
  };
  const wrapper = vm.runInThisContext('(function(require,module,exports){' + fs.readFileSync(filename, 'utf8') + '\n})', { filename });
  wrapper(localRequire, module, module.exports);
  return module.exports;
}
const cards = load('services/participantCardService.js');
const credentials = load('services/participantCredentialService.js');
const kits = load('services/kitPickupService.js');
const identity = load('services/registrationParticipantService.js');
const qr = load('services/qrCrypto.js');
const admin = load('controllers/adminController.js');
const links = load('controllers/registrationProfileLinkController.js');
const attendance = load('controllers/attendanceControlController.js');
const imports = load('services/importCardProfiles.js');

before(async () => {
  pg = new PGlite(); client = adapt(pg);
  await pg.exec(`
    CREATE TABLE organizations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text DEFAULT 'Organization',branding jsonb DEFAULT '{}',updated_at timestamptz DEFAULT NOW());
    CREATE TABLE users(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
    CREATE TABLE participant_identities(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),created_in_organization_id uuid,attendee_id uuid);
    CREATE TABLE organization_participant_profiles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES organizations(id),participant_identity_id uuid NOT NULL REFERENCES participant_identities(id),full_name text,email text,phone text,created_at timestamptz DEFAULT NOW(),updated_at timestamptz DEFAULT NOW(),UNIQUE(id,organization_id),UNIQUE(organization_id,participant_identity_id));
    CREATE TABLE events_base(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES organizations(id),name text DEFAULT 'Event',deleted_at timestamptz,settings jsonb DEFAULT '{}');
    CREATE VIEW events AS SELECT * FROM events_base;
    CREATE TABLE registrations_base(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL,event_id uuid NOT NULL REFERENCES events_base(id),participant_profile_id uuid,full_name text DEFAULT 'Participant',additional_data jsonb DEFAULT '{}',payment_status text DEFAULT 'paid',ticket_type text DEFAULT 'General',qr_code text,checked_in boolean DEFAULT false,checked_in_at timestamptz,deleted_at timestamptz,created_at timestamptz DEFAULT NOW(),updated_at timestamptz DEFAULT NOW());
    CREATE VIEW registrations AS SELECT * FROM registrations_base;
    CREATE TABLE scans(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_id uuid,staff_id uuid,registration_id uuid,scanned_at timestamptz,client_scan_id uuid);
  `);
  for (const migration of ['0117_participant_credentials', '0118_event_attendance_controls', '0120_participant_cards_v1', '0132_registration_kit_pickups', '0133_card_personal_data']) {
    await pg.exec(fs.readFileSync(path.join(root, 'db/migrations', migration, 'up.sql'), 'utf8'));
  }
});
after(async () => { await pg?.close(); });
const transaction = (fn) => pg.transaction((tx) => fn(adapt(tx)));
async function fixture() {
  const organizationId = (await client.query('INSERT INTO organizations DEFAULT VALUES RETURNING id')).rows[0].id;
  const actor = { id: (await client.query('INSERT INTO users DEFAULT VALUES RETURNING id')).rows[0].id, role: 'admin', organizationId };
  const profile = await transaction((c) => identity.resolveRegistrationParticipant({ client: c, organizationId, fullName: 'Participant', email: 'same@example.test' }));
  const eventId = (await client.query('INSERT INTO events_base(organization_id,settings) VALUES($1,$2) RETURNING id', [organizationId, { qr_secret: 'test-secret' }])).rows[0].id;
  const registrationId = (await client.query('INSERT INTO registrations_base(organization_id,event_id,participant_profile_id) VALUES($1,$2,$3) RETURNING id', [organizationId, eventId, profile.id])).rows[0].id;
  const code = qr.generateQrPayload(eventId, registrationId, 'test-secret');
  await client.query('UPDATE registrations_base SET qr_code=$1 WHERE id=$2', [code, registrationId]);
  const card = await transaction((c) => cards.issueCard({ client: c, organizationId, profileId: profile.id, actor, req: {} }));
  return { organizationId, actor, profile, eventId, registrationId, code, card };
}
const pickup = (f, overrides = {}) => transaction((c) => kits.pickupKit({ client: c, organizationId: f.organizationId, eventId: f.eventId, code: f.code, cardCode: f.card.qrPayload, actorId: f.actor.id, ...overrides }));
async function controller(method, f, body, params = {}) {
  let data; let error;
  await method({ body, params: { eventId: f.eventId, regId: f.registrationId, ...params }, user: f.actor, eventAccess: { organizationId: f.organizationId, staffId: f.actor.id }, app: { get: () => null } }, { json: (value) => { data = value; } }, (value) => { error = value; });
  if (error) throw error;
  return data.data;
}
test('email QR delivers a matching kit once without registering entry', async () => {
  const f = await fixture();
  assert.equal((await pickup(f)).status, 'delivered');
  const state = (await client.query('SELECT checked_in FROM registrations_base WHERE id=$1', [f.registrationId])).rows[0];
  assert.equal(state.checked_in, false);
  assert.equal((await client.query('SELECT operational_status FROM participant_cards WHERE id=$1', [f.card.card.id])).rows[0].operational_status, 'DELIVERED');
  await assert.rejects(pickup(f), { code: 'KIT_ALREADY_DELIVERED' });
  assert.equal((await client.query('SELECT count(*)::int AS n FROM registration_kit_pickups WHERE registration_id=$1', [f.registrationId])).rows[0].n, 1);
});
test('wrong participant card does not deliver either kit or card', async () => {
  const f = await fixture();
  const other = await transaction((c) => identity.resolveRegistrationParticipant({ client: c, organizationId: f.organizationId, fullName: 'Other' }));
  const card = await transaction((c) => cards.issueCard({ client: c, organizationId: f.organizationId, profileId: other.id, actor: f.actor, req: {} }));
  await assert.rejects(pickup(f, { cardCode: card.qrPayload }), { code: 'KIT_CARD_PARTICIPANT_MISMATCH' });
  assert.equal((await client.query('SELECT count(*)::int AS n FROM registration_kit_pickups WHERE registration_id=$1', [f.registrationId])).rows[0].n, 0);
});
test('unpaid, refunded, cancelled and charged-back registrations cannot collect a kit', async () => {
  const f = await fixture();
  for (const status of ['pending', 'refunded', 'cancelled', 'charged_back']) {
    await client.query('UPDATE registrations_base SET payment_status=$1 WHERE id=$2', [status, f.registrationId]);
    await assert.rejects(pickup(f), { code: 'KIT_REGISTRATION_UNPAID' });
  }
});
test('stale, forged, wrong-event QR and revoked cards cannot deliver a kit', async () => {
  const f = await fixture(); const other = await fixture();
  await assert.rejects(pickup(f, { code: other.code }), { code: 'INVALID_KIT_QR' });
  await assert.rejects(pickup(f, { code: f.code.slice(0, -2) + 'xx' }), { code: 'INVALID_KIT_QR' });
  const rotated = qr.generateQrPayload(f.eventId, f.registrationId, 'test-secret', 2);
  await client.query('UPDATE registrations_base SET qr_code=$1 WHERE id=$2', [rotated, f.registrationId]);
  await assert.rejects(pickup(f), { code: 'INVALID_KIT_QR' });
  await transaction((c) => credentials.revokeCredential({ client: c, organizationId: f.organizationId, credentialId: f.card.credential.id, actor: f.actor, req: {} }));
  await assert.rejects(pickup(f, { code: rotated }), { code: 'KIT_ACTIVE_CARD_REQUIRED' });
});
test('one permanent card identifies the same participant in two paid events', async () => {
  const f = await fixture(); await pickup(f);
  assert.equal((await controller(admin.scanRegistration, f, { code: f.card.qrPayload })).status, 'valid');
  const continued = await transaction((c) => identity.resolveRegistrationParticipant({ client: c, organizationId: f.organizationId, fullName: 'Submitted alias', participantCredential: f.card.qrPayload }));
  assert.equal(continued.id, f.profile.id);
  const eventId = (await client.query('INSERT INTO events_base(organization_id) VALUES($1) RETURNING id', [f.organizationId])).rows[0].id;
  await client.query('INSERT INTO registrations_base(organization_id,event_id,participant_profile_id) VALUES($1,$2,$3)', [f.organizationId, eventId, continued.id]);
  assert.equal((await controller(admin.scanRegistration, { ...f, eventId }, { code: f.card.qrPayload })).status, 'valid');
  assert.equal((await client.query('SELECT count(*)::int AS n FROM scans WHERE event_id=ANY($1::uuid[])', [[f.eventId, eventId]])).rows[0].n, 2);
});
test('a valid card denies entry to unregistered and unpaid events, including refunded retry', async () => {
  const f = await fixture();
  for (const status of ['pending', 'refunded', 'cancelled', 'charged_back']) {
    await client.query('UPDATE registrations_base SET payment_status=$1 WHERE id=$2', [status, f.registrationId]);
    assert.equal((await controller(admin.scanRegistration, f, { code: f.card.qrPayload })).status, 'unpaid');
  }
  await client.query('UPDATE registrations_base SET participant_profile_id=NULL,payment_status=\'paid\' WHERE id=$1', [f.registrationId]);
  assert.equal((await controller(admin.scanRegistration, f, { code: f.card.qrPayload })).status, 'no_registration');
  await client.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [f.profile.id, f.registrationId]);
  const clientScanId = crypto.randomUUID();
  assert.equal((await controller(admin.scanRegistration, f, { code: f.card.qrPayload, clientScanId })).status, 'valid');
  await client.query('UPDATE registrations_base SET payment_status=\'refunded\' WHERE id=$1', [f.registrationId]);
  assert.equal((await controller(admin.scanRegistration, f, { code: f.card.qrPayload, clientScanId })).status, 'unpaid');
});
test('emailed QR cannot record entry or attendance', async () => {
  const f = await fixture();
  assert.equal((await controller(admin.scanRegistration, f, { code: f.code })).status, 'kit_only');
  assert.equal((await controller(attendance.scanControl, f, { code: f.code }, { controlId: crypto.randomUUID() })).status, 'kit_only');
  assert.equal((await client.query('SELECT checked_in FROM registrations_base WHERE id=$1', [f.registrationId])).rows[0].checked_in, false);
});
test('replacement revokes old QR and retains identity, registrations, kit receipt and check-in history', async () => {
  const f = await fixture(); await pickup(f);
  await controller(admin.scanRegistration, f, { code: f.card.qrPayload });
  const replaced = await transaction((c) => cards.replaceCard({ client: c, organizationId: f.organizationId, profileId: f.profile.id, actor: f.actor, req: {}, reason: 'Lost card' }));
  assert.notEqual(replaced.qrPayload, f.card.qrPayload);
  assert.equal(replaced.card.id, f.card.card.id);
  assert.equal((await controller(admin.scanRegistration, f, { code: f.card.qrPayload })).status, 'invalid');
  assert.equal((await controller(admin.scanRegistration, f, { code: replaced.qrPayload })).status, 'already_used');
  const state = (await client.query('SELECT participant_profile_id,checked_in FROM registrations_base WHERE id=$1', [f.registrationId])).rows[0];
  assert.equal(state.participant_profile_id, f.profile.id); assert.equal(state.checked_in, true);
  const history = (await client.query('SELECT credential_id FROM registration_kit_pickups WHERE registration_id=$1', [f.registrationId])).rows[0];
  assert.equal(history.credential_id, f.card.credential.id);
  assert.equal((await client.query('SELECT count(*)::int AS n FROM participant_credentials WHERE participant_profile_id=$1', [f.profile.id])).rows[0].n, 2);
});
test('revocation and cancellation retain identity and registrations but invalidate the card', async () => {
  const f = await fixture(); await pickup(f);
  await transaction((c) => cards.cancelCard({ client: c, organizationId: f.organizationId, profileId: f.profile.id, actor: f.actor, req: {} }));
  assert.equal((await controller(admin.scanRegistration, f, { code: f.card.qrPayload })).status, 'invalid');
  assert.equal((await client.query('SELECT participant_profile_id FROM registrations_base WHERE id=$1', [f.registrationId])).rows[0].participant_profile_id, f.profile.id);
  assert.equal((await client.query('SELECT count(*)::int AS n FROM organization_participant_profiles WHERE id=$1', [f.profile.id])).rows[0].n, 1);
});
test('identity is never reused by email alone or across tenants', async () => {
  const f = await fixture(); const other = await fixture();
  const unverified = await transaction((c) => identity.resolveRegistrationParticipant({ client: c, organizationId: f.organizationId, fullName: 'Someone else', email: 'same@example.test' }));
  assert.notEqual(unverified.id, f.profile.id);
  await assert.rejects(transaction((c) => identity.resolveRegistrationParticipant({ client: c, organizationId: other.organizationId, fullName: 'Name', participantCredential: f.card.qrPayload })), { code: 'INVALID_PARTICIPANT_CARD' });
  await assert.rejects(transaction((c) => identity.resolveRegistrationParticipant({ client: c, organizationId: f.organizationId, participantProfileId: f.profile.id })), { code: 'FORBIDDEN' });
});
test('explicit admin selection reuses the profile and rejects foreign profiles', async () => {
  const f = await fixture(); const other = await fixture();
  const profile = await transaction((c) => identity.resolveRegistrationParticipant({ client: c, organizationId: f.organizationId, participantProfileId: f.profile.id, allowProfileSelection: true }));
  assert.equal(profile.id, f.profile.id);
  await assert.rejects(transaction((c) => identity.resolveRegistrationParticipant({ client: c, organizationId: f.organizationId, participantProfileId: other.profile.id, allowProfileSelection: true })), { code: 'PARTICIPANT_PROFILE_NOT_FOUND' });
});
test('kit receipt is immutable and references the same tenant and participant as the handed card', async () => {
  const f = await fixture(); await pickup(f);
  await assert.rejects(client.query('DELETE FROM registration_kit_pickups WHERE registration_id=$1', [f.registrationId]), /append-only/);
  const other = await fixture();
  await assert.rejects(client.query('INSERT INTO registration_kit_pickups(organization_id,event_id,registration_id,participant_profile_id,card_id,credential_id,delivered_by) VALUES($1,$2,$3,$4,$5,$6,$7)', [other.organizationId, other.eventId, other.registrationId, other.profile.id, f.card.card.id, f.card.credential.id, other.actor.id]), /foreign key/);
});
test('admin can correct an unused duplicate without deleting either identity, with an audit trail', async () => {
  const f = await fixture();
  const duplicate = await transaction((c) => identity.resolveRegistrationParticipant({ client: c, organizationId: f.organizationId, fullName: 'Duplicate' }));
  await client.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [duplicate.id, f.registrationId]);
  await assert.rejects(controller(links.linkRegistrationProfile, f, { participantProfileId: f.profile.id }), { code: 'REGISTRATION_PROFILE_ALREADY_LINKED' });
  const response = await controller(links.linkRegistrationProfile, f, { participantProfileId: f.profile.id, previousProfileId: duplicate.id, reason: 'Confirmed participant card' });
  assert.equal(response.participantProfileId, f.profile.id);
  assert.equal((await client.query('SELECT count(*)::int AS n FROM organization_participant_profiles WHERE id=ANY($1::uuid[])', [[f.profile.id, duplicate.id]])).rows[0].n, 2);
  assert.equal(audit.at(-1).details.previous_participant_profile_id, duplicate.id);
});
test('admin cannot relink an identity after kit delivery or credential history', async () => {
  const f = await fixture(); await pickup(f);
  const duplicate = await transaction((c) => identity.resolveRegistrationParticipant({ client: c, organizationId: f.organizationId, fullName: 'Another' }));
  await assert.rejects(controller(links.linkRegistrationProfile, f, { participantProfileId: duplicate.id, previousProfileId: f.profile.id, reason: 'Attempt relink' }), { code: 'REGISTRATION_IDENTITY_HAS_HISTORY' });
});
test('retrying a kit delivery concurrently creates one receipt', async () => {
  const f = await fixture();
  const results = await Promise.allSettled([pickup(f), pickup(f)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(results.find((r) => r.status === 'rejected').reason.code, 'KIT_ALREADY_DELIVERED');
  assert.equal((await client.query('SELECT count(*)::int AS n FROM registration_kit_pickups WHERE registration_id=$1', [f.registrationId])).rows[0].n, 1);
});
test('a failure when recording card handover rolls back the kit receipt', async () => {
  const f = await fixture();
  await assert.rejects(transaction((c) => kits.pickupKit({ client: { query: (sql, values) => {
    if (sql.startsWith('UPDATE participant_cards')) throw new Error('Simulated storage failure');
    return c.query(sql, values);
  } }, organizationId: f.organizationId, eventId: f.eventId, code: f.code, cardCode: f.card.qrPayload, actorId: f.actor.id })), /Simulated storage failure/);
  assert.equal((await client.query('SELECT count(*)::int AS n FROM registration_kit_pickups WHERE registration_id=$1', [f.registrationId])).rows[0].n, 0);
  assert.equal((await client.query('SELECT operational_status FROM participant_cards WHERE id=$1', [f.card.card.id])).rows[0].operational_status, 'ISSUED');
});
test('administrative imports reuse the selected card profile even after revocation', async () => {
  const f = await fixture(); const other = await fixture();
  const number = imports.normalizeCardNumber(f.card.card.card_number);
  assert.equal(imports.normalizeCardNumber('000012'), '12');
  assert.throws(() => imports.normalizeCardNumber('1 OR 1=1'), { code: 'IMPORT_INVALID_CARD_NUMBER' });
  assert.throws(() => imports.normalizeCardNumber('9223372036854775808'), { code: 'IMPORT_INVALID_CARD_NUMBER' });
  await transaction((c) => credentials.revokeCredential({ client: c, organizationId: f.organizationId, credentialId: f.card.credential.id, actor: f.actor, req: {} }));
  const profiles = await imports.resolveImportCardProfiles({ client, organizationId: f.organizationId, cardNumbers: [number] });
  assert.equal(profiles.get(number), f.profile.id);
  await assert.rejects(imports.resolveImportCardProfiles({ client, organizationId: other.organizationId, cardNumbers: ['99999999'] }), { code: 'IMPORT_CARD_NOT_FOUND' });
});
test('tenant row policies hide another organization kit receipt and reject foreign inserts', async () => {
  const f = await fixture(); await pickup(f); const other = await fixture();
  await pg.exec('CREATE ROLE kit_flow_reader; GRANT SELECT,INSERT ON registration_kit_pickups TO kit_flow_reader; SET ROLE kit_flow_reader;');
  try {
    await client.query("SELECT set_config('app.current_org_id',$1,false)", [other.organizationId]);
    assert.equal((await client.query('SELECT count(*)::int AS n FROM registration_kit_pickups WHERE registration_id=$1', [f.registrationId])).rows[0].n, 0);
    await assert.rejects(client.query('INSERT INTO registration_kit_pickups(organization_id,event_id,registration_id,participant_profile_id,card_id,credential_id,delivered_by) VALUES($1,$2,$3,$4,$5,$6,$7)', [f.organizationId, f.eventId, f.registrationId, f.profile.id, f.card.card.id, f.card.credential.id, f.actor.id]), /row-level security/);
  } finally { await pg.exec('RESET ROLE'); }
});
test('cached emailed QRs cannot authorize entry without a server check', async () => {
  const file = path.resolve(root, '../identifikte-admin/src/services/offlineScannerStore.js');
  const source = fs.readFileSync(file, 'utf8').replace(/^import .*;\r?\n/gm, '').replace(/export const /g, 'const ');
  const module = { exports: {} };
  vm.runInNewContext(source + '\nmodule.exports={validateOfflineScan};', { module, Map, Capacitor: { isNativePlatform: () => true }, SQLiteConnection: class { constructor() { throw new Error('Must not use cached authorization'); } } });
  for (const code of ['idk:v1:cached-code', 'idk:v2:cached-code', 'idk:p1:' + 'a'.repeat(64)]) {
    assert.equal((await module.exports.validateOfflineScan({}, code)).status, 'connection_required');
  }
});
test('request validation retains card continuity fields and rejects extra kit fields', () => {
  const zod = require(process.env.IDK_TEST_ZOD_MODULE || 'zod');
  const evaluate = (file) => {
    const module = { exports: {} };
    vm.runInThisContext('(function(require,module,exports){' + fs.readFileSync(path.join(root, file), 'utf8') + '\n})')(() => zod, module, module.exports);
    return module.exports;
  };
  const schemas = evaluate('src/validation/requestSchemas.js');
  const kitSchemas = evaluate('src/validation/kitPickupSchemas.js');
  const token = 'identifikte:idk:p1:' + 'a'.repeat(64);
  const publicInput = { full_name: 'Participant', email: 'person@example.test', phone: '+541100000000', participant_credential: token };
  assert.equal(schemas.createPublicRegistrationValidation.body.parse(publicInput).participant_credential, token);
  const manual = { fullName: 'Participant', email: 'person@example.test', classification: 'PAID_MANUAL', paymentMethod: 'cash', reason: 'OTRO', amount: 10, additionalData: { document_number: '123' }, participantProfileId: crypto.randomUUID() };
  assert.equal(schemas.createManualRegistrationValidation.body.parse(manual).participantProfileId, manual.participantProfileId);
  assert.equal(kitSchemas.deliverValidation.body.safeParse({ code: 'qr', cardCode: token }).success, true);
  assert.equal(kitSchemas.deliverValidation.body.safeParse({ code: 'qr' }).success, false);
  assert.equal(kitSchemas.deliverValidation.body.safeParse({ code: 'qr', cardCode: token, organizationId: crypto.randomUUID() }).success, false);
});

test('PDF download and confirmed physical print persist separately and reset for replacement credentials', async () => {
  const f = await fixture();
  const args = { organizationId: f.organizationId, profileId: f.profile.id, actor: f.actor };
  const list = () => transaction(c => cards.getParticipants({ client: c, organizationId: f.organizationId }));
  assert.equal((await list()).participants[0].pdf_downloaded_at, null);
  // Legacy PRINTED entries meant only that the browser print dialog was opened.
  await client.query(`INSERT INTO participant_card_history(card_id,organization_id,action,actor_id) VALUES($1,$2,'PRINTED',$3)`, [f.card.card.id, f.organizationId, f.actor.id]);
  assert.equal((await list()).participants[0].physically_printed_at, null);
  const downloadSource = fs.readFileSync(path.join(root, 'src/services/cardPrintJobService.js'), 'utf8');
  const downloadHistorySql = downloadSource.match(/`(INSERT INTO participant_card_history\(card_id,organization_id,action,actor_id,metadata\)[\s\S]*?)`/)[1];
  await client.query(downloadHistorySql, [f.card.card.id, f.organizationId, f.actor.id, JSON.stringify({ stage: 'PDF_DOWNLOADED', credential_id: f.card.credential.id }), f.card.credential.id]);
  assert.ok((await list()).participants[0].pdf_downloaded_at);
  assert.equal((await list()).participants[0].physically_printed_at, null);
  await transaction(c => cards.recordPrinted({ ...args, client: c }));
  await transaction(c => cards.recordPrinted({ ...args, client: c }));
  const detail = await transaction(c => cards.getParticipant({ ...args, client: c }));
  assert.ok(detail.card.pdf_downloaded_at);
  assert.ok(detail.card.physically_printed_at);
  assert.equal(detail.history.filter(h => h.metadata.stage === 'PHYSICALLY_PRINTED').length, 1);
  await transaction(c => cards.replaceCard({ ...args, client: c, req: {} }));
  const renewed = (await list()).participants[0];
  assert.equal(renewed.pdf_downloaded_at, null);
  assert.equal(renewed.physically_printed_at, null);
});

test('card data comes from linked forms, admin corrections win, and QR identity is unchanged', async () => {
  const f = await fixture();
  await client.query('UPDATE registrations_base SET additional_data=$1 WHERE id=$2', [JSON.stringify({ document_number: '12345678', emergency_contact_name: 'Contacto real', emergency_contact_phone: '555-0123', medical_condition: 'must not reach card' }), f.registrationId]);
  const cardData = load('services/cardDataService.js');
  let detail = await transaction(c => cards.getParticipant({ client: c, organizationId: f.organizationId, profileId: f.profile.id }));
  assert.equal(detail.participant.document_number, '12345678');
  assert.equal(detail.participant.emergency_contact_name, 'Contacto real');
  assert.equal(detail.participant.medical_condition, undefined);
  await transaction(c => cards.recordPrinted({ client: c, organizationId: f.organizationId, profileId: f.profile.id, actor: f.actor }));
  await transaction(c => cardData.updatePersonalData({ client: c, organizationId: f.organizationId, profileId: f.profile.id, actor: f.actor, input: { document_number: '87654321', credential_role: 'VOLUNTARIO' } }));
  detail = await transaction(c => cards.getParticipant({ client: c, organizationId: f.organizationId, profileId: f.profile.id }));
  assert.equal(detail.participant.document_number, '87654321');
  assert.equal(detail.participant.emergency_contact_name, 'Contacto real');
  assert.equal(detail.participant.credential_role, 'VOLUNTARIO');
  assert.equal(detail.card.physically_printed_at, null); // prior print used old personal data
  assert.equal(detail.card.id, f.card.card.id);
  assert.equal(detail.activeCredential.id, f.card.credential.id);
  const foreign = await fixture();
  await assert.rejects(transaction(c => cardData.updatePersonalData({ client: c, organizationId: foreign.organizationId, profileId: f.profile.id, actor: foreign.actor, input: { document_number: 'wrong' } })), error => error.code === 'PARTICIPANT_PROFILE_NOT_FOUND');
  await client.query(`UPDATE organizations SET branding='{"logo_url":"keep-logo"}'::jsonb WHERE id=$1`, [f.organizationId]);
  await transaction(c => cardData.updateSettings({ client: c, organizationId: f.organizationId, actor: f.actor, input: { contact_email: 'org@example.test', contact_phone: '555', default_role: 'PARTICIPANTE', show_document: true, show_emergency: true, useful_phones: [{ label: 'Ayuda', number: '123' }] } }));
  assert.equal((await client.query('SELECT branding FROM organizations WHERE id=$1', [f.organizationId])).rows[0].branding.logo_url, 'keep-logo');
  assert.equal((await transaction(c => cardData.getSettings({ client: c, organizationId: f.organizationId }))).contact_email, 'org@example.test');
});

test('participant event filtering is tenant-scoped, excludes deleted registrations and keeps counts in sync', async () => {
  const f = await fixture(); const another = await fixture();
  const result = await transaction(c => cards.getParticipants({ client: c, organizationId: f.organizationId, eventId: f.eventId }));
  assert.equal(result.total, 1); assert.equal(result.participants[0].id, f.profile.id);
  assert.equal(result.unlinkedRegistrations, 0);
  await client.query('INSERT INTO registrations_base(organization_id,event_id) VALUES($1,$2)', [f.organizationId, f.eventId]);
  const legacy = await transaction(c => cards.getParticipants({ client: c, organizationId: f.organizationId, eventId: f.eventId }));
  assert.equal(legacy.unlinkedRegistrations, 1); assert.equal(legacy.total, 1);
  const list = await transaction(c => cards.getParticipantEvents({ client: c, organizationId: f.organizationId }));
  assert.deepEqual(list.events.map(e => e.id), [f.eventId]);
  await assert.rejects(transaction(c => cards.getParticipants({ client: c, organizationId: f.organizationId, eventId: another.eventId })), error => error.code === 'PARTICIPANT_EVENT_NOT_FOUND');
  await client.query('UPDATE registrations_base SET deleted_at=NOW() WHERE id=$1', [f.registrationId]);
  const empty = await transaction(c => cards.getParticipants({ client: c, organizationId: f.organizationId, eventId: f.eventId }));
  assert.equal(empty.total, 0); assert.equal(empty.participants.length, 0);
});


test('registration name corrections stay on their own profile and preserve credentials', async () => {
  const f = await fixture(); const other = await fixture();
  const names = load('services/participantProfileNameService.js');
  const data = load('services/cardDataService.js');
  await client.query("UPDATE registrations_base SET full_name='Maria Lourdes Baldo' WHERE id=$1", [f.registrationId]);
  await assert.rejects(transaction(c => data.loadPersonalData({ client:c, organizationId:f.organizationId, profiles:[f.profile], requireConsistentName:true })), e => e.code === 'CARD_PRINT_PARTICIPANT_NAME_MISMATCH');
  await transaction(c => names.syncRegistrationProfileNames({ client:c, organizationId:f.organizationId, profileIds:[f.profile.id,other.profile.id] }));
  let detail = await transaction(c => cards.getParticipant({ client:c, organizationId:f.organizationId, profileId:f.profile.id }));
  assert.equal(detail.participant.full_name, 'Maria Lourdes Baldo');
  assert.equal(detail.activeCredential.id, f.card.credential.id);
  assert.equal((await client.query('SELECT participant_identity_id FROM organization_participant_profiles WHERE id=$1',[f.profile.id])).rows[0].participant_identity_id, f.profile.participant_identity_id);
  assert.equal((await client.query('SELECT full_name FROM organization_participant_profiles WHERE id=$1',[other.profile.id])).rows[0].full_name,'Participant');
  await transaction(c => data.updatePersonalData({ client:c, organizationId:f.organizationId, profileId:f.profile.id, actor:f.actor, input:{full_name:'María Lourdes Baldo'} }));
  await transaction(c => names.syncRegistrationProfileNames({ client:c, organizationId:f.organizationId, profileIds:[f.profile.id] }));
  detail = await transaction(c => cards.getParticipant({ client:c, organizationId:f.organizationId, profileId:f.profile.id }));
  assert.equal(detail.participant.full_name, 'María Lourdes Baldo');
  await transaction(c => data.loadPersonalData({client:c,organizationId:f.organizationId,profiles:[detail.participant],requireConsistentName:true}));
  await client.query("INSERT INTO registrations_base(organization_id,event_id,participant_profile_id,full_name) VALUES($1,$2,$3,'Otra persona')",[other.organizationId,other.eventId,other.profile.id]);
  await transaction(c => names.syncRegistrationProfileNames({client:c,organizationId:other.organizationId,profileIds:[other.profile.id]}));
  assert.equal((await client.query('SELECT full_name FROM organization_participant_profiles WHERE id=$1',[other.profile.id])).rows[0].full_name,'Participant');
});
