const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const { auditAction } = require('../middleware/audit');
const { getFeatureEntitlements, getBranding, updateBranding, verifyCustomDomain } = require('../controllers/organizationController');
const { getOrganizationDashboard, getOrganizationLogs, exportData } = require('../controllers/metricsController');
const { getSettings, updateSettings, verifyDomain, getLogs } = require('../controllers/organizationEmailController');
const { checkPlanFeature } = require('../middleware/checkLimits');
const { CLASSIFICATIONS, createStoredFile } = require('../services/storedFileService');
const { createEmergencyControl, getEmergencyControlState, revokeEmergencyControl } = require('../controllers/emergencyControlController');
const { getOrganizationAnalytics } = require('../controllers/organizationAnalyticsController');
const { validateRequest } = require('../middleware/validateRequest');
const { emergencyControlValidation, emergencyRevokeValidation } = require('../validation/requestSchemas');
const { listWebhooks, getWebhook, createWebhook, updateWebhook, getWebhookEvents, listDeliveries, getDelivery, retryDelivery, rotateWebhookSecret, testWebhook } = require('../controllers/webhookController');
const { getOrganizationAutomations, getOrganizationAutomationHistory, getOrganizationAutomationMembers, postOrganizationAutomation, patchOrganizationAutomation, removeOrganizationAutomation, getOrganizationAutomationExecutions } = require('../controllers/automationController');
const { listApiKeys, getApiKey, createApiKey, updateApiKey, revokeApiKey, rotateApiKey } = require('../controllers/apiKeyController');
const { listDefinitions, listInstallations, getInstallation, createInstallation, updateInstallation, disableInstallation, enableInstallation } = require('../controllers/connectorController');
const { listRequests, createRequest } = require('../controllers/integrationRequestController');
const { integrationRequestRateLimiter } = require('../middleware/rateLimiters');
const {
  listCredentials,
  issueCredential,
  reissueCredential,
  revokeProfileCredential,
} = require('../controllers/participantCredentialController');
const {
  listParticipantCredentialsValidation,
  issueParticipantCredentialValidation,
  reissueParticipantCredentialValidation,
  revokeParticipantCredentialValidation,
} = require('../validation/requestSchemas');
const participantCards = require('../controllers/participantCardController');
const cardTemplates = require('../controllers/cardTemplateController');
const cardTemplateValidation = require('../validation/cardTemplateSchemas');
const cardPrintJobs = require('../controllers/cardPrintJobController');
const cardPrintValidation = require('../validation/cardPrintJobSchemas');
const { metadata: getConnectorCredentialMetadata, save: saveConnectorCredential, disconnect: disconnectConnectorCredential, beginOAuth: beginConnectorOAuth, callback: connectorOAuthCallback } = require('../controllers/connectorCredentialController');
const { list: listConnectorExecutions, get: getConnectorExecution, enqueue: enqueueConnectorExecution, retry: retryConnectorExecution } = require('../controllers/connectorExecutionController');

// All organization settings routes require admin or superadmin role
router.use(requireAuth);
// tenantContext is now applied globally via app.js
router.use(requireRole('admin', 'superadmin', 'owner', 'saas_owner'));
router.use('/commission-payments', require('./commissionPayments').organization);
router.use('/operations/pending', require('./pendingOperations'));
router.use('/identity-review', require('./identityReview'));
router.use('/card-print-history', require('./cardPrintHistory'));
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  res.vary('Authorization');
  next();
});

