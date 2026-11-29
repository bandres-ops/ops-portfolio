const express = require('express');
const router = express.Router({ mergeParams: true });
const { requireAuth, requireEventAccess, requirePermission, requireStaffAccess, requireRole, PERMISSIONS } = require('../middleware/auth');
const { auditAction } = require('../middleware/audit');
const { checkLimits, checkPlanFeature } = require('../middleware/checkLimits');
const {
  getRegistrations,
  getRegistrationDetail,
  createManualRegistrationController,
  markPaid,
  resendRegistrationQr,
  scanRegistration,
  getOfflineScannerCache,
  cancelRegistration,
  refundRegistration,
  deleteRegistration,
  getEventStats,
  getAdvancedEventAnalytics,
  getEventCheckpoints,
  updateEventCheckpoints,
  getEventSettings,
  updateEventSettings,
  uploadEventLogo,
  auditMedicalReveal,
  getEventAuditLogs,
  getRegistrationHistory,
  getRegistrationTransfersHistory,
  rejectRegistration,
  updateRegistrationEmail,
} = require('../controllers/adminController');
const {
  getVendorProfile,
  chargeWallet,
  getVendors,
  createVendor,
  deleteVendor,
} = require('../controllers/cashlessController');
const { getEventFinanceDashboard } = require('../controllers/financeController');
const {
  exportRegistrations,
  exportPayments,
  exportStaff,
  exportCheckins,
} = require('../controllers/exportController');
const { importRegistrations } = require('../controllers/importController');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const { validateRegistrationImportUpload } = require('../middleware/registrationImportUpload');
const { uploadMiddleware, validateMagicBytes, validateImageUpload, uploadToCloud } = require('../middleware/upload');
const {
  getEventRegistrationFormSchema,
  updateEventRegistrationFormSchema,
} = require('../controllers/eventFormController');
const { getStaff, addStaff, updateStaff, removeStaff, hardDeleteStaff, resetStaffPassword } = require('../controllers/staffController');
const { postLocation, getLocations } = require('../controllers/locationController');
const { postPresenceHeartbeat } = require('../controllers/presenceController');
const { getEventEntitlements } = require('../controllers/eventEntitlementController');
const { validateRequest } = require('../middleware/validateRequest');
const { linkRegistrationProfile } = require('../controllers/registrationProfileLinkController');
const attendanceControls = require('../controllers/attendanceControlController');
const publicEventPage = require('../controllers/publicEventPageController');
const {
  getRegistrationsValidation,
  getEventStatsValidation,
  getEventFinanceDashboardValidation,
  exportRegistrationsValidation,
  exportPaymentsValidation,
  exportStaffValidation,
  exportCheckinsValidation,
  markPaidValidation,
  createManualRegistrationValidation,
  scanRegistrationValidation,
  cancelRegistrationValidation,
  refundRegistrationValidation,
  resendRegistrationQrValidation,
  getEventFormSchemaValidation,
  updateEventFormSchemaValidation,
  getStaffValidation,
  addStaffValidation,
  updateStaffValidation,
  removeStaffValidation,
  postLocationValidation,
  getLocationsValidation,
  attendanceControlListValidation,
  attendanceControlCreateValidation,
  attendanceControlActionValidation,
  attendanceControlUpdateValidation,
  attendanceRosterListValidation,
  attendanceRosterAddValidation,
  attendanceRosterEntryValidation,
  attendancePresenceValidation,
  attendanceScanValidation,
  attendanceParticipantHistoryValidation,
  attendanceIncidentListValidation,
  attendanceIncidentCreateValidation,
  attendanceIncidentUpdateValidation,
  linkRegistrationProfileValidation,
} = require('../validation/requestSchemas');
const { emergencyControlValidation, emergencyRevokeValidation } = require('../validation/requestSchemas');
const { createEmergencyControl, getEmergencyControlState, revokeEmergencyControl } = require('../controllers/emergencyControlController');
const { getAutomations, postAutomation, patchAutomation, removeAutomation, getAutomationExecutions } = require('../controllers/automationController');
const { getOperationsOverview } = require('../controllers/operationsController');
const { getStaffOperationalAnalytics, getGpsOperationalAnalytics, getCheckpointOperationalAnalytics, getRouteOperationalAnalytics, getVehicleOperationalAnalytics, getIncidentOperationalAnalytics, getOperationalAnalyticsSummary } = require('../controllers/operationalAnalyticsController');
const { getOperationalSummary, getOperationalSummaryStatus, getOperationalSummarySnapshots, getOperationalSummarySnapshot, finalizeOperationalSummary, recomputeOperationalSummary, exportOperationalSummary } = require('../controllers/operationalSummaryController');
const { getPostEventReportPreview, getPostEventReportReadiness } = require('../controllers/postEventReportController');
const { listSnapshots: listPostEventReportSnapshots, createSnapshot: createPostEventReportSnapshot, getSnapshot: getPostEventReportSnapshot, previewSnapshot: previewPostEventReportSnapshot, downloadSnapshot: downloadPostEventReportSnapshot } = require('../controllers/postEventReportSnapshotController');
const { getWorkflow: getPostEventReportWorkflow, retryWorkflow: retryPostEventReportWorkflow } = require('../controllers/postEventReportWorkflowController');
const { listDeliveries: listPostEventReportDeliveries, getDelivery: getPostEventReportDelivery, manualResend: manualResendPostEventReport } = require('../controllers/postEventReportDeliveryController');
const { getIncidents, getIncidentById, postIncident, patchIncident } = require('../controllers/incidentController');
const { getEvidence, postEvidence, removeEvidence, getEvidenceAccess, validateIncidentEvidenceFile } = require('../controllers/incidentEvidenceController');
const { getOperationalTimeline } = require('../controllers/operationalTimelineController');
const { getAlerts, getAlertById, acknowledgeAlert, resolveAlert, assignAlert } = require('../controllers/alertCenterController');
const { getRoutes, getRoute, postRoute, patchRoute, deleteRoute, activateRoute, completeRoute, cancelRoute, assignStaff, unassignStaff } = require('../controllers/routeController');
const { getVehicles, getVehicle, getVehiclePositions, getVehicleHistory, getVehicleStops, createVehicle, updateVehicle } = require('../controllers/vehicleController');
const { getVehicleAlertRule, saveVehicleAlertRule } = require('../controllers/vehicleOfflineAlertController');

