const db = require('../config/database');
const service = require('../services/integrationRequestService');
const organizationId = (req) => req.user.organizationId;
const listRequests = async (req, res, next) => { try { res.json({ success: true, data: await service.list({ organizationId: organizationId(req) }) }); } catch (error) { next(error); } };
const createRequest = async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), (client) => service.create({ organizationId: organizationId(req), createdBy: req.user.id, input: req.body, client })); req.auditDetails = { providerName: data.provider_name }; res.status(201).json({ success: true, data }); } catch (error) { next(error); } };
module.exports = { listRequests, createRequest };
