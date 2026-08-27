const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { tenantStore } = require('../middleware/tenantContext');
const { listTriggerCatalog, listActionCatalog } = require('../services/automationRegistry');
const { listConditionCapabilities } = require('../services/automationConditions');
const { listDelayCapabilities } = require('../services/automationDelays');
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
    const rules = await db.withTenantTransaction(organizationId, (client) => listRules({ organizationId, scope: 'ORGANIZATION', client }));
    res.json({ success: true, data: { rules, triggers: listTriggerCatalog(), actions: listActionCatalog(), conditionCapabilities: listConditionCapabilities(), delayCapabilities: listDelayCapabilities() } });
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

module.exports = { getAutomations, postAutomation, patchAutomation, removeAutomation, getAutomationExecutions, getOrganizationAutomations, postOrganizationAutomation, patchOrganizationAutomation, removeOrganizationAutomation, getOrganizationAutomationExecutions };
