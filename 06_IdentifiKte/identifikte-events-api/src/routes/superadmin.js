const express = require('express');
const router = express.Router();
const systemSettingsController = require('../controllers/systemSettingsController');
const { requireAuth, requireRole } = require('../middleware/auth');
const apicache = require('apicache');
const { auditAction } = require('../middleware/audit');
const { getSuperAdminDashboard, exportData } = require('../controllers/metricsController');
const cache = apicache.middleware;
const { checkLimits } = require('../middleware/checkLimits');
const {
  getSuperadminAdmins,
  getAdminAccount,
  runAdminAccountAction,
  getAllEvents,
  openEventOperation,
  createEvent,
  updateEvent,
  deleteEvent,
  getStats,
  getAuditLogs,
  createAdmin,
  updateAdmin,
  toggleAdminStatus,
  getOrganizations,
  getPlatformHealth,
  createOrganization,
  updateOrganization,
  toggleOrganizationStatus,
  deleteOrganization,
  createOwner,
} = require('../controllers/superadminController');
const { getSuperadminFinanceDashboard, exportSuperadminFinanceDashboard, getSuperadminPlatformDashboard, exportSuperadminPlatformDashboard, getOwnerFinanceDashboard, exportOwnerFinanceDashboard, getFinanceExportStatus } = require('../controllers/financeController');
const { getPlans, createPlan, assignPlanToOrg, getSaaSBillingMetrics, getInvoicesRequiringCurrency, assignHistoricalInvoiceCurrency } = require('../controllers/saasSuperadminController');
const { validateRequest } = require('../middleware/validateRequest');
const {
  getAllEventsValidation,
  getSuperadminAdminsValidation,
  getSuperadminPlatformDashboardValidation,
  getAdminAccountValidation,
  adminAccountActionValidation,
  createEventValidation,
  updateEventValidation,
  deleteEventValidation,
  getAuditLogsValidation,
  exportFinanceDashboardValidation,
  createAdminValidation,
  updateAdminValidation,
  toggleAdminStatusValidation,
  createOrganizationValidation,
  createOwnerValidation,
  updateSystemSettingsValidation,
} = require('../validation/requestSchemas');

const onlySuperadmin = requireRole('superadmin');
const { createEmergencyControl, getEmergencyControlState, revokeEmergencyControl } = require('../controllers/emergencyControlController');
const financialSupportController = require('../controllers/organizationFinancialController');

router.use(requireAuth);
router.use('/operations/pending', onlySuperadmin, require('./pendingOperations'));
router.use('/commission-payments', require('./commissionPayments').superadmin);

router.get('/emergency-controls', onlySuperadmin, getEmergencyControlState);
router.post('/emergency-controls', onlySuperadmin, validateRequest(require('../validation/requestSchemas').emergencyControlValidation), auditAction({ action: 'activate_emergency_control', entity: 'emergency_control' }), createEmergencyControl);
router.post('/emergency-controls/:controlId/revoke', onlySuperadmin, validateRequest(require('../validation/requestSchemas').emergencyRevokeValidation), auditAction({ action: 'revoke_emergency_control', entity: 'emergency_control' }), revokeEmergencyControl);

router.get('/stats', requireRole('superadmin', 'admin', 'owner'), getStats);
router.get('/finance-dashboard', onlySuperadmin, getSuperadminFinanceDashboard);
router.get('/finance/incidents', onlySuperadmin, financialSupportController.listSuperadminFinancialCases);
router.patch('/finance/incidents/:caseId', onlySuperadmin, auditAction({ action: 'update_financial_support_case', entity: 'financial_support_case', getEntityId: (req) => req.params.caseId }), financialSupportController.updateSuperadminFinancialCase);
router.get('/platform-dashboard', onlySuperadmin, validateRequest(getSuperadminPlatformDashboardValidation), getSuperadminPlatformDashboard);
router.get('/platform-dashboard/export', onlySuperadmin, validateRequest(getSuperadminPlatformDashboardValidation), exportSuperadminPlatformDashboard);
router.get('/owner-finance-dashboard', requireRole('superadmin', 'admin', 'owner'), getOwnerFinanceDashboard);
router.get('/owner-finance-dashboard/export', requireRole('superadmin', 'admin', 'owner'), validateRequest(exportFinanceDashboardValidation), exportOwnerFinanceDashboard);
router.get('/finance-export/status/:jobId', requireRole('superadmin', 'admin', 'owner'), getFinanceExportStatus);
router.get('/finance-dashboard/export', onlySuperadmin, validateRequest(exportFinanceDashboardValidation), exportSuperadminFinanceDashboard);
router.get('/admins', onlySuperadmin, validateRequest(getSuperadminAdminsValidation), getSuperadminAdmins);
router.post('/admins', onlySuperadmin, validateRequest(createAdminValidation), auditAction({ action: 'create_admin', entity: 'admin', getEntityId: (req, res) => res.locals?.adminId }), createAdmin);
router.get('/admins/:id/account', onlySuperadmin, validateRequest(getAdminAccountValidation), getAdminAccount);
router.post('/admins/:id/actions', onlySuperadmin, validateRequest(adminAccountActionValidation), auditAction({ action: 'superadmin_admin_account_action', entity: 'admin', getEntityId: (req) => req.params.id }), runAdminAccountAction);
router.patch('/admins/:id', onlySuperadmin, validateRequest(updateAdminValidation), auditAction({ action: 'edit_admin', entity: 'admin', getEntityId: (req) => req.params.id }), updateAdmin);
router.delete('/admins/:id', onlySuperadmin, validateRequest(toggleAdminStatusValidation), auditAction({ action: 'toggle_admin_status', entity: 'admin', getEntityId: (req) => req.params.id }), toggleAdminStatus);

