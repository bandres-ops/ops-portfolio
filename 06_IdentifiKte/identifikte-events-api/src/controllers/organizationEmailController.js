const db = require('../config/database');
const OrganizationRepository = require('../repositories/OrganizationRepository');
const { AppError } = require('../middleware/errorHandler');
const { tenantStore } = require('../middleware/tenantContext');
const { encrypt, decrypt } = require('../services/cryptoService');
const dns = require('node:dns/promises');


const getSettings = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();

    const result = await db.query(
      `SELECT email_settings FROM organizations WHERE id = $1`,
      [organizationId]
    );

    let settings = result.rows[0]?.email_settings || {};

    // Convert sensitive credentials to boolean flags for frontend
    if (settings.credentials) {
      let decryptedCreds = {};
      if (settings.credentials.encrypted) {
        try {
          decryptedCreds = JSON.parse(decrypt(settings.credentials.encrypted));
        } catch (e) {
          // Keep empty if decryption fails
        }
      } else {
        decryptedCreds = settings.credentials; // Legacy non-encrypted fallback
      }
      
      settings.credentials = {
        host: decryptedCreds.host,
        port: decryptedCreds.port,
        user: decryptedCreds.user,
        has_pass: !!decryptedCreds.pass,
        has_api_key: !!(decryptedCreds.api_key || decryptedCreds.apiKey),
        _configured: true
      };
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

    // If new credentials were provided, process them
    if (credentials) {
      // Decrypt current credentials from DB to preserve them if not modified
      let decryptedCurrentCreds = {};
      if (currentSettings.credentials?.encrypted) {
        try {
          decryptedCurrentCreds = JSON.parse(decrypt(currentSettings.credentials.encrypted));
        } catch (e) {}
      } else if (currentSettings.credentials) {
        decryptedCurrentCreds = currentSettings.credentials;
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

    // Convert sensitive credentials to boolean flags for frontend response
    if (newSettings.credentials) {
      let decryptedCreds = {};
      if (newSettings.credentials.encrypted) {
        try {
          decryptedCreds = JSON.parse(decrypt(newSettings.credentials.encrypted));
        } catch (e) {}
      }
      
      newSettings.credentials = {
        host: decryptedCreds.host,
        port: decryptedCreds.port,
        user: decryptedCreds.user,
        has_pass: !!decryptedCreds.pass,
        has_api_key: !!decryptedCreds.api_key,
        _configured: true
      };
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


