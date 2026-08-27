const db = require('../config/database');
const service = require('../services/webhookEndpointService');
const { listWebhookEventTypes } = require('../services/outboundWebhookRegistry');

const organizationId = (req) => req.user.organizationId;
const listWebhooks = async (req, res, next) => { try { res.json({ success: true, data: await service.list({ organizationId: organizationId(req) }) }); } catch (error) { next(error); } };
const getWebhook = async (req, res, next) => { try { res.json({ success: true, data: await service.get({ organizationId: organizationId(req), id: req.params.webhookId }) }); } catch (error) { next(error); } };
const createWebhook = async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), (client) => service.create({ organizationId: organizationId(req), createdBy: req.user.id, input: req.body, client })); res.status(201).json({ success: true, data }); } catch (error) { next(error); } };
const updateWebhook = async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), (client) => service.update({ organizationId: organizationId(req), id: req.params.webhookId, input: req.body, client })); res.json({ success: true, data }); } catch (error) { next(error); } };
const getWebhookEvents = (_req, res) => res.json({ success: true, data: listWebhookEventTypes() });

module.exports = { listWebhooks, getWebhook, createWebhook, updateWebhook, getWebhookEvents };
