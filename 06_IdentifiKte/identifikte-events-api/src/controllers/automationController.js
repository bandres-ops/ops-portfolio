const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { tenantStore } = require('../middleware/tenantContext');
const { listTriggerCatalog, listActionCatalog } = require('../services/automationRegistry');
const { listConditionCapabilities } = require('../services/automationConditions');
const { listDelayCapabilities } = require('../services/automationDelays');
const { listRecipientCatalog } = require('../services/automationRecipients');
const { listOrganizationAutomationPresets } = require('../services/organizationAutomationPresets');
const { hasFeature } = require('../services/billing/featureEntitlementService');
const { listOrganizationOverlapWarnings } = require('../services/automationOverlapService');
const { listRules, createRule, updateRule, deleteRule, listExecutions } = require('../services/automationService');

const getOrganizationId = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId || null;
const requireOrganizationContext = (req) => {
  const organizationId = getOrganizationId(req);
  if (!organizationId) throw new AppError('Contexto de organización requerido', 403, 'TENANT_CONTEXT_REQUIRED');
  return organizationId;
};

const getAutomations = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const rules = await db.withTenantTransaction(organizationId, (client) => listRules({ organizationId, eventId: req.params.eventId, scope: 'EVENT', client }));
    res.json({ success: true, data: { rules, triggers: listTriggerCatalog(), actions: listActionCatalog(), conditionCapabilities: listConditionCapabilities(), delayCapabilities: listDelayCapabilities() } });
  } catch (error) { next(error); }
};

const postAutomation = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const rule = await db.withTenantTransaction(organizationId, (client) => createRule({ organizationId, eventId: req.params.eventId, scope: 'EVENT', createdBy: req.user.id, input: req.body, client }));
    res.status(201).json({ success: true, data: rule });
  } catch (error) { next(error); }
};

const patchAutomation = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const rule = await db.withTenantTransaction(organizationId, (client) => updateRule({ organizationId, eventId: req.params.eventId, scope: 'EVENT', ruleId: req.params.automationId, input: req.body, client }));
    res.json({ success: true, data: rule });
  } catch (error) { next(error); }
};

const removeAutomation = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    await db.withTenantTransaction(organizationId, (client) => deleteRule({ organizationId, eventId: req.params.eventId, scope: 'EVENT', ruleId: req.params.automationId, client }));
    res.status(204).send();
  } catch (error) { next(error); }
};

const getAutomationExecutions = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const data = await db.withTenantTransaction(organizationId, (client) => listExecutions({ organizationId, eventId: req.params.eventId, scope: 'EVENT', ruleId: req.params.automationId, status: req.query.status, page: req.query.page, limit: req.query.limit, client }));
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

const getOrganizationAutomations = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const data = await db.withTenantTransaction(organizationId, async (client) => {
      const rules = await listRules({ organizationId, scope: 'ORGANIZATION', client });
      const featureCache = new Map();
      const featureEnabled = async (feature) => {
        if (!featureCache.has(feature)) featureCache.set(feature, await hasFeature(organizationId, null, feature, client));
        return featureCache.get(feature);
      };
      const overlapWarnings = await listOrganizationOverlapWarnings(client, { organizationId });
      return { rules, presets: await listOrganizationAutomationPresets({ hasFeature: featureEnabled }), overlapWarnings };
    });
    res.json({ success: true, data: { ...data, triggers: listTriggerCatalog(), actions: listActionCatalog(), recipientTypes: listRecipientCatalog(), conditionCapabilities: listConditionCapabilities(), delayCapabilities: listDelayCapabilities() } });
  } catch (error) { next(error); }
};

const getOrganizationAutomationHistory = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const data = await db.withTenantTransaction(organizationId, (client) => listExecutions({
      organizationId, scope: 'ORGANIZATION', ruleId: req.query.ruleId || null, eventFilterId: req.query.eventId || null,
      status: req.query.status || null, page: req.query.page, limit: req.query.limit, client,
    }));
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

const getOrganizationAutomationMembers = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const search = String(req.query.search || '').trim().slice(0, 80);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    const data = await db.withTenantTransaction(organizationId, async (client) => {
      const result = await client.query(`SELECT id, full_name AS "displayName", email, role FROM users WHERE organization_id = $1 AND status = 'active' AND ($2 = '%%' OR full_name ILIKE $2 ESCAPE '\\' OR email ILIKE $2 ESCAPE '\\') ORDER BY full_name ASC NULLS LAST, email ASC LIMIT $3 OFFSET $4`, [organizationId, pattern, limit + 1, offset]);
      return { items: result.rows.slice(0, limit), hasMore: result.rows.length > limit, page, limit };
    });
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

const postOrganizationAutomation = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const rule = await db.withTenantTransaction(organizationId, (client) => createRule({ organizationId, scope: 'ORGANIZATION', createdBy: req.user.id, input: { ...req.body, scope: 'ORGANIZATION' }, client }));
    res.status(201).json({ success: true, data: rule });
  } catch (error) { next(error); }
};

const patchOrganizationAutomation = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const rule = await db.withTenantTransaction(organizationId, (client) => updateRule({ organizationId, scope: 'ORGANIZATION', ruleId: req.params.automationId, input: req.body, client }));
    res.json({ success: true, data: rule });
  } catch (error) { next(error); }
};

const removeOrganizationAutomation = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    await db.withTenantTransaction(organizationId, (client) => deleteRule({ organizationId, scope: 'ORGANIZATION', ruleId: req.params.automationId, client }));
    res.status(204).send();
  } catch (error) { next(error); }
};

const getOrganizationAutomationExecutions = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const data = await db.withTenantTransaction(organizationId, (client) => listExecutions({ organizationId, scope: 'ORGANIZATION', ruleId: req.params.automationId, status: req.query.status, page: req.query.page, limit: req.query.limit, client }));
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

module.exports = { getAutomations, postAutomation, patchAutomation, removeAutomation, getAutomationExecutions, getOrganizationAutomations, getOrganizationAutomationHistory, getOrganizationAutomationMembers, postOrganizationAutomation, patchOrganizationAutomation, removeOrganizationAutomation, getOrganizationAutomationExecutions };
