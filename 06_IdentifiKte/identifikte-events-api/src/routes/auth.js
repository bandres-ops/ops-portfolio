const express = require('express');
const router = express.Router();
const { login, refresh, logout } = require('../controllers/authController');
const { validateRequest } = require('../middleware/validateRequest');
const { loginRateLimiter } = require('../middleware/rateLimiters');
const {
  loginValidation,
  refreshValidation,
  logoutValidation,
} = require('../validation/requestSchemas');

router.post('/login', loginRateLimiter, validateRequest(loginValidation), login);
router.post('/refresh', validateRequest(refreshValidation), refresh);
router.post('/logout', validateRequest(logoutValidation), logout);

module.exports = router;