router.use('/:eventId', requireAuth, requireEventAccess);
router.get('/:eventId/readiness', requireRole('owner', 'admin', 'superadmin'), requirePermission(PERMISSIONS.EVENT_STATS_READ),
  validateRequest({ params: require('../controllers/eventReadinessController').params }), require('../controllers/eventReadinessController').get);

router.get('/:eventId/public-page', requireRole('owner', 'admin'), publicEventPage.getAdminPage);
router.patch('/:eventId/public-page', requireRole('owner', 'admin'), auditAction({ action: 'public_event_page.draft_updated', entity: 'public_event_page', getEventId: (req) => req.params.eventId }), publicEventPage.saveDraft);
router.post('/:eventId/public-page/upload-cover', requireRole('owner', 'admin'), uploadMiddleware.single('file'), validateImageUpload, uploadToCloud, publicEventPage.uploadCover);
router.post('/:eventId/public-page/route/calculate', requireRole('owner', 'admin'), auditAction({ action: 'public_event_page.route_calculated', entity: 'public_event_page', getEventId: (req) => req.params.eventId }), publicEventPage.calculateRoute);
router.post('/:eventId/public-page/publish', requireRole('owner', 'admin'), auditAction({ action: 'public_event_page.published', entity: 'public_event_page', getEventId: (req) => req.params.eventId }), publicEventPage.publish);
router.post('/:eventId/public-page/unpublish', requireRole('owner', 'admin'), auditAction({ action: 'public_event_page.unpublished', entity: 'public_event_page', getEventId: (req) => req.params.eventId }), publicEventPage.unpublish);

