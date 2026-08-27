const db = require('../config/database');
const service = require('../services/connectorService');

const organizationId = (req) => req.user.organizationId;
const withAudit = (req, details) => { req.auditDetails = details; };

const listDefinitions = async (_req, res) => res.json({ success: true, data: service.listConnectorDefinitions() });
const listInstallations = async (req, res, next) => { try { res.json({ success: true, data: await service.list({ organizationId: organizationId(req) }) }); } catch (error) { next(error); } };
const getInstallation = async (req, res, next) => { try { res.json({ success: true, data: await service.get({ organizationId: organizationId(req), id: req.params.connectorId }) }); } catch (error) { next(error); } };
const createInstallation = async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), (client) => service.create({ organizationId: organizationId(req), createdBy: req.user.id, input: req.body, client })); withAudit(req, { connectorKey: data.connectorKey, name: data.name, configurationKeys: data.configuration.keys }); res.status(201).json({ success: true, data }); } catch (error) { next(error); } };
const updateInstallation = async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), (client) => service.updateConfiguration({ organizationId: organizationId(req), id: req.params.connectorId, input: req.body, client })); withAudit(req, { connectorId: data.id, configurationKeys: data.configuration.keys }); res.json({ success: true, data }); } catch (error) { next(error); } };
const setDisabled = (disabled) => async (req, res, next) => { try { const data = await db.withTenantTransaction(organizationId(req), (client) => service.setDisabled({ organizationId: organizationId(req), id: req.params.connectorId, disabled, client })); withAudit(req, { connectorId: data.id, status: data.status }); res.json({ success: true, data }); } catch (error) { next(error); } };

module.exports = { listDefinitions, listInstallations, getInstallation, createInstallation, updateInstallation, disableInstallation: setDisabled(true), enableInstallation: setDisabled(false) };
