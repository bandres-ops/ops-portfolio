const { getMailerConfig } = require('./email/defaultMailer');
const { AppError } = require('../middleware/errorHandler');

const RESEND_API_BASE = 'https://api.resend.com';
const DOMAIN_STATUS = Object.freeze({
  VERIFIED: 'verified',
  FAILED: 'failed',
  TEMPORARY_FAILURE: 'temporary_failure',
  PENDING: 'pending',
  NOT_STARTED: 'not_started',
});

const providerError = (status) => new AppError(
  'No se pudo consultar la verificación del dominio de email.',
  503,
  'EMAIL_DOMAIN_PROVIDER_UNAVAILABLE',
  { providerStatus: status }
);

const getResendApiKey = async () => {
  const config = await getMailerConfig();
  if (config?.provider !== 'resend') return null;
  return config.credentials?.api_key || config.credentials?.apiKey || null;
};

const request = async (path, options = {}) => {
  const apiKey = await getResendApiKey();
  if (!apiKey) throw new AppError('Resend no está configurado en el servidor.', 503, 'EMAIL_DOMAIN_PROVIDER_NOT_CONFIGURED');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${RESEND_API_BASE}${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', ...(options.headers || {}) },
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw providerError(response.status);
    return data;
  } catch (error) {
    if (error?.code === 'EMAIL_DOMAIN_PROVIDER_UNAVAILABLE' || error?.code === 'EMAIL_DOMAIN_PROVIDER_NOT_CONFIGURED') throw error;
    throw providerError(error?.status);
  } finally {
    clearTimeout(timeout);
  }
};

const normalizeDomain = (value) => {
  const domain = String(value || '').trim().toLowerCase().replace(/\.$/, '');
  if (!domain || domain.includes('://') || domain.includes('/') || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
    throw new AppError('El dominio de email no es válido.', 400, 'EMAIL_DOMAIN_INVALID');
  }
  return domain;
};

const safeRecords = (records = []) => records.map((record) => ({
  record: String(record.record || '').slice(0, 40),
  name: String(record.name || '').slice(0, 255),
  type: String(record.type || '').slice(0, 20),
  value: String(record.value || '').slice(0, 2048),
  status: String(record.status || '').slice(0, 40),
  priority: record.priority ?? null,
}));

const toVerification = (domain) => ({
  provider: 'resend',
  provider_domain_id: domain.id,
  domain: normalizeDomain(domain.name),
  status: domain.status === DOMAIN_STATUS.VERIFIED ? 'VERIFIED' : (['failed', 'temporary_failure'].includes(domain.status) ? 'FAILED' : 'PENDING'),
  provider_status: domain.status,
  records: safeRecords(domain.records),
  dkim_status: domain.records?.find((record) => record.record === 'DKIM')?.status || null,
  spf_status: domain.records?.find((record) => record.record === 'SPF')?.status || null,
  last_checked_at: new Date().toISOString(),
  verified_at: domain.status === DOMAIN_STATUS.VERIFIED ? new Date().toISOString() : null,
});

const findDomain = async (domainName) => {
  const normalized = normalizeDomain(domainName);
  const result = await request('/domains');
  return (result.data || []).find((domain) => String(domain.name || '').toLowerCase() === normalized) || null;
};

const ensureDomain = async (domainName) => {
  const existing = await findDomain(domainName);
  if (existing) return existing;
  return request('/domains', { method: 'POST', body: JSON.stringify({ name: normalizeDomain(domainName) }) });
};

const refreshDomain = async ({ domainId, verify = false }) => {
  if (verify) await request(`/domains/${encodeURIComponent(domainId)}/verify`, { method: 'POST' });
  return request(`/domains/${encodeURIComponent(domainId)}`);
};

module.exports = { DOMAIN_STATUS, normalizeDomain, ensureDomain, refreshDomain, toVerification };
