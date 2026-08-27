const db = require('../config/database');
const service = require('../services/apiKeyService');
const organizationId = (req) => req.user.organizationId;
const listApiKeys = async (req, res, next) => { try { res.json({ success: true, data: await service.list({ organizationId: organizationId(req) }) }); } catch (error) { next(error); } };
const getApiKey = async (req, res, next) => { try { res.json({ success: true, data: await service.get({ organizationId: organizationId(req), id: req.params.apiKeyId }) }); } catch (error) { next(error); } };
const createApiKey = async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), (client) => service.create({ organizationId: organizationId(req), createdBy: req.user.id, input: req.body, client })); res.status(201).json({ success: true, data }); } catch (error) { next(error); } };
module.exports = { listApiKeys, getApiKey, createApiKey };
