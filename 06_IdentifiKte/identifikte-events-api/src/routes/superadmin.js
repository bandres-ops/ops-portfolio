const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const { getAllEvents, createEvent, updateEvent, deleteEvent, getStats } = require('../controllers/superadminController');
const { validateRequest } = require('../middleware/validateRequest');
const {
  createEventValidation,
  updateEventValidation,
} = require('../validation/requestSchemas');

router.use(requireAuth, requireRole('superadmin'));

router.get('/stats', getStats);
router.get('/events', getAllEvents);
router.post('/events', validateRequest(createEventValidation), createEvent);
router.patch('/events/:eventId', validateRequest(updateEventValidation), updateEvent);
router.delete('/events/:eventId', deleteEvent);

module.exports = router;