router.get('/:eventId/emergency-control', getEmergencyControlState);
router.get('/:eventId/feature-entitlements', getEventEntitlements);
router.get('/:eventId/operations/overview', requirePermission(PERMISSIONS.LOCATION_READ), checkPlanFeature('LIVE_OPERATIONS'), getOperationsOverview);
router.get('/:eventId/operational-analytics/summary', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), getOperationalAnalyticsSummary);
router.get('/:eventId/operational-summary', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), getOperationalSummary);
router.get('/:eventId/operational-summary/status', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), getOperationalSummaryStatus);
router.get('/:eventId/operational-summary/snapshots', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), getOperationalSummarySnapshots);
router.get('/:eventId/operational-summary/snapshots/:snapshotId', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), getOperationalSummarySnapshot);
router.post('/:eventId/operational-summary/finalize', requireRole('owner', 'admin'), checkPlanFeature('OPERATIONAL_ANALYTICS'), auditAction({ action: 'operational_summary.finalized', entity: 'operational_analytics_snapshot', getEventId: (req) => req.params.eventId }), finalizeOperationalSummary);
router.post('/:eventId/operational-summary/recompute', requireRole('owner', 'admin'), checkPlanFeature('OPERATIONAL_ANALYTICS'), auditAction({ action: 'operational_summary.recomputed', entity: 'operational_analytics_snapshot', getEventId: (req) => req.params.eventId }), recomputeOperationalSummary);
router.get('/:eventId/operational-summary/export', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), exportOperationalSummary);
router.get('/:eventId/post-event-report/readiness', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), getPostEventReportReadiness);
router.get('/:eventId/post-event-report/preview', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), getPostEventReportPreview);
router.get('/:eventId/post-event-report/workflow', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), getPostEventReportWorkflow);
router.post('/:eventId/post-event-report/workflow/retry', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), auditAction({ action: 'post_event_report.workflow_retried', entity: 'post_event_report_workflow', getEventId: (req) => req.params.eventId }), retryPostEventReportWorkflow);
router.get('/:eventId/post-event-report/deliveries', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), listPostEventReportDeliveries);
router.get('/:eventId/post-event-report/deliveries/:deliveryId', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), getPostEventReportDelivery);
router.post('/:eventId/post-event-report/deliveries/:deliveryId/resend', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), auditAction({ action: 'post_event_report.delivery_resend', entity: 'post_event_report_delivery', getEntityId: (req) => req.params.deliveryId, getEventId: (req) => req.params.eventId }), manualResendPostEventReport);
router.get('/:eventId/post-event-report/snapshots', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), listPostEventReportSnapshots);
router.post('/:eventId/post-event-report/snapshots', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), auditAction({ action: 'post_event_report.snapshot_created', entity: 'post_event_report_snapshot', getEventId: (req) => req.params.eventId }), createPostEventReportSnapshot);
router.get('/:eventId/post-event-report/snapshots/:snapshotId/preview', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), previewPostEventReportSnapshot);
router.get('/:eventId/post-event-report/snapshots/:snapshotId/download', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), downloadPostEventReportSnapshot);
router.get('/:eventId/post-event-report/snapshots/:snapshotId', requireRole('owner', 'admin'), requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), getPostEventReportSnapshot);
router.get('/:eventId/operational-analytics/staff', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), getStaffOperationalAnalytics);
router.get('/:eventId/operational-analytics/gps', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), getGpsOperationalAnalytics);
router.get('/:eventId/operational-analytics/checkpoints', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), getCheckpointOperationalAnalytics);
router.get('/:eventId/operational-analytics/routes', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), getRouteOperationalAnalytics);
router.get('/:eventId/operational-analytics/vehicles', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), checkPlanFeature('VEHICLE_TRACKING'), getVehicleOperationalAnalytics);
router.get('/:eventId/operational-analytics/incidents', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('OPERATIONAL_ANALYTICS'), getIncidentOperationalAnalytics);
router.get('/:eventId/operations/timeline', requirePermission(PERMISSIONS.LOCATION_READ), checkPlanFeature('LIVE_OPERATIONS'), getOperationalTimeline);
router.get('/:eventId/operations/alerts', requirePermission(PERMISSIONS.LOCATION_READ), checkPlanFeature('LIVE_OPERATIONS'), getAlerts);
router.get('/:eventId/operations/alerts/:alertId', requirePermission(PERMISSIONS.LOCATION_READ), checkPlanFeature('LIVE_OPERATIONS'), getAlertById);
router.get('/:eventId/operations/routes', requirePermission(PERMISSIONS.LOCATION_READ), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), getRoutes);
router.get('/:eventId/operations/routes/:routeId', requirePermission(PERMISSIONS.LOCATION_READ), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), getRoute);
router.post('/:eventId/operations/routes', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), checkPlanFeature('CHECKPOINTS'), auditAction({ action: 'route.created', entity: 'route', getEventId: (req) => req.params.eventId }), postRoute);
router.patch('/:eventId/operations/routes/:routeId', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), checkPlanFeature('CHECKPOINTS'), auditAction({ action: 'route.updated', entity: 'route', getEntityId: (req) => req.params.routeId, getEventId: (req) => req.params.eventId }), patchRoute);
router.delete('/:eventId/operations/routes/:routeId', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), checkPlanFeature('CHECKPOINTS'), auditAction({ action: 'route.deleted', entity: 'route', getEntityId: (req) => req.params.routeId, getEventId: (req) => req.params.eventId }), deleteRoute);
router.post('/:eventId/operations/routes/:routeId/activate', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), auditAction({ action: 'route.activated', entity: 'route', getEntityId: (req) => req.params.routeId, getEventId: (req) => req.params.eventId }), activateRoute);
router.post('/:eventId/operations/routes/:routeId/complete', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), auditAction({ action: 'route.completed', entity: 'route', getEntityId: (req) => req.params.routeId, getEventId: (req) => req.params.eventId }), completeRoute);
router.post('/:eventId/operations/routes/:routeId/cancel', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), auditAction({ action: 'route.cancelled', entity: 'route', getEntityId: (req) => req.params.routeId, getEventId: (req) => req.params.eventId }), cancelRoute);
router.post('/:eventId/operations/routes/:routeId/staff/:staffId', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), auditAction({ action: 'route.staff_assigned', entity: 'route_staff_assignment', getEntityId: (req) => req.params.staffId, getEventId: (req) => req.params.eventId }), assignStaff);
router.delete('/:eventId/operations/routes/:routeId/staff/:staffId', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), auditAction({ action: 'route.staff_unassigned', entity: 'route_staff_assignment', getEntityId: (req) => req.params.staffId, getEventId: (req) => req.params.eventId }), unassignStaff);
router.get('/:eventId/operations/vehicles/alerts/:ruleType', checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), getVehicleAlertRule);
router.put('/:eventId/operations/vehicles/alerts/:ruleType', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), auditAction({ action: 'vehicle.alert_rule.updated', entity: 'vehicle_alert_rule', getEventId: (req) => req.params.eventId }), saveVehicleAlertRule);
router.get('/:eventId/operations/vehicles', checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), getVehicles);
router.get('/:eventId/operations/vehicles/positions', requirePermission(PERMISSIONS.LOCATION_READ), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), checkPlanFeature('GPS_TRACKING'), getVehiclePositions);
router.get('/:eventId/operations/vehicles/:vehicleId/history', requirePermission(PERMISSIONS.LOCATION_READ), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), checkPlanFeature('GPS_TRACKING'), getVehicleHistory);
router.get('/:eventId/operations/vehicles/:vehicleId/stops', requirePermission(PERMISSIONS.LOCATION_READ), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), checkPlanFeature('GPS_TRACKING'), getVehicleStops);
router.get('/:eventId/operations/vehicles/:vehicleId', checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), getVehicle);
router.post('/:eventId/operations/vehicles', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), auditAction({ action: 'vehicle.created', entity: 'vehicle', getEventId: (req) => req.params.eventId }), createVehicle);
router.patch('/:eventId/operations/vehicles/:vehicleId', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('VEHICLE_TRACKING'), auditAction({ action: 'vehicle.updated', entity: 'vehicle', getEntityId: (req) => req.params.vehicleId, getEventId: (req) => req.params.eventId }), updateVehicle);
router.post('/:eventId/operations/alerts/:alertId/acknowledge', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), acknowledgeAlert);
router.post('/:eventId/operations/alerts/:alertId/resolve', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), resolveAlert);
router.post('/:eventId/operations/alerts/:alertId/assign', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), assignAlert);
router.get('/:eventId/incidents', requirePermission(PERMISSIONS.INCIDENT_VIEW), checkPlanFeature('LIVE_OPERATIONS'), getIncidents);
router.get('/:eventId/incidents/:incidentId', requirePermission(PERMISSIONS.INCIDENT_VIEW), checkPlanFeature('LIVE_OPERATIONS'), getIncidentById);
router.post('/:eventId/incidents', requirePermission(PERMISSIONS.INCIDENT_CREATE), checkPlanFeature('LIVE_OPERATIONS'), postIncident);
router.patch('/:eventId/incidents/:incidentId', requirePermission(PERMISSIONS.INCIDENT_UPDATE_OWN, PERMISSIONS.INCIDENT_CHANGE_SEVERITY, PERMISSIONS.INCIDENT_ASSIGN, PERMISSIONS.INCIDENT_RESOLVE), checkPlanFeature('LIVE_OPERATIONS'), patchIncident);
router.get('/:eventId/incidents/:incidentId/evidence', requirePermission(PERMISSIONS.INCIDENT_VIEW), checkPlanFeature('LIVE_OPERATIONS'), getEvidence);
router.get('/:eventId/incidents/:incidentId/evidence/:evidenceId/access', requirePermission(PERMISSIONS.INCIDENT_VIEW), checkPlanFeature('LIVE_OPERATIONS'), getEvidenceAccess);
router.post('/:eventId/incidents/:incidentId/evidence', requirePermission(PERMISSIONS.INCIDENT_VIEW), checkPlanFeature('LIVE_OPERATIONS'), checkPlanFeature('FILE_UPLOADS'), uploadMiddleware.single('file'), validateMagicBytes, validateIncidentEvidenceFile, uploadToCloud, auditAction({ action: 'incident.evidence_added', entity: 'incident_evidence', getEventId: (req) => req.params.eventId }), postEvidence);
router.delete('/:eventId/incidents/:incidentId/evidence/:evidenceId', requireRole('owner', 'admin'), checkPlanFeature('LIVE_OPERATIONS'), auditAction({ action: 'incident.evidence_removed', entity: 'incident_evidence', getEntityId: (req) => req.params.evidenceId, getEventId: (req) => req.params.eventId }), removeEvidence);
router.get('/:eventId/automations', requireRole('owner', 'admin', 'superadmin', 'saas_owner'), checkPlanFeature('AUTOMATIONS'), getAutomations);
router.post('/:eventId/automations', requireRole('owner', 'admin', 'superadmin', 'saas_owner'), checkPlanFeature('AUTOMATIONS'), auditAction({ action: 'automation.created', entity: 'automation' }), postAutomation);
router.patch('/:eventId/automations/:automationId', requireRole('owner', 'admin', 'superadmin', 'saas_owner'), checkPlanFeature('AUTOMATIONS'), auditAction({ action: 'automation.updated', entity: 'automation', getEntityId: (req) => req.params.automationId }), patchAutomation);
router.delete('/:eventId/automations/:automationId', requireRole('owner', 'admin', 'superadmin', 'saas_owner'), checkPlanFeature('AUTOMATIONS'), auditAction({ action: 'automation.deleted', entity: 'automation', getEntityId: (req) => req.params.automationId }), removeAutomation);
router.get('/:eventId/automations/executions', requireRole('owner', 'admin', 'superadmin', 'saas_owner'), checkPlanFeature('AUTOMATIONS'), getAutomationExecutions);
router.get('/:eventId/automations/:automationId/executions', requireRole('owner', 'admin', 'superadmin', 'saas_owner'), checkPlanFeature('AUTOMATIONS'), getAutomationExecutions);
router.post('/:eventId/emergency-control', requireRole('owner', 'admin', 'superadmin'), (req, _res, next) => { req.body.scope = 'event'; req.body.eventId = req.params.eventId; next(); }, validateRequest(emergencyControlValidation), auditAction({ action: 'activate_emergency_control', entity: 'emergency_control' }), createEmergencyControl);
router.post('/:eventId/emergency-control/:controlId/revoke', requireRole('owner', 'admin', 'superadmin'), (req, _res, next) => { req.emergencyScope = 'event'; next(); }, validateRequest(emergencyRevokeValidation), auditAction({ action: 'revoke_emergency_control', entity: 'emergency_control' }), revokeEmergencyControl);

