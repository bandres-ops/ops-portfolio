const express = require('express');
const router = express.Router({ mergeParams: true });
const { requireAuth, requireEventAccess, requirePermission, requireStaffAccess, PERMISSIONS } = require('../middleware/auth');
const { getRegistrations, markPaid, resendRegistrationQr, scanRegistration, cancelRegistration, getEventStats } = require('../controllers/adminController');
const {
  getEventRegistrationFormSchema,
  updateEventRegistrationFormSchema,
} = require('../controllers/eventFormController');
const { getStaff, addStaff, updateStaff, removeStaff } = require('../controllers/staffController');
const { postLocation, getLocations } = require('../controllers/locationController');
const { validateRequest } = require('../middleware/validateRequest');
const {
  getRegistrationsValidation,
  getEventStatsValidation,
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

router.use(requireAuth, requireEventAccess);

// Inscripciones
router.get('/:eventId/registrations', requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(getRegistrationsValidation), getRegistrations);
router.get('/:eventId/stats', requirePermission(PERMISSIONS.EVENT_STATS_READ), validateRequest(getEventStatsValidation), getEventStats);
router.post('/:eventId/registrations/:regId/mark-paid', requirePermission(PERMISSIONS.REGISTRATIONS_MARK_PAID), validateRequest(markPaidValidation), markPaid);
router.post('/:eventId/registrations/:regId/resend-qr', requirePermission(PERMISSIONS.REGISTRATIONS_MARK_PAID), validateRequest(resendRegistrationQrValidation), resendRegistrationQr);
router.post('/:eventId/scanner/scan', requireStaffAccess, requirePermission(PERMISSIONS.REGISTRATIONS_READ), validateRequest(scanRegistrationValidation), scanRegistration);
router.delete('/:eventId/registrations/:regId', requirePermission(PERMISSIONS.REGISTRATIONS_CANCEL), validateRequest(cancelRegistrationValidation), cancelRegistration);
router.get('/:eventId/form-schema', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), validateRequest(getEventFormSchemaValidation), getEventRegistrationFormSchema);
router.put('/:eventId/form-schema', requirePermission(PERMISSIONS.EVENT_FORM_MANAGE), validateRequest(updateEventFormSchemaValidation), updateEventRegistrationFormSchema);

// Staff
router.get('/:eventId/staff', requirePermission(PERMISSIONS.STAFF_READ), validateRequest(getStaffValidation), getStaff);
router.post('/:eventId/staff', requirePermission(PERMISSIONS.STAFF_CREATE), validateRequest(addStaffValidation), addStaff);
router.patch('/:eventId/staff/:staffId', requirePermission(PERMISSIONS.STAFF_UPDATE), validateRequest(updateStaffValidation), updateStaff);
router.delete('/:eventId/staff/:staffId', requirePermission(PERMISSIONS.STAFF_DELETE), validateRequest(removeStaffValidation), removeStaff);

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

module.exports = router;
