const db = require('../config/database');
const OrganizationRepository = require('../repositories/OrganizationRepository');
const { AppError } = require('../middleware/errorHandler');
const { tenantStore } = require('../middleware/tenantContext');
const { encrypt } = require('../services/cryptoService');
const dns = require('node:dns/promises');


const getSettings = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();

    const result = await db.query(
      `SELECT email_settings FROM organizations WHERE id = $1`,
      [organizationId]
    );

    let settings = result.rows[0]?.email_settings || {};

    // Mask sensitive credentials
    if (settings.credentials) {
      if (settings.credentials.encrypted) {
        try {
          const decrypted = JSON.parse(decrypt(settings.credentials.encrypted));
          settings.credentials = decrypted;
        } catch (e) {
          settings.credentials = {};
        }
      }
      
      // Mask the password/apikey but keep the rest
      if (settings.credentials.pass) settings.credentials.pass = '********';
      if (settings.credentials.api_key) settings.credentials.api_key = '********';
      if (settings.credentials.apiKey) settings.credentials.api_key = '********'; // Fallback just in case
      settings.credentials._configured = true;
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

    const currentResult = await db.query(
      `SELECT email_settings FROM organizations WHERE id = $1`,
      [organizationId]
    );
    let currentSettings = currentResult.rows[0]?.email_settings || {};

    let credentialsToStore = currentSettings.credentials;

    // If new credentials were provided, encrypt them
    if (credentials && Object.keys(credentials).length > 0) {
      // If the DB has encrypted credentials, we need to decrypt them to preserve passwords
      let decryptedCurrentCreds = {};
      if (currentSettings.credentials?.encrypted) {
        try {
          decryptedCurrentCreds = JSON.parse(decrypt(currentSettings.credentials.encrypted));
        } catch (e) {}
      }

      const newCreds = { ...credentials };
      
      // Normalize camelCase apiKey to api_key to support older frontend clients
      if (newCreds.apiKey && newCreds.apiKey !== '********') {
        newCreds.api_key = newCreds.apiKey;
        delete newCreds.apiKey;
      }

      // Preserve existing passwords if they sent back the mask
      if (newCreds.pass === '********') newCreds.pass = decryptedCurrentCreds.pass;
      if (newCreds.api_key === '********') newCreds.api_key = decryptedCurrentCreds.api_key;
      if (newCreds.apiKey === '********') newCreds.api_key = decryptedCurrentCreds.api_key;

      const credsString = JSON.stringify(newCreds);
      credentialsToStore = { encrypted: encrypt(credsString) };
    }

    const newSettings = {
      ...currentSettings,
      provider,
      from_name,
      from_email,
      credentials: credentialsToStore,
      domain_verification: currentSettings.domain_verification || { status: 'pending', dkim_verified: false, spf_verified: false }
    };

    // If from_email domain changed, reset verification
    const currentDomain = currentSettings.from_email?.split('@')[1];
    const newDomain = from_email.split('@')[1];

    if (currentDomain !== newDomain) {
      newSettings.domain_verification = { status: 'pending', dkim_verified: false, spf_verified: false };
    }

    await db.query(
      `UPDATE organizations SET email_settings = $1, updated_at = NOW() WHERE id = $2`,
      [newSettings, organizationId]
    );

    // Remove credentials before returning
    if (newSettings.credentials) {
      if (newSettings.credentials.encrypted) {
        try {
          const decrypted = JSON.parse(decrypt(newSettings.credentials.encrypted));
          newSettings.credentials = decrypted;
        } catch (e) {}
      }
      if (newSettings.credentials.pass) newSettings.credentials.pass = '********';
      if (newSettings.credentials.api_key) newSettings.credentials.api_key = '********';
      newSettings.credentials._configured = true;
    }

    res.json({ success: true, data: newSettings });
  } catch (error) {
    next(error);
  }
};

const verifyDomain = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();

    const result = await db.query(
      `SELECT email_settings FROM organizations WHERE id = $1`,
      [organizationId]
    );

    const settings = result.rows[0]?.email_settings || {};
    if (!settings.from_email) {
      throw new AppError('No hay un email de remitente configurado', 400);
    }

    const domain = settings.from_email.split('@')[1];

    // Check SPF
    let spfVerified = false;
    try {
      const txtRecords = await dns.resolveTxt(domain);
      // Flat the arrays from resolveTxt (it returns array of arrays)
      const records = txtRecords.map(r => r.join(''));
      spfVerified = records.some(r => r.startsWith('v=spf1') && r.includes('include:')); 
      // Very basic SPF validation check - usually it includes the provider's domain
    } catch (e) {
      console.error('SPF DNS Lookup failed', e);
    }

    // Check DKIM (Usually depends on provider, e.g. for Resend it's resend._domainkey.domain)
    // As a generic stub, we will check a standard selector
    let dkimVerified = false;
    let selector = 'resend';
    if (settings.provider === 'mailgun') selector = 'pic';
    if (settings.provider === 'ses') selector = 'amazonses';

    try {
      const dkimRecords = await dns.resolveTxt(`${selector}._domainkey.${domain}`);
      const records = dkimRecords.map(r => r.join(''));
      dkimVerified = records.some(r => r.includes('p='));
    } catch (e) {
      console.error('DKIM DNS Lookup failed', e);
    }

    // Since we don't have true DNS for all test domains, in development we might auto-pass
    // but in this implementation we'll save the true state.

    settings.domain_verification = {
      status: (spfVerified && dkimVerified) ? 'verified' : 'pending',
      dkim_verified: dkimVerified,
      spf_verified: spfVerified,
      last_checked_at: new Date().toISOString()
    };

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


