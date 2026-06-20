const express = require('express');
const router = express.Router();
const {
  login,
  refresh,
  logout,
  requestPasswordReset,
  confirmPasswordReset,
} = require('../controllers/authController');
const { validateRequest } = require('../middleware/validateRequest');
const {
  loginRateLimiter,
  passwordResetRequestRateLimiter,
  passwordResetConfirmRateLimiter,
} = require('../middleware/rateLimiters');
const {
  loginValidation,
  refreshValidation,
  logoutValidation,
  requestPasswordResetValidation,
  confirmPasswordResetValidation,
} = require('../validation/requestSchemas');

router.post('/login', loginRateLimiter, validateRequest(loginValidation), login);
router.post(
  '/password-reset/request',
  passwordResetRequestRateLimiter,
  validateRequest(requestPasswordResetValidation),
  requestPasswordReset
);
router.post(
  '/password-reset/confirm',
  passwordResetConfirmRateLimiter,
  validateRequest(confirmPasswordResetValidation),
  confirmPasswordReset
);
router.post('/refresh', validateRequest(refreshValidation), refresh);
router.post('/logout', validateRequest(logoutValidation), logout);

module.exports = router;
