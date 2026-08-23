const express = require('express');
const router = express.Router({ mergeParams: true });
const { requireAuth, requireEventAccess, requirePermission, requireStaffAccess, PERMISSIONS } = require('../middleware/auth');
const { auditAction } = require('../middleware/audit');
const { checkLimits } = require('../middleware/checkLimits');
const {
  getRegistrations,
  markPaid,
  resendRegistrationQr,
  scanRegistration,
  cancelRegistration,
  deleteRegistration,
  getEventStats,
  getEventCheckpoints,
  updateEventCheckpoints,
  getEventSettings,
  updateEventSettings,
  uploadEventLogo,
  auditMedicalReveal,
  getEventAuditLogs,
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
const { uploadMiddleware, validateMagicBytes, uploadToCloud } = require('../middleware/upload');
const {
  getEventRegistrationFormSchema,
  updateEventRegistrationFormSchema,
} = require('../controllers/eventFormController');
const { getStaff, addStaff, updateStaff, removeStaff, resetStaffPassword } = require('../controllers/staffController');
const { postLocation, getLocations } = require('../controllers/locationController');
const { validateRequest } = require('../middleware/validateRequest');
const {
  getRegistrationsValidation,
  getEventStatsValidation,
  getEventFinanceDashboardValidation,
  exportRegistrationsValidation,
  exportPaymentsValidation,
  exportStaffValidation,
  exportCheckinsValidation,
  markPaidValidation,
  scanRegistrationValidation,
  cancelRegistrationValidation,
  resendRegistrationQrValidation,
  getEventFormSchemaValidation,
  updateEventFormSchemaValidation,
  getStaffValidation,
  addStaffValidation,
  updateStaffValidation,
  removeStaffValidation,
  postLocationValidation,
  getLocationsValidation,
} = require('../validation/requestSchemas');

router.use('/:eventId', requireAuth, requireEventAccess);

// Inscripciones
router.get('/:eventId/registrations', requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(getRegistrationsValidation), getRegistrations);
router.get('/:eventId/stats', requirePermission(PERMISSIONS.EVENT_STATS_READ), validateRequest(getEventStatsValidation), getEventStats);
router.get(
  '/:eventId/finance-dashboard',
  requirePermission(PERMISSIONS.EVENT_STATS_READ),
  validateRequest(getEventFinanceDashboardValidation),
  getEventFinanceDashboard
);
router.get(
  '/:eventId/audit-logs',
  requirePermission(PERMISSIONS.STAFF_READ),
  getEventAuditLogs
);
router.get(
  '/:eventId/exports/registrations',
  requirePermission(PERMISSIONS.REGISTRATIONS_READ),
  validateRequest(exportRegistrationsValidation),
  exportRegistrations
);
router.post(
  '/:eventId/imports/registrations',
  requirePermission(PERMISSIONS.REGISTRATIONS_UPDATE),
  upload.single('file'),
  importRegistrations
);
router.get(
  '/:eventId/exports/payments',
  requirePermission(PERMISSIONS.REGISTRATIONS_READ),
  validateRequest(exportPaymentsValidation),
  exportPayments
);
router.post('/:eventId/registrations/:regId/mark-paid', requirePermission(PERMISSIONS.REGISTRATIONS_MARK_PAID), validateRequest(markPaidValidation), auditAction({ action: 'mark_paid', entity: 'registration' }), markPaid);
router.post('/:eventId/registrations/:regId/resend-qr', requirePermission(PERMISSIONS.REGISTRATIONS_MARK_PAID), validateRequest(resendRegistrationQrValidation), resendRegistrationQr);
router.post('/:eventId/scanner/:regId/audit-medical', requireStaffAccess, auditAction({ action: 'reveal_medical_info', entity: 'registration', getEntityId: (req) => req.params.regId }), auditMedicalReveal);
router.post('/:eventId/scanner/scan', requireStaffAccess, requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(scanRegistrationValidation), auditAction({ action: 'checkin_qr', entity: 'registration' }), scanRegistration);

// Cashless (Admin & Scanner)
router.get('/:eventId/cashless/vendors', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), getVendors);
router.post('/:eventId/cashless/vendors', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), createVendor);
router.delete('/:eventId/cashless/vendors/:vendorId', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), deleteVendor);
router.get('/:eventId/scanner/cashless/profile', requireStaffAccess, getVendorProfile);
router.post('/:eventId/scanner/cashless/charge', requireStaffAccess, chargeWallet);

router.patch(
  '/:eventId/registrations/:id/cancel',
  requirePermission(PERMISSIONS.REGISTRATIONS_CANCEL),
  validateRequest(cancelRegistrationValidation),
  cancelRegistration
);

router.patch(
  '/:eventId/registrations/:id/reject',
  requirePermission(PERMISSIONS.REGISTRATIONS_UPDATE),
  rejectRegistration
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
router.get('/:eventId/audit-logs', requirePermission(PERMISSIONS.STAFF_READ), getEventAuditLogs);

router.get('/:eventId/settings/checkpoints', requirePermission(PERMISSIONS.LOCATION_READ), getEventCheckpoints);
router.patch('/:eventId/settings/checkpoints', requirePermission(PERMISSIONS.LOCATION_UPDATE), updateEventCheckpoints);

router.get('/:eventId/settings', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), getEventSettings);
router.patch('/:eventId/settings', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), updateEventSettings);
router.post('/:eventId/settings/upload-logo', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), uploadMiddleware.single('file'), validateMagicBytes, uploadToCloud, uploadEventLogo);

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

// Ubicación de staff
router.post(
  '/:eventId/location',
  requireStaffAccess,
  requirePermission(PERMISSIONS.LOCATION_UPDATE),
  validateRequest(postLocationValidation),
  postLocation
);
router.get(
  '/:eventId/locations',
  requirePermission(PERMISSIONS.LOCATION_READ),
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
