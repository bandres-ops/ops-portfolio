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
const { requireAttendeeAuth } = require('../middleware/authAttendee');

const router = express.Router();

router.post('/login', login);
router.post('/magic-login', magicLogin);
router.post('/refresh', refresh);
router.post('/logout', logout);

router.get('/sessions', requireAttendeeAuth, getSessions);
router.delete('/sessions/all', requireAttendeeAuth, revokeAllSessions);
router.delete('/sessions/:familyId', requireAttendeeAuth, revokeSession);

module.exports = router;