// Inscripciones
router.get('/:eventId/registrations', requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(getRegistrationsValidation), getRegistrations);
router.patch('/:eventId/registrations/:regId/profile-link', requireRole('owner', 'admin'), validateRequest(linkRegistrationProfileValidation), linkRegistrationProfile);
router.get('/:eventId/registrations/:regId/details', requirePermission(PERMISSIONS.REGISTRATIONS_READ), auditAction({ action: 'reveal_registration_details', entity: 'registration', getEntityId: (req) => req.params.regId, getEventId: (req) => req.params.eventId }), getRegistrationDetail);
router.get('/:eventId/registrations/:regId/history', requirePermission(PERMISSIONS.REGISTRATIONS_READ), getRegistrationHistory);
router.get('/:eventId/registrations/:regId/transfers', requirePermission(PERMISSIONS.REGISTRATIONS_READ), getRegistrationTransfersHistory);
router.post('/:eventId/registrations/manual', requirePermission(PERMISSIONS.REGISTRATIONS_MANUAL_CREATE), validateRequest(createManualRegistrationValidation), auditAction({ action: 'create_manual_registration', entity: 'registration' }), createManualRegistrationController);
router.get('/:eventId/stats', requirePermission(PERMISSIONS.EVENT_STATS_READ), validateRequest(getEventStatsValidation), getEventStats);
router.get('/:eventId/advanced-analytics', requirePermission(PERMISSIONS.EVENT_STATS_READ), checkPlanFeature('ADVANCED_ANALYTICS'), validateRequest(getEventStatsValidation), getAdvancedEventAnalytics);
router.get(
  '/:eventId/finance-dashboard',
  requirePermission(PERMISSIONS.EVENT_STATS_READ),
  validateRequest(getEventFinanceDashboardValidation),
  getEventFinanceDashboard
);
router.get(
  '/:eventId/exports/registrations',
  requirePermission(PERMISSIONS.REGISTRATIONS_READ),
  checkPlanFeature('ADVANCED_EXPORTS', { when: (req) => req.query.format === 'xlsx' }),
  validateRequest(exportRegistrationsValidation),
  exportRegistrations
);
router.post(
  '/:eventId/imports/registrations',
  requirePermission(PERMISSIONS.REGISTRATIONS_UPDATE),
  upload.single('file'),
  validateRegistrationImportUpload,
  auditAction({ action: 'import_registrations', entity: 'registration', getEventId: (req) => req.params.eventId }),
  importRegistrations
);
router.get(
  '/:eventId/exports/payments',
  requirePermission(PERMISSIONS.REGISTRATIONS_READ),
  checkPlanFeature('ADVANCED_EXPORTS', { when: (req) => req.query.format === 'xlsx' }),
  validateRequest(exportPaymentsValidation),
  exportPayments
);
router.post('/:eventId/registrations/:regId/mark-paid', requirePermission(PERMISSIONS.REGISTRATIONS_MARK_PAID), validateRequest(markPaidValidation), auditAction({ action: 'mark_paid', entity: 'registration' }), markPaid);
router.post('/:eventId/registrations/:regId/resend-qr', requirePermission(PERMISSIONS.REGISTRATIONS_MARK_PAID), validateRequest(resendRegistrationQrValidation), resendRegistrationQr);
router.post('/:eventId/scanner/:regId/audit-medical', requirePermission(PERMISSIONS.MEDICAL_DATA_READ), auditAction({ action: 'reveal_medical_info', entity: 'registration', getEntityId: (req) => req.params.regId }), auditMedicalReveal);
router.get('/:eventId/scanner/offline-cache', requireStaffAccess, requirePermission(PERMISSIONS.REGISTRATIONS_READ), getOfflineScannerCache);
router.post('/:eventId/kits/lookup', requireStaffAccess, requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(require('../validation/kitPickupSchemas').lookupValidation), require('../controllers/kitPickupController').lookupKit);
router.post('/:eventId/kits/deliver', requireStaffAccess, requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(require('../validation/kitPickupSchemas').deliverValidation), auditAction({ action: 'kit.delivered', entity: 'registration' }), require('../controllers/kitPickupController').deliverKit);
router.post('/:eventId/scanner/scan', requireStaffAccess, requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(scanRegistrationValidation), auditAction({ action: 'checkin_qr', entity: 'registration' }), scanRegistration);

