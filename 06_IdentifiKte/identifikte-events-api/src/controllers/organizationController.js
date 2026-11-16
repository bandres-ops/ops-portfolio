const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { tenantStore } = require('../middleware/tenantContext');
const { hasFeature, resolveLimits, createFeatureUnavailableError } = require('../services/billing/featureEntitlementService');
const {
  CUSTOM_DOMAIN_STATUS,
  normalizeCustomDomain,
  createVerificationChallenge,
  getVerificationDetails,
  verifyDnsChallenge,
} = require('../services/customDomainService');
const { invalidateDomainCache } = require('../middleware/domainTenantResolver');
const { validateBrandThemeInput } = require('../utils/brandTheme');
const { resolveEffectiveBranding } = require('../services/brandingResolver');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BASIC_BRANDING_FIELDS = Object.freeze(['name', 'slug', 'branding', 'currency']);
const PREMIUM_BRANDING_FIELDS = Object.freeze(['domain', 'custom_domain']);

const normalizeOptionalDomain = (value, fieldName) => {
  if (value === undefined) return undefined;
  try {
    return normalizeCustomDomain(value);
  } catch (_error) {
    throw new AppError(`El ${fieldName} no es valido. Usa un dominio como eventos.tuempresa.com.`, 400, 'INVALID_CUSTOM_DOMAIN');
  }
};

const resolvePremiumDomainChanges = (body = {}) => {
  const requested = PREMIUM_BRANDING_FIELDS.filter((field) => body[field] !== undefined);
  const domain = normalizeOptionalDomain(body.domain, 'dominio personalizado');
  const customDomain = normalizeOptionalDomain(body.custom_domain, 'dominio personalizado');
  if (domain !== undefined && customDomain !== undefined && domain !== customDomain) {
    throw new AppError('Envia un solo dominio personalizado por solicitud.', 400, 'CONFLICTING_CUSTOM_DOMAIN_FIELDS');
  }
  return { requested, domain, customDomain };
};

const verificationForOrganization = (organization) => ({
  status: organization.custom_domain_status
    || (organization.custom_domain ? CUSTOM_DOMAIN_STATUS.PENDING : CUSTOM_DOMAIN_STATUS.DISABLED),
  verifiedAt: organization.custom_domain_verified_at || null,
  challenge: getVerificationDetails(
    organization.custom_domain,
    organization.custom_domain_verification_token
  ),
});

const resolveOrganizationIdForSettings = (req) => {
  const context = tenantStore.getStore() || {};
  const isGlobalOperator = ['superadmin', 'saas_owner'].includes(req.user?.role);
  if (isGlobalOperator) {
    const requested = String(req.query?.organizationId || req.body?.organizationId || '').trim();
    if (!requested || !UUID_RE.test(requested)) {
      throw new AppError('Selecciona una organizacion valida para administrar su dominio.', 400, 'ORGANIZATION_CONTEXT_REQUIRED');
    }
    return requested;
  }
  const organizationId = String(context.organizationId || req.user?.organizationId || '').trim();
  if (!organizationId) throw new AppError('Contexto de organizacion requerido.', 400, 'ORGANIZATION_CONTEXT_REQUIRED');
  return organizationId;
};

const resolveFeatureEntitlementOrganizationId = (req) => {
  const context = tenantStore.getStore() || {};
  const isGlobalOperator = ['superadmin', 'saas_owner'].includes(req.user?.role);

  if (isGlobalOperator) {
    const requestedOrganizationId = String(req.query?.organizationId || '').trim();
    if (!requestedOrganizationId) {
      throw new AppError(
        'Selecciona una organizacion para consultar sus entitlements.',
        400,
        'ORGANIZATION_CONTEXT_REQUIRED'
      );
    }
    if (!UUID_RE.test(requestedOrganizationId)) {
      throw new AppError('El contexto de organizacion no es valido.', 400, 'INVALID_ORGANIZATION_CONTEXT');
    }
    return requestedOrganizationId;
  }

  const organizationId = String(context.organizationId || req.user?.organizationId || '').trim();
  if (!organizationId) {
    throw new AppError('Contexto de organizacion requerido.', 400, 'ORGANIZATION_CONTEXT_REQUIRED');
  }
  return organizationId;
};

