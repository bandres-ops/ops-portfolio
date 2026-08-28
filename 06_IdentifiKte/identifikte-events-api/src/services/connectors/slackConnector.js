const { AppError } = require('../../middleware/errorHandler');

const CONNECTOR_KEY = 'slack';
const VERSION = 'v1';
const WEBHOOK_HOST = 'hooks.slack.com';
const MAX_WEBHOOK_URL_LENGTH = 512;
const MAX_MESSAGE_LENGTH = 3_000;

const webhookUrlFrom = (value) => {
  if (typeof value !== 'string' || !value.trim() || value.length > MAX_WEBHOOK_URL_LENGTH) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== WEBHOOK_HOST || url.username || url.password || url.search || url.hash || !/^\/services\/[A-Za-z0-9/_-]+$/.test(url.pathname)) return null;
    return url.toString();
  } catch (_error) {
    return null;
  }
};

const validateConfiguration = (configuration = {}) => {
  if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) return 'La configuración de Slack no es válida.';
  return true;
};

const validateCredentials = (credentials = {}) => {
  if (!webhookUrlFrom(credentials.webhookUrl)) return 'Ingresá una URL de Incoming Webhook de Slack válida.';
  return true;
};

const validateInput = (input = {}) => {
  if (!input || typeof input.text !== 'string' || !input.text.trim() || input.text.length > MAX_MESSAGE_LENGTH) return 'El mensaje debe tener entre 1 y 3000 caracteres.';
  return true;
};

const providerError = (message, statusCode, code, extra = {}) => Object.assign(new AppError(message, 502, code), { statusCode, safeMessage: message, ...extra });

const execute = async ({ input, credentials, signal }) => {
  const webhookUrl = webhookUrlFrom(credentials?.webhookUrl);
  if (!webhookUrl) throw new AppError('La credencial de Slack no es válida.', 503, 'CONNECTOR_CREDENTIAL_INVALID');
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: input.text }),
    signal,
  });
  if (response.ok) return { metadata: { provider: CONNECTOR_KEY, statusCode: response.status } };
  if (response.status === 429) {
    const retryAfterSeconds = Number(response.headers.get('retry-after'));
    throw providerError('Slack limitó temporalmente la solicitud.', 429, 'SLACK_RATE_LIMITED', { retryAfterMs: Number.isFinite(retryAfterSeconds) ? Math.min(Math.max(retryAfterSeconds * 1000, 0), 86_400_000) : 0 });
  }
  if (response.status === 401 || response.status === 403) throw providerError('Slack rechazó la credencial configurada.', response.status, 'SLACK_AUTH_FAILED');
  throw providerError('Slack no pudo aceptar el mensaje.', response.status, 'SLACK_REQUEST_FAILED');
};

module.exports = {
  CONNECTOR_KEY,
  VERSION,
  definition: {
    key: CONNECTOR_KEY,
    version: VERSION,
    displayName: 'Slack',
    description: 'Enviá mensajes operativos a un canal de Slack mediante Incoming Webhooks.',
    authType: 'API_KEY',
    auth: { type: 'API_KEY' },
    capabilities: ['messages.send'],
    configurationSchema: { type: 'object', properties: {}, additionalProperties: false },
    validateConfiguration,
    validateCredentials,
    operations: [{ key: 'messages.send', validateInput }],
    adapter: { execute },
  },
};