router.get('/feature-entitlements', getFeatureEntitlements);
router.get('/participant-profiles/:profileId/credentials', requireRole('owner', 'admin'), validateRequest(listParticipantCredentialsValidation), listCredentials);
router.post('/participant-profiles/:profileId/credentials', requireRole('owner', 'admin'), validateRequest(issueParticipantCredentialValidation), issueCredential);
router.post('/participant-profiles/:profileId/credentials/reissue', requireRole('owner', 'admin'), validateRequest(reissueParticipantCredentialValidation), reissueCredential);
router.post('/participant-credentials/:credentialId/revoke', requireRole('owner', 'admin'), validateRequest(revokeParticipantCredentialValidation), revokeProfileCredential);
router.get('/card-settings', requireRole('owner', 'admin'), require('../controllers/cardDataController').getSettings);
router.put('/card-settings', requireRole('owner', 'admin'), validateRequest({ body: require('../validation/cardDataSchemas').cardSettingsSchema }), require('../controllers/cardDataController').updateSettings);
router.patch('/participants/:profileId/card-data', requireRole('owner', 'admin'), validateRequest({ params: require('../validation/requestSchemas').participantProfileValidation.params, body: require('../validation/cardDataSchemas').participantCardDataSchema }), require('../controllers/cardDataController').updateParticipant);
router.get('/participant-events', requireRole('owner', 'admin'), participantCards.listEvents);
router.get('/participants', requireRole('owner', 'admin'), validateRequest(require('../validation/requestSchemas').participantListValidation), participantCards.listParticipants);
router.get('/participants/:profileId', requireRole('owner', 'admin'), validateRequest(require('../validation/requestSchemas').participantProfileValidation), participantCards.getParticipant);
router.get('/participants/:profileId/print-readiness', requireRole('owner', 'admin'), validateRequest(require('../validation/requestSchemas').participantProfileValidation), participantCards.checkPrint);
router.use('/participants/:profileId/card-data-history',require('./cardDataAudit'));
router.post('/participants/:profileId/card/issue', requireRole('owner', 'admin'), validateRequest(require('../validation/requestSchemas').participantCardActionValidation), participantCards.issueCard);
router.post('/participants/:profileId/card/replace', requireRole('owner', 'admin'), validateRequest(require('../validation/requestSchemas').participantCardActionValidation), participantCards.replaceCard);
router.post('/participants/:profileId/card/printed', requireRole('owner', 'admin'), validateRequest(require('../validation/requestSchemas').participantCardActionValidation), participantCards.printCard);
router.post('/participants/:profileId/card/deliver', requireRole('owner', 'admin'), validateRequest(require('../validation/requestSchemas').participantCardActionValidation), participantCards.deliverCard);
router.post('/participants/:profileId/card/cancel', requireRole('owner', 'admin'), validateRequest(require('../validation/requestSchemas').participantCardActionValidation), participantCards.cancelCard);
router.post('/participants/:profileId/card/credential/revoke', requireRole('owner', 'admin'), validateRequest(require('../validation/requestSchemas').participantCardActionValidation), participantCards.revokeCredential);
router.get('/card-templates/capabilities', requireRole('owner', 'admin'), (_req, res) => res.json({ success: true, data: { artworkVersion: 2, shapes: require('../validation/cardTemplateSchemas').cardDecorationShapes } }));
router.get('/card-templates/active', requireRole('owner', 'admin'), cardTemplates.getActive);
router.get('/card-templates', requireRole('owner', 'admin'), cardTemplates.list);
router.post('/card-templates', requireRole('owner', 'admin'), validateRequest({ body: cardTemplateValidation.cardTemplateCreateSchema }), cardTemplates.create);
router.get('/card-templates/:templateId', requireRole('owner', 'admin'), validateRequest({ params: cardTemplateValidation.cardTemplateIdSchema }), cardTemplates.get);
router.patch('/card-templates/:templateId', requireRole('owner', 'admin'), validateRequest({ params: cardTemplateValidation.cardTemplateIdSchema, body: cardTemplateValidation.cardTemplateUpdateSchema }), cardTemplates.update);
router.post('/card-templates/:templateId/publish', requireRole('owner', 'admin'), validateRequest({ params: cardTemplateValidation.cardTemplateIdSchema }), cardTemplates.publish);
router.post('/card-templates/:templateId/archive', requireRole('owner', 'admin'), validateRequest({ params: cardTemplateValidation.cardTemplateIdSchema }), cardTemplates.archive);
router.delete('/card-templates/:templateId', requireRole('owner', 'admin'), validateRequest({ params: cardTemplateValidation.cardTemplateIdSchema }), cardTemplates.remove);
router.get('/card-templates/:templateId/versions', requireRole('owner', 'admin'), validateRequest({ params: cardTemplateValidation.cardTemplateIdSchema }), cardTemplates.listVersions);
router.get('/card-templates/:templateId/versions/:versionId', requireRole('owner', 'admin'), validateRequest({ params: cardTemplateValidation.cardTemplateVersionParamsSchema }), cardTemplates.getVersion);
router.post('/card-print-jobs/preflight', requireRole('owner', 'admin'), validateRequest({ body: cardPrintValidation.preflightBody }), cardPrintJobs.preflight);
router.post('/card-print-jobs', requireRole('owner', 'admin'), validateRequest({ body: cardPrintValidation.createBody }), cardPrintJobs.create);
router.get('/card-print-jobs/:jobId', requireRole('owner', 'admin'), validateRequest({ params: cardPrintValidation.jobParams }), cardPrintJobs.get);
router.post('/card-print-jobs/:jobId/prepare', requireRole('owner', 'admin'), validateRequest({ params: cardPrintValidation.jobParams }), cardPrintJobs.prepare);
router.get('/card-print-jobs/:jobId/download', requireRole('owner', 'admin'), validateRequest({ params: cardPrintValidation.jobParams }), cardPrintJobs.download);
router.post('/card-print-jobs/:jobId/complete', requireRole('owner', 'admin'), validateRequest({ params: cardPrintValidation.jobParams }), cardPrintJobs.complete);
router.get('/automations', checkPlanFeature('ADVANCED_AUTOMATIONS'), getOrganizationAutomations);
router.get('/automations/history', checkPlanFeature('ADVANCED_AUTOMATIONS'), getOrganizationAutomationHistory);
router.get('/automations/members', checkPlanFeature('ADVANCED_AUTOMATIONS'), getOrganizationAutomationMembers);
router.post('/automations', checkPlanFeature('ADVANCED_AUTOMATIONS'), auditAction({ action: 'organization_automation.created', entity: 'automation' }), postOrganizationAutomation);
router.patch('/automations/:automationId', checkPlanFeature('ADVANCED_AUTOMATIONS'), auditAction({ action: 'organization_automation.updated', entity: 'automation', getEntityId: (req) => req.params.automationId }), patchOrganizationAutomation);
router.delete('/automations/:automationId', checkPlanFeature('ADVANCED_AUTOMATIONS'), auditAction({ action: 'organization_automation.deleted', entity: 'automation', getEntityId: (req) => req.params.automationId }), removeOrganizationAutomation);
router.get('/automations/:automationId/executions', checkPlanFeature('ADVANCED_AUTOMATIONS'), getOrganizationAutomationExecutions);
router.get('/webhooks/events', checkPlanFeature('OUTBOUND_WEBHOOKS'), getWebhookEvents);
router.get('/api-keys', checkPlanFeature('CUSTOM_INTEGRATIONS'), listApiKeys);
router.post('/api-keys', checkPlanFeature('CUSTOM_INTEGRATIONS'), auditAction({ action: 'api_key.created', entity: 'organization_api_key' }), createApiKey);
router.get('/api-keys/:apiKeyId', checkPlanFeature('CUSTOM_INTEGRATIONS'), getApiKey);
router.patch('/api-keys/:apiKeyId', checkPlanFeature('CUSTOM_INTEGRATIONS'), auditAction({ action: 'api_key.updated', entity: 'organization_api_key', getEntityId: (req) => req.params.apiKeyId }), updateApiKey);
router.post('/api-keys/:apiKeyId/rotate', checkPlanFeature('CUSTOM_INTEGRATIONS'), auditAction({ action: 'api_key.rotated', entity: 'organization_api_key', getEntityId: (req) => req.params.apiKeyId }), rotateApiKey);
router.post('/api-keys/:apiKeyId/revoke', checkPlanFeature('CUSTOM_INTEGRATIONS'), auditAction({ action: 'api_key.revoked', entity: 'organization_api_key', getEntityId: (req) => req.params.apiKeyId }), revokeApiKey);
router.get('/connectors/definitions', checkPlanFeature('CUSTOM_INTEGRATIONS'), listDefinitions);
router.get('/connectors', checkPlanFeature('CUSTOM_INTEGRATIONS'), listInstallations);
router.get('/connectors/:connectorId', checkPlanFeature('CUSTOM_INTEGRATIONS'), getInstallation);
router.post('/connectors', checkPlanFeature('CUSTOM_INTEGRATIONS'), auditAction({ action: 'connector.created', entity: 'organization_connector_installation' }), createInstallation);
router.patch('/connectors/:connectorId', checkPlanFeature('CUSTOM_INTEGRATIONS'), auditAction({ action: 'connector.updated', entity: 'organization_connector_installation', getEntityId: (req) => req.params.connectorId }), updateInstallation);
router.post('/connectors/:connectorId/enable', checkPlanFeature('CUSTOM_INTEGRATIONS'), auditAction({ action: 'connector.enabled', entity: 'organization_connector_installation', getEntityId: (req) => req.params.connectorId }), enableInstallation);
router.post('/connectors/:connectorId/disable', checkPlanFeature('CUSTOM_INTEGRATIONS'), auditAction({ action: 'connector.disabled', entity: 'organization_connector_installation', getEntityId: (req) => req.params.connectorId }), disableInstallation);
router.get('/integration-requests', checkPlanFeature('CUSTOM_INTEGRATIONS'), listRequests);
router.post('/integration-requests', checkPlanFeature('CUSTOM_INTEGRATIONS'), integrationRequestRateLimiter, auditAction({ action: 'integration_request.created', entity: 'organization_integration_request' }), createRequest);
router.get('/connectors/:connectorId/credentials', checkPlanFeature('CUSTOM_INTEGRATIONS'), getConnectorCredentialMetadata);
router.post('/connectors/:connectorId/credentials', checkPlanFeature('CUSTOM_INTEGRATIONS'), auditAction({ action: 'connector.credentials_replaced', entity: 'connector_credentials', getEntityId: (req) => req.params.connectorId }), saveConnectorCredential);
router.delete('/connectors/:connectorId/credentials', checkPlanFeature('CUSTOM_INTEGRATIONS'), auditAction({ action: 'connector.disconnected', entity: 'connector_credentials', getEntityId: (req) => req.params.connectorId }), disconnectConnectorCredential);
router.post('/connectors/:connectorId/oauth/start', checkPlanFeature('CUSTOM_INTEGRATIONS'), beginConnectorOAuth);
router.post('/connectors/:connectorId/oauth/callback', checkPlanFeature('CUSTOM_INTEGRATIONS'), connectorOAuthCallback);
router.get('/connectors/:connectorId/executions', checkPlanFeature('CUSTOM_INTEGRATIONS'), listConnectorExecutions);
router.get('/connectors/:connectorId/executions/:executionId', checkPlanFeature('CUSTOM_INTEGRATIONS'), getConnectorExecution);
router.post('/connectors/:connectorId/executions', checkPlanFeature('CUSTOM_INTEGRATIONS'), enqueueConnectorExecution);
router.post('/connectors/:connectorId/executions/:executionId/retry', checkPlanFeature('CUSTOM_INTEGRATIONS'), retryConnectorExecution);
router.get('/webhooks', checkPlanFeature('OUTBOUND_WEBHOOKS'), listWebhooks);
router.post('/webhooks', checkPlanFeature('OUTBOUND_WEBHOOKS'), auditAction({ action: 'create_webhook_endpoint', entity: 'webhook_endpoint' }), createWebhook);
router.get('/webhooks/:webhookId', checkPlanFeature('OUTBOUND_WEBHOOKS'), getWebhook);
router.patch('/webhooks/:webhookId', checkPlanFeature('OUTBOUND_WEBHOOKS'), auditAction({ action: 'update_webhook_endpoint', entity: 'webhook_endpoint', getEntityId: (req) => req.params.webhookId }), updateWebhook);
router.post('/webhooks/:webhookId/rotate-secret', checkPlanFeature('OUTBOUND_WEBHOOKS'), auditAction({ action: 'rotate_webhook_secret', entity: 'webhook_endpoint', getEntityId: (req) => req.params.webhookId }), rotateWebhookSecret);
router.post('/webhooks/:webhookId/test', checkPlanFeature('OUTBOUND_WEBHOOKS'), auditAction({ action: 'test_webhook_endpoint', entity: 'webhook_endpoint', getEntityId: (req) => req.params.webhookId }), testWebhook);
router.get('/webhooks/:webhookId/deliveries', checkPlanFeature('OUTBOUND_WEBHOOKS'), listDeliveries);
router.get('/webhooks/:webhookId/deliveries/:deliveryId', checkPlanFeature('OUTBOUND_WEBHOOKS'), getDelivery);
router.post('/webhooks/:webhookId/deliveries/:deliveryId/retry', checkPlanFeature('OUTBOUND_WEBHOOKS'), auditAction({ action: 'retry_webhook_delivery', entity: 'webhook_delivery', getEntityId: (req) => req.params.deliveryId }), retryDelivery);
router.get('/reports/analytics', checkPlanFeature('ADVANCED_ANALYTICS'), getOrganizationAnalytics);

