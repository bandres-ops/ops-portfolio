const express = require('express');
const {
  login,
  logout,
  refresh,
  getSessions,
  revokeSession,
  revokeAllSessions
} = require('../controllers/attendeeAuthController');
const { requireAttendeeAuth } = require('../middleware/authAttendee');

const router = express.Router();

router.post('/login', login);
router.post('/refresh', refresh);
router.post('/logout', logout);

router.get('/sessions', requireAttendeeAuth, getSessions);
router.delete('/sessions/all', requireAttendeeAuth, revokeAllSessions);
router.delete('/sessions/:familyId', requireAttendeeAuth, revokeSession);

module.exports = router;
