const db = require('../config/database');
const { tenantStore } = require('../middleware/tenantContext');
const EmailProviderFactory = require('./email/providers/EmailProviderFactory');
const { getMailerConfig } = require('./email/defaultMailer'); // We need to extract the old default config logic
const {
  decryptStoredCredentials,
  classifyCredentialStorage,
  CREDENTIAL_STORAGE_STATUS,
} = require('./emailCredentialStorage');
const { AppError } = require('../middleware/errorHandler');
const { redactEmail } = require('../utils/redact');
const { hasFeature } = require('./billing/featureEntitlementService');
const { APP_ENV, STAGING_ALLOW_REAL_EMAILS, STAGING_EMAIL_ALLOWLIST } = require('../config/env');
const { refreshDomain, toVerification, normalizeDomain } = require('./resendDomainService');

const hasHeaderInjection = (value) => /[\r\n]/.test(String(value || ''));
const isSafeEmail = (value) => {
  const email = String(value || '').trim();
  return Boolean(email) && !hasHeaderInjection(email) && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email);
};

const getTenantEmailConfig = async (organizationId) => {
  if (!organizationId) return null;

  const result = await db.query(
    `SELECT email_settings, status FROM organizations WHERE id = $1`,
    [organizationId]
  );

  if (result.rows.length === 0 || !result.rows[0].email_settings) {
    return null;
  }
  if (result.rows[0].status && result.rows[0].status !== 'active') return null;

  const settings = result.rows[0].email_settings;
  
  if (!settings.provider) {
    return null;
  }

  const storageStatus = classifyCredentialStorage(settings.credentials);
  if (storageStatus === CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT) {
    throw new AppError(
      'Las credenciales de email históricas requieren migración segura',
      503,
      'EMAIL_CREDENTIALS_MIGRATION_REQUIRED'
    );
  }
  if (storageStatus !== CREDENTIAL_STORAGE_STATUS.ENCRYPTED && storageStatus !== CREDENTIAL_STORAGE_STATUS.MISSING) {
    throw new AppError(
      'Las credenciales de email almacenadas no son válidas',
      503,
      'EMAIL_CREDENTIALS_INVALID'
    );
  }

  if (!(await hasFeature(organizationId, null, 'CUSTOM_EMAIL_SENDER'))) {
    return null;
  }

  const verification = settings.domain_verification;
  const configuredDomain = String(settings.from_email || '').split('@')[1]?.toLowerCase();
  if (settings.provider !== 'resend'
    || verification?.status !== 'VERIFIED'
    || verification?.provider !== 'resend'
    || verification?.domain !== configuredDomain
    || !verification?.provider_domain_id) {
    return null; // Fallback to default if not verified
  }

  // Resend is the authority for verification. Organization-stored provider
  // credentials are never used to authorize a custom From identity.
  const providerDomain = await refreshDomain({ domainId: verification.provider_domain_id });
  if (providerDomain.status !== 'verified') {
    return null;
  }

  const globalConfig = await getMailerConfig();
  if (globalConfig?.provider !== 'resend' || !(globalConfig.credentials?.api_key || globalConfig.credentials?.apiKey)) return null;

  const currentVerification = toVerification(providerDomain);
  if (currentVerification.domain !== normalizeDomain(configuredDomain)) return null;

  return {
    provider: 'resend',
    from_name: settings.from_name,
    from_email: settings.from_email,
    credentials: globalConfig.credentials,
  };
};

const sendMail = async ({ to, subject, text, html, replyTo, fromName, fromEmail, attachments = [], systemSender = false }) => {
  const context = tenantStore.getStore();
  const organizationId = context?.organizationId;

  const emailTo = String(to || '').trim();
  if (!emailTo) {
    throw new AppError('El destinatario del email es requerido', 400, 'EMAIL_RECIPIENT_REQUIRED');
  }
  if (!isSafeEmail(emailTo)) {
    throw new AppError('El destinatario del email no es válido', 400, 'EMAIL_RECIPIENT_INVALID');
  }

  if (hasHeaderInjection(subject) || hasHeaderInjection(replyTo) || hasHeaderInjection(fromName) || hasHeaderInjection(fromEmail)) {
    throw new AppError('Los encabezados del email contienen caracteres inválidos', 400, 'EMAIL_HEADER_INVALID');
  }
  if (replyTo && !isSafeEmail(replyTo)) {
    throw new AppError('El reply-to del email no es válido', 400, 'EMAIL_REPLY_TO_INVALID');
  }

  // STAGING PROTECTION: APP_ENV is authoritative because staging runs with NODE_ENV=production.
  // Real delivery requires an explicit allowlist; a domain match is not sufficient.
  if (APP_ENV === 'staging') {
    const allowlist = String(STAGING_EMAIL_ALLOWLIST || '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
    const allowed = STAGING_ALLOW_REAL_EMAILS && allowlist.includes(emailTo.toLowerCase());
    if (!allowed) {
      console.log(`[STAGING] Intercepted email to ${redactEmail(emailTo)}. Mocking success.`);
      return `mocked_staging_id_${Date.now()}`;
    }
  }

  let providerInstance;
  let providerName = 'system_default';
  
  try {
    const tenantConfig = systemSender ? null : await getTenantEmailConfig(organizationId);

    if (tenantConfig) {
      const providerConfig = {
        ...tenantConfig,
        from_name: tenantConfig.from_name,
        // A caller cannot override a provider-verified sender identity.
        from_email: tenantConfig.from_email
      };
      providerInstance = EmailProviderFactory.create(providerConfig);
      providerName = providerConfig.provider;
    } else {
      // Fallback to system default
      const defaultConfig = await getMailerConfig();
      if (!defaultConfig) {
        throw new AppError('Proveedor de email (SMTP / Resend) no configurado en el servidor', 503, 'EMAIL_NOT_CONFIGURED');
      }
      providerInstance = EmailProviderFactory.create({
        ...defaultConfig,
        from_name: fromName || defaultConfig.from_name,
        from_email: defaultConfig.from_email
      });
      providerName = defaultConfig.provider;

      const { EMAIL_REPLY_TO } = require('../config/env');
      if (!replyTo) {
        replyTo = EMAIL_REPLY_TO || 'soporte@identifikte.app';
      }
    }

    const idempotencyKey = context?.idempotencyKey;
    const messageId = await providerInstance.send({
      to: emailTo,
      subject,
      text,
      html,
      replyTo,
      attachments,
      idempotencyKey
    });

    // Log success
    if (organizationId) {
      await db.query(
        `INSERT INTO email_logs (organization_id, to_email, subject, provider, status, provider_message_id) 
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [organizationId, redactEmail(emailTo), subject, providerName, 'sent', messageId]
      );
    }

    return messageId;

  } catch (error) {
    // Log failure
    if (organizationId) {
      await db.query(
        `INSERT INTO email_logs (organization_id, to_email, subject, provider, status, error_message) 
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [organizationId, redactEmail(emailTo), subject, providerName, 'failed', error.message || 'Error']
      );
    }
    throw error;
  }
};

module.exports = {
  sendMail,
  getTenantEmailConfig,
};
