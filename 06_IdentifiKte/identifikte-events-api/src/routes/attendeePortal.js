const express = require('express');
const router = express.Router();
const { requireAttendeeAuth } = require('../middleware/authAttendee');
const { attendeePublicMiddleware } = require('../middleware/tenantContext');
const { attendeeIdentityLinkIpLimiter, attendeeIdentityLinkAccountLimiter } = require('../middleware/rateLimiters');
const controller = require('../controllers/attendeePortalController');

const owned = [requireAttendeeAuth, attendeePublicMiddleware];
const noStore = (req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); };
router.get('/organizations', noStore, ...owned, controller.listOrganizations);
router.get('/events', noStore, ...owned, controller.listEvents);
router.get('/events/:registrationId', noStore, ...owned, controller.getEventDetail);
router.get('/cards', noStore, ...owned, controller.listCards);
router.post('/identity-links/request', noStore, ...owned, attendeeIdentityLinkIpLimiter, attendeeIdentityLinkAccountLimiter, controller.requestIdentityLink);
router.post('/identity-links/confirm', noStore, ...owned, attendeeIdentityLinkIpLimiter, attendeeIdentityLinkAccountLimiter, controller.confirmIdentityLink);

module.exports = router;
