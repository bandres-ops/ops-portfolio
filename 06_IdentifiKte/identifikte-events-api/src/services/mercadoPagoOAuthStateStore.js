const crypto = require('crypto');
const { redisClient, USE_REDIS } = require('../config/redis');

const OAUTH_STATE_TTL_SECONDS = 10 * 60;
const OAUTH_STATE_PREFIX = 'oauth:mercadopago:state:';

const hashState = (state) => crypto.createHash('sha256').update(state).digest('hex');

const stateKey = (state) => `${OAUTH_STATE_PREFIX}${hashState(state)}`;

const assertRedisAvailable = () => {
  if (!USE_REDIS || !redisClient.isReady) {
    const error = new Error('OAuth state store unavailable');
    error.code = 'OAUTH_STATE_STORE_UNAVAILABLE';
    error.statusCode = 503;
    throw error;
  }
};

const createOAuthState = async ({ organizationId, userId, sessionId }) => {
  assertRedisAvailable();

  const state = crypto.randomBytes(32).toString('base64url');
  const payload = JSON.stringify({
    organizationId,
    userId,
    sessionId: sessionId || null,
  });

  await redisClient.set(stateKey(state), payload, { EX: OAUTH_STATE_TTL_SECONDS, NX: true });
  return state;
};

// Consume only when every binding matches. The GET/compare/DEL sequence is
// atomic, so two callbacks cannot both exchange the same authorization code.
const CONSUME_STATE_SCRIPT = `
local value = redis.call('GET', KEYS[1])
if not value then return false end
local payload = cjson.decode(value)
if payload.organizationId ~= ARGV[1] then return false end
if payload.userId ~= ARGV[2] then return false end
if (payload.sessionId or '') ~= ARGV[3] then return false end
redis.call('DEL', KEYS[1])
return value
`;

const consumeOAuthState = async ({ state, organizationId, userId, sessionId }) => {
  if (!state || typeof state !== 'string' || state.length > 512) return null;
  assertRedisAvailable();

  const result = await redisClient.eval(CONSUME_STATE_SCRIPT, {
    keys: [stateKey(state)],
    arguments: [organizationId || '', userId || '', sessionId || ''],
  });

  return result ? JSON.parse(result) : null;
};

module.exports = {
  OAUTH_STATE_TTL_SECONDS,
  createOAuthState,
  consumeOAuthState,
  hashState,
  stateKey,
};
