const express = require('express');
const router = express.Router();
const { authenticateApiKey, requireApiScope } = require('../middleware/apiKeyAuth');
const { publicApiInvalidAuthRateLimiter, publicApiKeyRateLimiter, publicApiOrganizationRateLimiter } = require('../middleware/rateLimiters');
const controller = require('../controllers/publicApiController');

router.use(publicApiInvalidAuthRateLimiter);
router.use(authenticateApiKey);
router.use(publicApiKeyRateLimiter, publicApiOrganizationRateLimiter);
router.get('/events', requireApiScope('events:read'), controller.listEvents);
router.get('/events/:eventId', requireApiScope('events:read'), controller.getEvent);
router.get('/registrations', requireApiScope('registrations:read'), controller.listRegistrations);
router.get('/registrations/:registrationId', requireApiScope('registrations:read'), controller.getRegistration);
router.get('/checkins', requireApiScope('checkins:read'), controller.listCheckins);
router.get('/reports/events/:eventId/summary', requireApiScope('reports:read'), controller.getReportSummary);
router.get('/reports', requireApiScope('reports:read'), controller.getReportSummary);
router.get('/incidents', requireApiScope('incidents:read'), controller.listIncidents);
router.get('/incidents/:incidentId', requireApiScope('incidents:read'), controller.getIncident);

module.exports = router;
