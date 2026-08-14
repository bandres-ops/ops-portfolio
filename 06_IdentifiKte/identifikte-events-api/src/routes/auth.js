const express = require('express');
const router = express.Router();
const {
  login,
  refresh,
  logout,
  requestPasswordReset,
  confirmPasswordReset,
  acceptTerms,
  updateOnboardingState,
} = require('../controllers/authController');
const { auditAction } = require('../middleware/audit');
const { requireAuth } = require('../middleware/auth');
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

router.post('/login', loginRateLimiter, validateRequest(loginValidation), auditAction({ action: 'login', entity: 'auth' }), login);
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
router.post('/logout', validateRequest(logoutValidation), auditAction({ action: 'logout', entity: 'auth' }), logout);
router.post('/accept-terms', requireAuth, auditAction({ action: 'accept_terms', entity: 'auth' }), acceptTerms);
router.patch('/onboarding', requireAuth, auditAction({ action: 'update_onboarding', entity: 'auth' }), updateOnboardingState);

module.exports = router;
