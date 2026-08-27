const crypto = require('crypto');
const { redisClient, USE_REDIS } = require('../config/redis');

const OAUTH_STATE_TTL_SECONDS = 10 * 60;
const PREFIX = 'oauth:connector:state:';
const keyFor = (state) => `${PREFIX}${crypto.createHash('sha256').update(state).digest('hex')}`;
const assertAvailable = () => { if (!USE_REDIS || !redisClient.isReady) { const error = new Error('OAuth state store unavailable'); error.code = 'OAUTH_STATE_STORE_UNAVAILABLE'; error.statusCode = 503; throw error; } };
const create = async ({ organizationId, installationId, userId, connectorKey, codeVerifier }) => { assertAvailable(); const state = crypto.randomBytes(32).toString('base64url'); await redisClient.set(keyFor(state), JSON.stringify({ organizationId, installationId, userId, connectorKey, codeVerifier }), { EX: OAUTH_STATE_TTL_SECONDS, NX: true }); return state; };
const CONSUME_SCRIPT = `local value = redis.call('GET', KEYS[1]) if not value then return false end local payload = cjson.decode(value) if payload.organizationId ~= ARGV[1] or payload.installationId ~= ARGV[2] or payload.userId ~= ARGV[3] or payload.connectorKey ~= ARGV[4] then return false end redis.call('DEL', KEYS[1]) return value`;
const consume = async ({ state, organizationId, installationId, userId, connectorKey }) => { if (!state || typeof state !== 'string' || state.length > 512) return null; assertAvailable(); const raw = await redisClient.eval(CONSUME_SCRIPT, { keys: [keyFor(state)], arguments: [organizationId || '', installationId || '', userId || '', connectorKey || ''] }); return raw ? JSON.parse(raw) : null; };
module.exports = { OAUTH_STATE_TTL_SECONDS, create, consume, keyFor };