router.get('/emergency-controls', getEmergencyControlState);
router.post('/emergency-controls', (req, _res, next) => { req.body.scope = 'organization'; next(); }, validateRequest(emergencyControlValidation), auditAction({ action: 'activate_emergency_control', entity: 'emergency_control' }), createEmergencyControl);
router.post('/emergency-controls/:controlId/revoke', (req, _res, next) => { req.emergencyScope = 'organization'; next(); }, validateRequest(emergencyRevokeValidation), auditAction({ action: 'revoke_emergency_control', entity: 'emergency_control' }), revokeEmergencyControl);

const { uploadMiddleware, validateImageUpload, uploadToCloud } = require('../middleware/upload');

router.get('/branding', getBranding);
router.put('/branding', auditAction({ action: 'update_branding', entity: 'organization' }), updateBranding);
router.post('/domain/verify', auditAction({ action: 'verify_custom_domain', entity: 'organization' }), verifyCustomDomain);

router.post('/branding/upload-logo', uploadMiddleware.single('file'), validateImageUpload, uploadToCloud, async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const logoUrl = req.file.publicUrl; // Set by uploadToCloud
    const db = require('../config/database');
    await db.withTenantTransaction(organizationId, async (client) => {
      const orgRes = await client.query('SELECT branding FROM organizations WHERE id = $1 FOR UPDATE', [organizationId]);
      const branding = orgRes.rows[0]?.branding || {};
      branding.logo_url = logoUrl;
      await client.query('UPDATE organizations SET branding = $1, updated_at = NOW() WHERE id = $2', [branding, organizationId]);
      await createStoredFile({
        organizationId,
        storageProvider: req.file.storageProvider || (process.env.STORAGE_PROVIDER || 'local').toLowerCase(),
        objectKey: req.file.storageKey,
        classification: CLASSIFICATIONS.PUBLIC_ASSET,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        createdBy: req.user.id,
        client,
      });
    });
    req.file.storagePersisted = true;
    res.json({ success: true, data: { logo_url: logoUrl } });
  } catch (err) {
    next(err);
  }
});