// Participant attendance controls are independent from general event check-in.
router.get('/:eventId/attendance-controls', requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(attendanceControlListValidation), attendanceControls.listControls);
router.post('/:eventId/attendance-controls', requireRole('owner', 'admin'), validateRequest(attendanceControlCreateValidation), attendanceControls.createControl);
router.patch('/:eventId/attendance-controls/:controlId', requireRole('owner', 'admin'), validateRequest(attendanceControlUpdateValidation), attendanceControls.updateControl);
router.post('/:eventId/attendance-controls/:controlId/archive', requireRole('owner', 'admin'), validateRequest(attendanceControlActionValidation), attendanceControls.archiveControl);
router.post('/:eventId/attendance-controls/:controlId/open', requireRole('owner', 'admin'), validateRequest(attendanceControlActionValidation), attendanceControls.openControl);
router.post('/:eventId/attendance-controls/:controlId/close', requireRole('owner', 'admin'), validateRequest(attendanceControlActionValidation), attendanceControls.closeControl);
router.get('/:eventId/attendance-controls/:controlId/summary', requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(attendanceControlActionValidation), attendanceControls.getSummary);
router.get('/:eventId/attendance-controls/:controlId/roster', requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(attendanceRosterListValidation), attendanceControls.listRoster);
router.get('/:eventId/attendance-controls/:controlId/roster-candidates', requireRole('owner', 'admin'), validateRequest(attendanceRosterListValidation), attendanceControls.listRosterCandidates);
router.post('/:eventId/attendance-controls/:controlId/roster', requireRole('owner', 'admin'), validateRequest(attendanceRosterAddValidation), attendanceControls.addRoster);
router.post('/:eventId/attendance-controls/:controlId/roster/:registrationId/exclude', requireRole('owner', 'admin'), validateRequest(attendanceRosterEntryValidation), attendanceControls.excludeRoster);
router.patch('/:eventId/attendance-controls/:controlId/roster/:registrationId/presence', requireRole('owner', 'admin'), validateRequest(attendancePresenceValidation), attendanceControls.markPresence);
router.post('/:eventId/attendance-controls/:controlId/scan', requireStaffAccess, requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(attendanceScanValidation), attendanceControls.scanControl);
router.get('/:eventId/attendance-controls/:controlId/roster/:registrationId/attendance-history', requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(attendanceParticipantHistoryValidation), attendanceControls.getRegistrationAttendance);
router.get('/:eventId/attendance-incidents', requireRole('owner', 'admin'), validateRequest(attendanceIncidentListValidation), attendanceControls.listAttendanceIncidents);
router.post('/:eventId/attendance-controls/:controlId/incidents', requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(attendanceIncidentCreateValidation), attendanceControls.createAttendanceIncident);
router.patch('/:eventId/attendance-incidents/:incidentId', requireRole('owner', 'admin'), validateRequest(attendanceIncidentUpdateValidation), auditAction({ action: 'attendance_incident.updated', entity: 'attendance_control_incident', getEntityId: (req) => req.params.incidentId }), attendanceControls.updateAttendanceIncident);

