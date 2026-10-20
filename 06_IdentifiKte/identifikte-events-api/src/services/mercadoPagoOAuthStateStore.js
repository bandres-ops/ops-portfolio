const crypto = require('crypto');
const { redisClient, USE_REDIS } = require('../config/redis');

const OAUTH_STATE_TTL_SECONDS = 10 * 60;
const OAUTH_STATE_PREFIX = 'oauth:mercadopago:state:';
const OAUTH_RESULT_PREFIX = 'oauth:mercadopago:result:';

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const hashState = hash;
const stateKey = (state) => `${OAUTH_STATE_PREFIX}${hashState(state)}`;
const resultKey = (state) => `${OAUTH_RESULT_PREFIX}${hashState(state)}`;

const assertRedisAvailable = () => {
  if (!USE_REDIS || !redisClient.isReady) {
    const error = new Error('OAuth state store unavailable');
    error.code = 'OAUTH_STATE_STORE_UNAVAILABLE';
    error.statusCode = 503;
    throw error;
  }
};

const createOAuthState = async ({ organizationId, userId, sessionFamilyId }) => {
  assertRedisAvailable();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const state = crypto.randomBytes(32).toString('base64url');
    const payload = JSON.stringify({
      organizationId: String(organizationId || ''),
      userId: String(userId || ''),
      sessionFamilyId: String(sessionFamilyId || ''),
      status: 'pending',
    });
    const stored = await redisClient.set(stateKey(state), payload, { EX: OAUTH_STATE_TTL_SECONDS, NX: true });
    if (stored === 'OK') return state;
  }

  const error = new Error('Unable to create unique OAuth state');
  error.code = 'OAUTH_STATE_CREATION_FAILED';
  error.statusCode = 503;
  throw error;
};

// Claim is atomic: only one request can begin exchanging a code. A completed
// result is retained briefly so browser/provider retries return success without
// reusing the authorization code or writing credentials a second time.
const CLAIM_STATE_SCRIPT = `
local function matches(payload)
  return payload.organizationId == ARGV[1]
    and payload.userId == ARGV[2]
    and payload.sessionFamilyId == ARGV[3]
end

local value = redis.call('GET', KEYS[1])
if value then
  local payload = cjson.decode(value)
  if not matches(payload) then return cjson.encode({status='invalid'}) end
  if payload.status == 'pending' then
    payload.status = 'processing'
    payload.codeHash = ARGV[4]
    redis.call('SET', KEYS[1], cjson.encode(payload), 'EX', ARGV[5], 'XX')
    return cjson.encode({status='claimed'})
  end
  if payload.codeHash ~= ARGV[4] then return cjson.encode({status='invalid'}) end
  if payload.status == 'processing' then return cjson.encode({status='processing'}) end
  return cjson.encode({status='invalid'})
end

local completed = redis.call('GET', KEYS[2])
if completed then
  local payload = cjson.decode(completed)
  if matches(payload) and payload.codeHash == ARGV[4] and payload.status == 'completed' then
    return cjson.encode({status='completed'})
  end
end
return cjson.encode({status='invalid'})
`;

const COMPLETE_STATE_SCRIPT = `
local value = redis.call('GET', KEYS[1])
if not value then
  local completed = redis.call('GET', KEYS[2])
  if not completed then return 0 end
  local payload = cjson.decode(completed)
  if payload.organizationId == ARGV[1]
    and payload.userId == ARGV[2]
    and payload.sessionFamilyId == ARGV[3]
    and payload.codeHash == ARGV[4]
    and payload.status == 'completed' then return 1 end
  return 0
end

local payload = cjson.decode(value)
if payload.organizationId ~= ARGV[1]
  or payload.userId ~= ARGV[2]
  or payload.sessionFamilyId ~= ARGV[3]
  or payload.codeHash ~= ARGV[4]
  or payload.status ~= 'processing' then return 0 end

payload.status = 'completed'
redis.call('SET', KEYS[2], cjson.encode(payload), 'EX', ARGV[5])
redis.call('DEL', KEYS[1])
return 1
`;

const parseClaimResult = (value) => {
  if (!value) return { status: 'invalid' };
  try { return JSON.parse(value); } catch { return { status: 'invalid' }; }
};

const claimOAuthState = async ({ state, organizationId, userId, sessionFamilyId, code }) => {
  if (!state || typeof state !== 'string' || state.length > 512
      || !code || typeof code !== 'string' || code.length > 4096) return { status: 'invalid' };
  assertRedisAvailable();

  const result = await redisClient.eval(CLAIM_STATE_SCRIPT, {
    keys: [stateKey(state), resultKey(state)],
    arguments: [
      String(organizationId || ''),
      String(userId || ''),
      String(sessionFamilyId || ''),
      hash(code),
      String(OAUTH_STATE_TTL_SECONDS),
    ],
  });
  return parseClaimResult(result);
};

const completeOAuthState = async ({ state, organizationId, userId, sessionFamilyId, code }) => {
  if (!state || typeof state !== 'string' || !code || typeof code !== 'string') return false;
  assertRedisAvailable();
  const result = await redisClient.eval(COMPLETE_STATE_SCRIPT, {
    keys: [stateKey(state), resultKey(state)],
    arguments: [
      String(organizationId || ''),
      String(userId || ''),
      String(sessionFamilyId || ''),
      hash(code),
      String(OAUTH_STATE_TTL_SECONDS),
    ],
  });
  return Number(result) === 1;
};

module.exports = {
  OAUTH_STATE_TTL_SECONDS,
  createOAuthState,
  claimOAuthState,
  completeOAuthState,
  hashState,
  stateKey,
  resultKey,
};