router.get('/email/settings', getSettings);
router.put('/email/settings', checkPlanFeature('CUSTOM_EMAIL_SENDER'), auditAction({ action: 'update_email_settings', entity: 'organization' }), updateSettings);
router.post('/email/verify-domain', checkPlanFeature('CUSTOM_EMAIL_SENDER'), auditAction({ action: 'verify_email_domain', entity: 'organization' }), verifyDomain);
router.get('/email/logs', getLogs);

const { listOrganizationPayments } = require('../controllers/organizationPaymentsController');
const financialController = require('../controllers/organizationFinancialController');
const feeReportController = require('../controllers/mercadoPagoFeeReportController');
const multer = require('multer');
const feeReportUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
router.get('/billing/payments', listOrganizationPayments);
router.get('/billing/financial-summary', financialController.getOrganizationFinancialSummary);
router.get('/billing/mercadopago/fee-reports', requireRole('owner', 'admin'), feeReportController.listImports);
router.get('/billing/mercadopago/fee-reports/:importId/movements', requireRole('owner', 'admin'), feeReportController.listMovements);
router.post('/billing/mercadopago/fee-reports', requireRole('owner', 'admin'), feeReportUpload.single('file'), auditAction({ action: 'import_mercadopago_fee_report', entity: 'mercadopago_fee_report' }), feeReportController.importReport);
router.get('/billing/disputes', requireRole('owner', 'admin'), financialController.listOrganizationPaymentDisputes);
router.post('/billing/payments/:registrationId/refresh', requireRole('owner', 'admin'), financialController.refreshOrganizationPayment);
router.get('/billing/cases', financialController.listOrganizationCases);
router.post('/billing/cases', requireRole('owner', 'admin'), financialController.createOrganizationCase);
router.get('/billing/cases/:caseId', financialController.getOrganizationCase);
router.post('/billing/cases/:caseId/messages', financialController.addOrganizationCaseMessage);

// Metrics Dashboard & Export
router.get('/metrics/dashboard', getOrganizationDashboard);
router.get('/metrics/logs', getOrganizationLogs);
router.get('/metrics/export', checkPlanFeature('ADVANCED_EXPORTS', { when: (req) => req.query.format === 'xlsx' }), exportData);

const oauthController = require('../controllers/oauthController');
const { PAYMENTS_ENABLED } = require('../config/env');
const paymentsUnavailable = (_req, res, next) => PAYMENTS_ENABLED ? next()
  : res.status(503).json({ success: false, error: { code: 'PAYMENTS_UNAVAILABLE', message: 'Los pagos no están disponibles en este momento.' } });
router.get('/billing/mercadopago/auth-url', requireRole('owner', 'admin'), paymentsUnavailable, oauthController.getMpAuthUrl);
router.post('/billing/mercadopago/callback', requireRole('owner', 'admin'), paymentsUnavailable, oauthController.mpCallback);
router.delete('/billing/mercadopago/disconnect', requireRole('owner', 'admin'), oauthController.disconnectMp);
router.get('/billing/mercadopago/status', requireRole('owner', 'admin'), oauthController.getMpStatus);

module.exports = router;