const getFeatureEntitlements = async (req, res, next) => {
  try {
    const organizationId = resolveFeatureEntitlementOrganizationId(req);
    const limits = await resolveLimits(organizationId);
    res.json({ success: true, data: { limits } });
  } catch (error) {
    next(error);
  }
};

const getBranding = async (req, res, next) => {
  try {
    const organizationId = resolveOrganizationIdForSettings(req);
    const result = await db.query(
      `
        SELECT name, slug, domain, custom_domain, custom_domain_status,
               custom_domain_verified_at, custom_domain_verification_token,
               branding, currency
        FROM organizations WHERE id = $1
      `,
      [organizationId]
    );

    if (result.rows.length === 0) throw new AppError('Organizacion no encontrada', 404);

    const organization = result.rows[0];
    res.json({
      success: true,
      data: {
        ...organization,
        resolved_branding: resolveEffectiveBranding({ organization }),
        custom_domain_verification: verificationForOrganization(organization),
        custom_domain_verification_token: undefined,
      },
    });
  } catch (error) {
    next(error);
  }
};

const updateBranding = async (req, res, next) => {
  try {
    const organizationId = resolveOrganizationIdForSettings(req);
    const { name, slug, branding, currency } = req.body;
    if (branding?.card_settings !== undefined) {
      const cardSettings = require('../validation/cardDataSchemas').cardSettingsSchema.safeParse(branding.card_settings);
      if (!cardSettings.success) throw new AppError('Configuración de carnets no válida.', 400, 'VALIDATION_ERROR');
      branding.card_settings = cardSettings.data;
    }
    const premiumDomainChanges = resolvePremiumDomainChanges(req.body);

    if (branding?.theme !== undefined) {
      if (!(await hasFeature(organizationId, null, 'ADVANCED_BRANDING'))) throw createFeatureUnavailableError('ADVANCED_BRANDING');
      branding.theme = validateBrandThemeInput(branding.theme);
    }

    if (slug && !/^[a-z0-9-]+$/.test(slug)) {
      throw new AppError('El slug solo puede contener letras minusculas, numeros y guiones', 400);
    }

    if (premiumDomainChanges.requested.length > 0 && !(await hasFeature(organizationId, null, 'WHITE_LABEL'))) {
      throw createFeatureUnavailableError('WHITE_LABEL');
    }

    const updates = [];
    const values = [];
    let paramIndex = 1;
    let domainChallenge = null;
    let previousCustomDomain = null;

    if (premiumDomainChanges.customDomain !== undefined) {
      const current = await db.query('SELECT custom_domain FROM organizations WHERE id = $1', [organizationId]);
      previousCustomDomain = current.rows[0]?.custom_domain || null;
      if (premiumDomainChanges.customDomain) {
        domainChallenge = createVerificationChallenge(premiumDomainChanges.customDomain);
      }
    }

    if (name !== undefined) {
      updates.push(`name = $${paramIndex++}`);
      values.push(name);
    }
    if (slug !== undefined) {
      updates.push(`slug = $${paramIndex++}`);
      values.push(slug);
    }
    if (premiumDomainChanges.domain !== undefined) {
      updates.push(`domain = $${paramIndex++}`);
      values.push(premiumDomainChanges.domain);
    }
    if (premiumDomainChanges.customDomain !== undefined) {
      updates.push(`custom_domain = $${paramIndex++}`);
      values.push(premiumDomainChanges.customDomain);
      updates.push(`custom_domain_status = $${paramIndex++}`);
      values.push(premiumDomainChanges.customDomain ? CUSTOM_DOMAIN_STATUS.PENDING : CUSTOM_DOMAIN_STATUS.DISABLED);
      updates.push(`custom_domain_verification_token = $${paramIndex++}`);
      values.push(domainChallenge?.encryptedToken || null);
      updates.push('custom_domain_verified_at = NULL');
    }
    if (branding !== undefined) {
      updates.push(`branding = $${paramIndex++}`);
      values.push(branding);
    }
    if (currency !== undefined) {
      updates.push(`currency = $${paramIndex++}`);
      values.push(currency);
    }

    if (updates.length === 0) return res.json({ success: true, message: 'No hay cambios para actualizar' });

    updates.push('updated_at = NOW()');
    values.push(organizationId);
    const query = `
      UPDATE organizations
      SET ${updates.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING name, slug, domain, custom_domain, custom_domain_status,
                custom_domain_verified_at, custom_domain_verification_token,
                branding, currency
    `;

    try {
      const result = await db.query(query, values);
      const organization = result.rows[0];
      const data = {
        ...organization,
        custom_domain_verification: verificationForOrganization(organization),
        custom_domain_verification_token: undefined,
      };
      if (domainChallenge) {
        data.custom_domain_verification = {
          ...data.custom_domain_verification,
          status: CUSTOM_DOMAIN_STATUS.PENDING,
          challenge: {
            type: 'dns_txt',
            recordName: domainChallenge.recordName,
            recordValue: domainChallenge.recordValue,
          },
        };
      }
      if (previousCustomDomain && previousCustomDomain !== organization.custom_domain) invalidateDomainCache(previousCustomDomain);
      if (organization.custom_domain) invalidateDomainCache(organization.custom_domain);
      res.json({ success: true, data });
    } catch (dbErr) {
      if (dbErr.code === '23505') {
        if (dbErr.constraint === 'organizations_slug_key') {
          throw new AppError('Este slug ya esta en uso por otra organizacion', 400);
        }
        if (dbErr.constraint === 'organizations_domain_key'
          || dbErr.constraint === 'idx_organizations_custom_domain_normalized') {
          throw new AppError('Este dominio ya esta en uso por otra organizacion', 400, 'CUSTOM_DOMAIN_ALREADY_CLAIMED');
        }
      }
      throw dbErr;
    }
  } catch (error) {
    next(error);
  }
};

