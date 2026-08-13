const express = require('express');
const {
  login,
  logout,
  refresh,
  getSessions,
  revokeSession,
  revokeAllSessions,
  magicLogin
} = require('../controllers/attendeeAuthController');
const { validateRequest } = require('../middleware/validateRequest');
const { attendeeLoginValidation, attendeeMagicLoginValidation } = require('../validation/requestSchemas');
const { requireAttendeeAuth } = require('../middleware/authAttendee');
const { attendeeAuthRateLimiter } = require('../middleware/rateLimiters');

const router = express.Router();

router.post('/login', attendeeAuthRateLimiter, validateRequest(attendeeLoginValidation), login);
router.post('/magic-login', attendeeAuthRateLimiter, validateRequest(attendeeMagicLoginValidation), magicLogin);
router.post('/refresh', attendeeAuthRateLimiter, refresh);
router.post('/logout', attendeeAuthRateLimiter, logout);

router.get('/sessions', requireAttendeeAuth, getSessions);
router.delete('/sessions/all', requireAttendeeAuth, revokeAllSessions);
router.delete('/sessions/:familyId', requireAttendeeAuth, revokeSession);

module.exports = router;
