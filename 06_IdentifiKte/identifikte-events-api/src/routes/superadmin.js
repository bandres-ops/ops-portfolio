const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const { auditAction } = require('../middleware/audit');
const {
  getSuperadminAdmins,
  getAllEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  getStats,
  getAuditLogs,
} = require('../controllers/superadminController');
const { getSuperadminFinanceDashboard, exportSuperadminFinanceDashboard } = require('../controllers/financeController');
const { validateRequest } = require('../middleware/validateRequest');
const {
  getAllEventsValidation,
  getSuperadminAdminsValidation,
  createEventValidation,
  updateEventValidation,
  deleteEventValidation,
  getAuditLogsValidation,
  exportFinanceDashboardValidation,
} = require('../validation/requestSchemas');

router.use(requireAuth, requireRole('superadmin'));

router.get('/stats', getStats);
router.get('/finance-dashboard', getSuperadminFinanceDashboard);
router.get('/finance-dashboard/export', validateRequest(exportFinanceDashboardValidation), exportSuperadminFinanceDashboard);
router.get('/admins', validateRequest(getSuperadminAdminsValidation), getSuperadminAdmins);
router.get('/events', validateRequest(getAllEventsValidation), getAllEvents);
router.get('/audit-logs', validateRequest(getAuditLogsValidation), getAuditLogs);
router.post('/events', validateRequest(createEventValidation), auditAction({ action: 'create_event', entity: 'event' }), createEvent);
router.patch('/events/:eventId', validateRequest(updateEventValidation), auditAction({ action: 'edit_event', entity: 'event', getEntityId: (req) => req.params.eventId }), updateEvent);
router.delete('/events/:eventId', validateRequest(deleteEventValidation), auditAction({ action: 'archive_event', entity: 'event', getEntityId: (req) => req.params.eventId }), deleteEvent);

module.exports = router;