// Cashless (Admin & Scanner)
router.get('/:eventId/cashless/vendors', requirePermission(PERMISSIONS.CASHLESS_ACCESS), checkPlanFeature('CASHLESS'), getVendors);
router.post('/:eventId/cashless/vendors', requireRole('owner', 'admin'), checkPlanFeature('CASHLESS'), createVendor);
router.delete('/:eventId/cashless/vendors/:vendorId', requirePermission(PERMISSIONS.CASHLESS_ACCESS), checkPlanFeature('CASHLESS'), deleteVendor);
router.get('/:eventId/scanner/cashless/profile', requireStaffAccess, checkPlanFeature('CASHLESS'), getVendorProfile);
router.post('/:eventId/scanner/cashless/charge', requireStaffAccess, checkPlanFeature('CASHLESS'), chargeWallet);

router.patch(
  '/:eventId/registrations/:regId/cancel',
  requirePermission(PERMISSIONS.REGISTRATIONS_CANCEL),
  validateRequest(cancelRegistrationValidation),
  cancelRegistration
);

router.patch(
  '/:eventId/registrations/:regId/reject',
  requirePermission(PERMISSIONS.REGISTRATIONS_UPDATE),
  rejectRegistration
);

router.post(
  '/:eventId/registrations/:regId/refund',
  requireRole('owner', 'admin', 'superadmin'),
  validateRequest(refundRegistrationValidation),
  auditAction({
    action: 'refund_registration',
    entity: 'registration',
    getEntityId: (req) => req.params.regId,
    getEventId: (req) => req.params.eventId,
  }),
  refundRegistration
);

