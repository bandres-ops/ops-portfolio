const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { tenantStore } = require('../middleware/tenantContext');
const { hasFeature, resolveLimits } = require('../services/billing/featureEntitlementService');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const resolveFeatureEntitlementOrganizationId = (req) => {
  const context = tenantStore.getStore() || {};
  const isGlobalOperator = ['superadmin', 'saas_owner'].includes(req.user?.role);

  if (isGlobalOperator) {
    const requestedOrganizationId = String(req.query?.organizationId || '').trim();
    if (!requestedOrganizationId) {
      throw new AppError(
        'Seleccioná una organización para consultar sus entitlements.',
        400,
        'ORGANIZATION_CONTEXT_REQUIRED'
      );
    }
    if (!UUID_RE.test(requestedOrganizationId)) {
      throw new AppError('El contexto de organización no es válido.', 400, 'INVALID_ORGANIZATION_CONTEXT');
    }
    return requestedOrganizationId;
  }

  const organizationId = String(context.organizationId || req.user?.organizationId || '').trim();
  if (!organizationId) {
    throw new AppError('Contexto de organización requerido.', 400, 'ORGANIZATION_CONTEXT_REQUIRED');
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
    const { organizationId } = tenantStore.getStore();
    
    const result = await db.query(
      `SELECT name, slug, domain, branding, currency FROM organizations WHERE id = $1`,
      [organizationId]
    );

    if (result.rows.length === 0) {
      throw new AppError('Organización no encontrada', 404);
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    next(error);
  }
};

const updateBranding = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const { name, slug, domain, branding, currency } = req.body;

    // Optional: add validation for slug format (alphanumeric and dashes only)
    if (slug && !/^[a-z0-9-]+$/.test(slug)) {
      throw new AppError('El slug solo puede contener letras minúsculas, números y guiones', 400);
    }

    const updates = [];
    const values = [];
    let paramIndex = 1;

    if (name !== undefined) {
      updates.push(`name = $${paramIndex++}`);
      values.push(name);
    }
    if (slug !== undefined) {
      updates.push(`slug = $${paramIndex++}`);
      values.push(slug);
    }
    if (domain !== undefined) {
      if (!(await hasFeature(organizationId, null, 'ADVANCED_BRANDING'))) {
        throw new AppError('Los dominios personalizados requieren Pro o Enterprise.', 403, 'PLAN_FEATURE_UNAVAILABLE');
      }
      updates.push(`domain = $${paramIndex++}`);
      values.push(domain);
    }
    if (branding !== undefined) {
      updates.push(`branding = $${paramIndex++}`);
      values.push(branding);
    }
    if (currency !== undefined) {
      updates.push(`currency = $${paramIndex++}`);
      values.push(currency);
    }

    if (updates.length === 0) {
      return res.json({ success: true, message: 'No hay cambios para actualizar' });
    }

    updates.push(`updated_at = NOW()`);
    values.push(organizationId);

    const query = `
      UPDATE organizations 
      SET ${updates.join(', ')} 
      WHERE id = $${paramIndex}
      RETURNING name, slug, domain, branding, currency
    `;

    try {
      const result = await db.query(query, values);
      res.json({ success: true, data: result.rows[0] });
    } catch (dbErr) {
      if (dbErr.code === '23505') { // Unique violation
        if (dbErr.constraint === 'organizations_slug_key') {
          throw new AppError('Este slug ya está en uso por otra organización', 400);
        }
        if (dbErr.constraint === 'organizations_domain_key') {
          throw new AppError('Este dominio ya está en uso por otra organización', 400);
        }
      }
      throw dbErr;
    }

  } catch (error) {
    next(error);
  }
};

module.exports = {
  getFeatureEntitlements,
  resolveFeatureEntitlementOrganizationId,
  getBranding,
  updateBranding,
};
