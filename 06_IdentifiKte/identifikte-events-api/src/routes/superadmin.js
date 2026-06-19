const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const { getAllEvents, createEvent, updateEvent, deleteEvent, getStats } = require('../controllers/superadminController');
const { validateRequest } = require('../middleware/validateRequest');
const {
  getAllEventsValidation,
  createEventValidation,
  updateEventValidation,
  deleteEventValidation,
} = require('../validation/requestSchemas');

router.use(requireAuth, requireRole('superadmin'));

router.get('/stats', getStats);
router.get('/events', validateRequest(getAllEventsValidation), getAllEvents);
router.post('/events', validateRequest(createEventValidation), createEvent);
router.patch('/events/:eventId', validateRequest(updateEventValidation), updateEvent);
router.delete('/events/:eventId', validateRequest(deleteEventValidation), deleteEvent);

module.exports = router;
