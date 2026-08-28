const db = require('../config/database');
const OrganizationRepository = require('../repositories/OrganizationRepository');
const { AppError } = require('../middleware/errorHandler');
const { tenantStore } = require('../middleware/tenantContext');
const {
  CREDENTIAL_STORAGE_STATUS,
  classifyCredentialStorage,
  decryptStoredCredentials,
  encryptCredentials,
  readLegacyCredentialsForMigration,
  sanitizeCredentialMetadata,
} = require('../services/emailCredentialStorage');
const { hasFeature } = require('../services/billing/featureEntitlementService');
const { normalizeDomain, ensureDomain, refreshDomain, toVerification } = require('../services/resendDomainService');

const isSafeEmail = (value) => /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(String(value || '').trim());


const getSettings = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();

    const result = await db.query(
      `SELECT email_settings FROM organizations WHERE id = $1`,
      [organizationId]
    );

    let settings = result.rows[0]?.email_settings || {};

    if (settings.credentials) {
      settings.credentials = sanitizeCredentialMetadata(settings.credentials);
    }

    res.json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
};

const updateSettings = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const { provider, from_name, from_email, credentials } = req.body;

    if (!provider || !from_email) {
      throw new AppError('Provider y from_email son requeridos', 400);
    }
    if (provider !== 'resend') {
      throw new AppError('El remitente personalizado requiere Resend.', 409, 'EMAIL_PROVIDER_UNSUPPORTED');
    }
    if (/[\r\n]/.test(String(from_name || '')) || !isSafeEmail(from_email)) {
      throw new AppError('El remitente personalizado no es válido.', 400, 'EMAIL_SENDER_INVALID');
    }

    const currentResult = await db.query(
      `SELECT email_settings FROM organizations WHERE id = $1`,
      [organizationId]
    );
    let currentSettings = currentResult.rows[0]?.email_settings || {};

    let credentialsToStore = currentSettings.credentials;

    // If new credentials were provided, process them
    if (credentials) {
      let decryptedCurrentCreds = {};
      if (currentSettings.credentials) {
        if (readLegacyCredentialsForMigration(currentSettings.credentials)) {
          decryptedCurrentCreds = readLegacyCredentialsForMigration(currentSettings.credentials);
        } else {
          decryptedCurrentCreds = decryptStoredCredentials(currentSettings.credentials) || {};
        }
      }

      const newCreds = { ...credentials };
      
      // Preserve existing passwords/keys if the frontend didn't send new ones
      // Frontend omits the keys or sends empty string when it wants to keep existing
      if (!newCreds.pass) newCreds.pass = decryptedCurrentCreds.pass;
      
      if (!newCreds.api_key && !newCreds.apiKey) {
        newCreds.api_key = decryptedCurrentCreds.api_key || decryptedCurrentCreds.apiKey;
      } else {
        newCreds.api_key = newCreds.api_key || newCreds.apiKey;
      }
      
      // Clean up frontend artifacts and variations
      delete newCreds.apiKey;
      delete newCreds.has_pass;
      delete newCreds.has_api_key;
      delete newCreds._configured;

      credentialsToStore = encryptCredentials(newCreds);
    } else if (classifyCredentialStorage(currentSettings.credentials) === CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT) {
      throw new AppError(
        'Las credenciales de email históricas requieren migración segura antes de editar esta configuración',
        503,
        'EMAIL_CREDENTIALS_MIGRATION_REQUIRED'
      );
    } else if (classifyCredentialStorage(currentSettings.credentials) === CREDENTIAL_STORAGE_STATUS.INVALID) {
      throw new AppError(
        'Las credenciales de email almacenadas no son válidas y requieren revisión',
        503,
        'EMAIL_CREDENTIALS_INVALID'
      );
    }

    const emailDomain = normalizeDomain(String(from_email).split('@')[1] || '');
    const newSettings = {
      ...currentSettings,
      provider,
      from_name,
      from_email,
      credentials: credentialsToStore,
      domain_verification: currentSettings.domain_verification || { status: 'PENDING', domain: emailDomain }
    };

    // If from_email domain changed, reset verification
    const currentDomain = currentSettings.from_email?.split('@')[1]?.toLowerCase();
    const newDomain = emailDomain;

    if (currentDomain !== newDomain || currentSettings.provider !== provider) {
      newSettings.domain_verification = { status: 'PENDING', domain: newDomain };
    } else if (newSettings.domain_verification?.domain !== newDomain) {
      newSettings.domain_verification = { status: 'PENDING', domain: newDomain };
    }

    await db.query(
      `UPDATE organizations SET email_settings = $1, updated_at = NOW() WHERE id = $2`,
      [newSettings, organizationId]
    );

    if (newSettings.credentials) {
      newSettings.credentials = sanitizeCredentialMetadata(newSettings.credentials);
    }

    res.json({ success: true, data: newSettings });
  } catch (error) {
    next(error);
  }
};

const verifyDomain = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();

    if (!(await hasFeature(organizationId, null, 'CUSTOM_EMAIL_SENDER'))) {
      throw new AppError('El remitente personalizado requiere Enterprise.', 403, 'FEATURE_NOT_AVAILABLE');
    }

    const result = await db.query(
      `SELECT email_settings FROM organizations WHERE id = $1`,
      [organizationId]
    );

    const settings = result.rows[0]?.email_settings || {};
    if (!settings.from_email) {
      throw new AppError('No hay un email de remitente configurado', 400);
    }

    const domain = normalizeDomain(settings.from_email.split('@')[1]);
    if (settings.provider !== 'resend') {
      throw new AppError('La verificación de remitentes personalizados requiere Resend.', 409, 'EMAIL_PROVIDER_UNSUPPORTED');
    }

    const providerDomain = await ensureDomain(domain);
    const refreshed = await refreshDomain({ domainId: providerDomain.id, verify: providerDomain.status !== 'verified' });
    settings.domain_verification = toVerification(refreshed);

    await db.query(
      `UPDATE organizations SET email_settings = $1 WHERE id = $2`,
      [settings, organizationId]
    );

    res.json({ success: true, data: settings.domain_verification });
  } catch (error) {
    next(error);
  }
};

const getLogs = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const result = await db.query(
      `SELECT id, to_email, subject, provider, status, created_at, error_message 
       FROM email_logs 
       WHERE organization_id = $1 
       ORDER BY created_at DESC LIMIT 100`,
      [organizationId]
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSettings,
  updateSettings,
  verifyDomain,
  getLogs
};


