const db = require('../config/database');
const service = require('../services/webhookEndpointService');
const deliveryService = require('../services/outboundWebhookDeliveryService');
const { listWebhookEventTypes } = require('../services/outboundWebhookRegistry');

const organizationId = (req) => req.user.organizationId;
const listWebhooks = async (req, res, next) => { try { res.json({ success: true, data: await service.list({ organizationId: organizationId(req) }) }); } catch (error) { next(error); } };
const getWebhook = async (req, res, next) => { try { res.json({ success: true, data: await service.get({ organizationId: organizationId(req), id: req.params.webhookId }) }); } catch (error) { next(error); } };
const createWebhook = async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), (client) => service.create({ organizationId: organizationId(req), createdBy: req.user.id, input: req.body, client })); res.status(201).json({ success: true, data }); } catch (error) { next(error); } };
const updateWebhook = async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), (client) => service.update({ organizationId: organizationId(req), id: req.params.webhookId, input: req.body, client })); res.json({ success: true, data }); } catch (error) { next(error); } };
const getWebhookEvents = (_req, res) => res.json({ success: true, data: listWebhookEventTypes() });
const listDeliveries = async (req, res, next) => { try { res.json({ success: true, data: await deliveryService.listDeliveries({ organizationId: organizationId(req), endpointId: req.params.webhookId, status: req.query.status }) }); } catch (error) { next(error); } };
const getDelivery = async (req, res, next) => { try { const data = await deliveryService.getDeliveryDetail({ organizationId: organizationId(req), endpointId: req.params.webhookId, deliveryId: req.params.deliveryId }); if (!data) return res.status(404).json({ success: false, error: { code: 'WEBHOOK_DELIVERY_NOT_FOUND' } }); return res.json({ success: true, data }); } catch (error) { next(error); } };
const retryDelivery = async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), (client) => deliveryService.requestManualRetry({ organizationId: organizationId(req), endpointId: req.params.webhookId, deliveryId: req.params.deliveryId, client })); if (!data) return res.status(409).json({ success: false, error: { code: 'WEBHOOK_DELIVERY_NOT_RETRYABLE' } }); return res.status(202).json({ success: true, data }); } catch (error) { next(error); } };
const rotateWebhookSecret = async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), (client) => service.rotateSecret({ organizationId: organizationId(req), id: req.params.webhookId, client })); res.json({ success: true, data }); } catch (error) { next(error); } };
const testWebhook = async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), async (client) => { const endpoint = await service.getDeliveryMaterial({ organizationId: organizationId(req), id: req.params.webhookId, client }); return deliveryService.createTestDelivery({ organizationId: organizationId(req), endpoint, createdBy: req.user.id, client }); }); res.status(202).json({ success: true, data }); } catch (error) { next(error); } };

module.exports = { listWebhooks, getWebhook, createWebhook, updateWebhook, getWebhookEvents, listDeliveries, getDelivery, retryDelivery, rotateWebhookSecret, testWebhook };
