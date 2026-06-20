const express = require('express');
const router = express.Router();
const { validateRequest } = require('../middleware/validateRequest');
const { getPublicEventBySlug, createPublicRegistration } = require('../controllers/publicController');
const { getPublicEventValidation, createPublicRegistrationValidation } = require('../validation/requestSchemas');

router.get('/events/:slug', validateRequest(getPublicEventValidation), getPublicEventBySlug);
router.post(
  '/events/:slug/registrations',
  validateRequest(createPublicRegistrationValidation),
  createPublicRegistration
);

module.exports = router;
