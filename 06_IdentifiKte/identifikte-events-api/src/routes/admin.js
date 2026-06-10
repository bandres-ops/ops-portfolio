const express = require('express');
const router = express.Router({ mergeParams: true });
const { requireAuth, requireEventAccess } = require('../middleware/auth');
const { getRegistrations, markPaid, cancelRegistration, getEventStats } = require('../controllers/adminController');
const { getStaff, addStaff, updateStaff, removeStaff } = require('../controllers/staffController');
const { validateRequest } = require('../middleware/validateRequest');
const { getRegistrationsValidation } = require('../validation/requestSchemas');

router.use(requireAuth, requireEventAccess);

// Inscripciones
router.get('/:eventId/registrations', validateRequest(getRegistrationsValidation), getRegistrations);
router.get('/:eventId/stats', getEventStats);
router.post('/:eventId/registrations/:regId/mark-paid', markPaid);
router.delete('/:eventId/registrations/:regId', cancelRegistration);

// Staff
router.get('/:eventId/staff', getStaff);
router.post('/:eventId/staff', addStaff);
router.patch('/:eventId/staff/:staffId', updateStaff);
router.delete('/:eventId/staff/:staffId', removeStaff);

module.exports = router;
