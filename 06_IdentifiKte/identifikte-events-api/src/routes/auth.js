const express = require('express');
const router = express.Router();
const { login, refresh, logout } = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validateRequest');
const { loginRateLimiter } = require('../middleware/rateLimiters');
const {
  loginValidation,
  refreshValidation,
} = require('../validation/requestSchemas');

router.post('/login', loginRateLimiter, validateRequest(loginValidation), login);
router.post('/refresh', validateRequest(refreshValidation), refresh);
router.post('/logout', requireAuth, logout);

module.exports = router;