router.patch(
  '/:eventId/registrations/:id/email',
  requirePermission(PERMISSIONS.REGISTRATIONS_UPDATE),
  auditAction({ action: 'update_registration_email', entity: 'registration', getEntityId: (req) => req.params.id }),
  updateRegistrationEmail
);

router.delete('/:eventId/registrations/:regId/delete', requirePermission(PERMISSIONS.REGISTRATIONS_CANCEL), validateRequest(cancelRegistrationValidation), deleteRegistration);
router.get('/:eventId/form-schema', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), validateRequest(getEventFormSchemaValidation), getEventRegistrationFormSchema);
router.put('/:eventId/form-schema', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), validateRequest(updateEventFormSchemaValidation), updateEventRegistrationFormSchema);
router.get('/:eventId/audit-logs', requirePermission(PERMISSIONS.AUDIT_READ), getEventAuditLogs);

router.get('/:eventId/settings/checkpoints', requirePermission(PERMISSIONS.LOCATION_READ), checkPlanFeature('CHECKPOINTS'), getEventCheckpoints);
router.patch('/:eventId/settings/checkpoints', requirePermission(PERMISSIONS.LOCATION_UPDATE), checkPlanFeature('CHECKPOINTS'), updateEventCheckpoints);

router.get('/:eventId/settings', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), getEventSettings);
router.patch('/:eventId/settings', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), updateEventSettings);
router.post('/:eventId/settings/upload-logo', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), uploadMiddleware.single('file'), validateImageUpload, uploadToCloud, uploadEventLogo);

