const express = require('express');
const {
  login,
  logout,
  refresh,
  getSessions,
  revokeSession,
  revokeAllSessions,
  magicLogin,
  requestMagicLink
} = require('../controllers/attendeeAuthController');
const { validateRequest } = require('../middleware/validateRequest');
const { attendeeLoginValidation, attendeeMagicLoginValidation, requestMagicLinkBodySchema } = require('../validation/requestSchemas');
const { requireAttendeeAuth } = require('../middleware/authAttendee');
const { attendeeAuthRateLimiter, attendeeAuthIdentityRateLimiter } = require('../middleware/rateLimiters');

const router = express.Router();

router.post('/login', attendeeAuthRateLimiter, attendeeAuthIdentityRateLimiter, validateRequest(attendeeLoginValidation), login);
router.post('/request-magic-link', attendeeAuthRateLimiter, attendeeAuthIdentityRateLimiter, validateRequest(requestMagicLinkBodySchema), requestMagicLink);
router.post('/magic-login', attendeeAuthRateLimiter, attendeeAuthIdentityRateLimiter, validateRequest(attendeeMagicLoginValidation), magicLogin);
router.post('/refresh', attendeeAuthRateLimiter, refresh);
router.post('/logout', attendeeAuthRateLimiter, logout);

const { attendeePublicMiddleware } = require('../middleware/tenantContext');

router.get('/sessions', requireAttendeeAuth, attendeePublicMiddleware, getSessions);
router.delete('/sessions/all', requireAttendeeAuth, attendeePublicMiddleware, revokeAllSessions);
router.delete('/sessions/:familyId', requireAttendeeAuth, attendeePublicMiddleware, revokeSession);

module.exports = router;