const verifyCustomDomain = async (req, res, next) => {
  try {
    const organizationId = resolveOrganizationIdForSettings(req);
    if (!(await hasFeature(organizationId, null, 'WHITE_LABEL'))) {
      throw createFeatureUnavailableError('WHITE_LABEL');
    }

    const pending = await db.withTenantTransaction(organizationId, async (client) => {
      const result = await client.query(
        `
          SELECT id, custom_domain, custom_domain_status, custom_domain_verification_token
          FROM organizations WHERE id = $1 FOR UPDATE
        `,
        [organizationId]
      );
      return result.rows[0];
    });

    if (!pending?.custom_domain || !pending.custom_domain_verification_token) {
      throw new AppError('No hay un dominio pendiente de verificacion.', 400, 'CUSTOM_DOMAIN_NOT_PENDING');
    }
    if (pending.custom_domain_status === CUSTOM_DOMAIN_STATUS.ACTIVE) {
      return res.json({ success: true, data: { status: CUSTOM_DOMAIN_STATUS.ACTIVE, domain: pending.custom_domain } });
    }

    const verification = await verifyDnsChallenge({
      domain: pending.custom_domain,
      encryptedToken: pending.custom_domain_verification_token,
    });
    if (!verification.verified) {
      if (['timeout', 'dns_unavailable'].includes(verification.reason)) {
        throw new AppError('No pudimos consultar el DNS del dominio. Intenta nuevamente.', 503, 'CUSTOM_DOMAIN_DNS_UNAVAILABLE');
      }
      throw new AppError('El registro TXT no coincide con el desafio esperado.', 400, 'CUSTOM_DOMAIN_VERIFICATION_FAILED');
    }

    const result = await db.withTenantTransaction(organizationId, async (client) => {
      const updated = await client.query(
        `
          UPDATE organizations
          SET custom_domain_status = $2,
              custom_domain_verified_at = NOW(),
              updated_at = NOW()
          WHERE id = $1
            AND custom_domain = $3
            AND custom_domain_status IN ($4, $5)
          RETURNING custom_domain, custom_domain_status, custom_domain_verified_at
        `,
        [organizationId, CUSTOM_DOMAIN_STATUS.ACTIVE, pending.custom_domain, CUSTOM_DOMAIN_STATUS.PENDING, CUSTOM_DOMAIN_STATUS.VERIFIED]
      );
      return updated.rows[0];
    });

    if (!result) throw new AppError('El dominio cambio mientras se verificaba. Intenta nuevamente.', 409, 'CUSTOM_DOMAIN_CHANGED');
    invalidateDomainCache(result.custom_domain);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  BASIC_BRANDING_FIELDS,
  PREMIUM_BRANDING_FIELDS,
  normalizeOptionalDomain,
  resolvePremiumDomainChanges,
  getFeatureEntitlements,
  resolveFeatureEntitlementOrganizationId,
  getBranding,
  updateBranding,
  verifyCustomDomain,
};