// Staff
router.get('/:eventId/staff', requirePermission(PERMISSIONS.STAFF_READ), validateRequest(getStaffValidation), getStaff);
router.get(
  '/:eventId/exports/staff',
  requirePermission(PERMISSIONS.STAFF_READ),
  validateRequest(exportStaffValidation),
  exportStaff
);
router.post('/:eventId/staff', requirePermission(PERMISSIONS.STAFF_CREATE), checkLimits('staff'), validateRequest(addStaffValidation), auditAction({ action: 'create_staff', entity: 'staff' }), addStaff);
router.patch('/:eventId/staff/:staffId', requirePermission(PERMISSIONS.STAFF_UPDATE), validateRequest(updateStaffValidation), auditAction({ action: 'edit_staff', entity: 'staff', getEntityId: (req) => req.params.staffId }), updateStaff);
router.post('/:eventId/staff/:staffId/reset-password', requirePermission(PERMISSIONS.STAFF_UPDATE), auditAction({ action: 'reset_staff_password', entity: 'staff', getEntityId: (req) => req.params.staffId }), resetStaffPassword);
router.delete('/:eventId/staff/:staffId', requirePermission(PERMISSIONS.STAFF_DELETE), validateRequest(removeStaffValidation), auditAction({ action: 'deactivate_staff', entity: 'staff', getEntityId: (req) => req.params.staffId }), removeStaff);
router.delete('/:eventId/staff/:staffId/permanent', requirePermission(PERMISSIONS.STAFF_DELETE), validateRequest(removeStaffValidation), auditAction({ action: 'hard_delete_staff', entity: 'staff', getEntityId: (req) => req.params.staffId }), hardDeleteStaff);

// Ubicación de staff
router.post(
  '/:eventId/location',
  requireStaffAccess,
  requirePermission(PERMISSIONS.LOCATION_UPDATE),
  checkPlanFeature('GPS_TRACKING'),
  validateRequest(postLocationValidation),
  postLocation
);
router.post('/:eventId/presence/heartbeat', requireStaffAccess, checkPlanFeature('LIVE_OPERATIONS'), postPresenceHeartbeat);
router.get(
  '/:eventId/locations',
  requirePermission(PERMISSIONS.LOCATION_READ),
  checkPlanFeature('LIVE_MAP'),
  validateRequest(getLocationsValidation),
  getLocations
);
router.get(
  '/:eventId/exports/checkins',
  requirePermission(PERMISSIONS.REGISTRATIONS_READ),
  validateRequest(exportCheckinsValidation),
  exportCheckins
);

const { getCoupons, createCoupon, deleteCoupon } = require('../controllers/couponController');

// Cupones de descuento
router.get('/:eventId/coupons', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), getCoupons);
router.post('/:eventId/coupons', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), createCoupon);
router.delete('/:eventId/coupons/:couponId', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), deleteCoupon);

module.exports = router;