// Organization endpoints
router.get('/organizations', onlySuperadmin, getOrganizations);
router.get('/platform-health', onlySuperadmin, getPlatformHealth);
router.post('/organizations', onlySuperadmin, validateRequest(createOrganizationValidation), auditAction({ action: 'create_organization', entity: 'organization' }), createOrganization);
router.patch('/organizations/:id', onlySuperadmin, auditAction({ action: 'edit_organization', entity: 'organization', getEntityId: (req) => req.params.id }), updateOrganization);
router.patch('/organizations/:id/status', onlySuperadmin, auditAction({ action: 'toggle_organization_status', entity: 'organization', getEntityId: (req) => req.params.id }), toggleOrganizationStatus);
router.delete('/organizations/:id', onlySuperadmin, auditAction({ action: 'delete_organization', entity: 'organization', getEntityId: (req) => req.params.id }), deleteOrganization);
router.post('/organizations/:id/owner', onlySuperadmin, validateRequest(createOwnerValidation), auditAction({ action: 'create_owner', entity: 'admin', getEntityId: (req) => req.params.id }), createOwner);

// Metrics Dashboard
router.get('/metrics/dashboard', onlySuperadmin, cache('15 minutes'), getSuperAdminDashboard);
router.get('/metrics/export', onlySuperadmin, exportData);

// SaaS endpoints
router.get('/saas/plans', onlySuperadmin, getPlans);
router.post('/saas/plans', onlySuperadmin, createPlan);
router.post('/saas/organizations/:organizationId/plan', onlySuperadmin, assignPlanToOrg);
router.get('/saas/billing/metrics', onlySuperadmin, getSaaSBillingMetrics);
router.get('/saas/billing/invoices/unknown-currency', onlySuperadmin, getInvoicesRequiringCurrency);
router.patch('/saas/billing/invoices/:invoiceId/currency', onlySuperadmin, assignHistoricalInvoiceCurrency);

router.get('/events', requireRole('superadmin', 'admin', 'owner'), validateRequest(getAllEventsValidation), getAllEvents);
router.post('/events/:eventId/open-operation', onlySuperadmin, validateRequest(deleteEventValidation), auditAction({
  action: 'superadmin_open_event_operation',
  entity: 'event',
  getEntityId: (req) => req.params.eventId,
  getEventId: (req) => req.params.eventId,
}), openEventOperation);
router.get('/audit-logs', onlySuperadmin, validateRequest(getAuditLogsValidation), getAuditLogs);
router.post('/events', requireRole('superadmin', 'admin', 'owner'), checkLimits('events'), validateRequest(createEventValidation), auditAction({ action: 'create_event', entity: 'event' }), createEvent);
router.patch('/events/:eventId', requireRole('superadmin', 'admin', 'owner'), validateRequest(updateEventValidation), auditAction({ action: 'edit_event', entity: 'event', getEntityId: (req) => req.params.eventId }), updateEvent);
router.delete('/events/:eventId', requireRole('superadmin', 'admin', 'owner'), validateRequest(deleteEventValidation), auditAction({ action: 'archive_event', entity: 'event', getEntityId: (req) => req.params.eventId }), deleteEvent);

// Settings routes
router.get('/settings', onlySuperadmin, systemSettingsController.getSettings);
router.put('/settings', onlySuperadmin, validateRequest(updateSystemSettingsValidation), auditAction({ action: 'update_platform_settings', entity: 'platform_settings' }), systemSettingsController.updateSettings);
router.post('/settings/credentials', onlySuperadmin, auditAction({ action: 'rotate_platform_credential', entity: 'platform_settings' }), systemSettingsController.updateCredential);
router.post('/settings/credentials/validate', onlySuperadmin, auditAction({ action: 'validate_platform_credential', entity: 'platform_settings' }), systemSettingsController.validateCredential);

module.exports = router;
