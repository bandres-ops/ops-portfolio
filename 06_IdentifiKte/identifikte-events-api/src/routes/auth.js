const express = require('express');
const router = express.Router();
const {
  login,
  refresh,
  logout,
  revokeOtherSessions,
  requestPasswordReset,
  confirmPasswordReset,
  acceptTerms,
  updateOnboardingState,
  verifyEmail,
  resendVerification,
  updateProfileEmail,
  cancelProfileEmailChange,
} = require('../controllers/authController');
const { auditAction } = require('../middleware/audit');
const { requireAuth } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validateRequest');
const {
  loginRateLimiter,
  loginIdentityRateLimiter,
  mfaChallengeRateLimiter,
  mfaRecoveryRateLimiter,
  mfaAuthenticatedRateLimiter,
  passwordResetRequestRateLimiter,
  passwordResetReqIdentityRateLimiter,
  passwordResetConfirmRateLimiter,
  passwordResetConfIdentityRateLimiter,
  emailChangeRequestRateLimiter,
  emailChangeCancelRateLimiter,
} = require('../middleware/rateLimiters');
const {
  loginValidation,
  refreshValidation,
  logoutValidation,
  requestPasswordResetValidation,
  confirmPasswordResetValidation,
} = require('../validation/requestSchemas');

const {
  verifyMfaLogin,
  verifyMfaRecovery
} = require('../controllers/authController');

const {
  setupMfa,
  enableMfa,
  disableMfa
} = require('../controllers/mfaController');

// MFA verification endpoints during login (protected by rate limiters)
router.post('/mfa/verify-login', loginRateLimiter, mfaChallengeRateLimiter, verifyMfaLogin);
router.post('/mfa/verify-recovery', loginRateLimiter, mfaRecoveryRateLimiter, verifyMfaRecovery);

// Authenticated user MFA endpoints
router.post('/mfa/setup', requireAuth, mfaAuthenticatedRateLimiter, setupMfa);
router.post('/mfa/enable', requireAuth, mfaAuthenticatedRateLimiter, enableMfa);
router.post('/mfa/disable', requireAuth, mfaAuthenticatedRateLimiter, disableMfa);

// Email Verification
router.post('/email/verify', loginRateLimiter, auditAction({ action: 'verify_email', entity: 'user' }), verifyEmail);
router.post('/email/resend', passwordResetRequestRateLimiter, passwordResetReqIdentityRateLimiter, resendVerification);
router.patch('/profile/email', requireAuth, emailChangeRequestRateLimiter, auditAction({ action: 'request_email_change', entity: 'user' }), updateProfileEmail);
router.post('/profile/email/cancel', emailChangeCancelRateLimiter, auditAction({ action: 'cancel_email_change', entity: 'user' }), cancelProfileEmailChange);


router.post('/login', loginRateLimiter, loginIdentityRateLimiter, validateRequest(loginValidation), auditAction({ action: 'login', entity: 'auth' }), login);
router.post(
  '/password-reset/request',
  passwordResetRequestRateLimiter,
  passwordResetReqIdentityRateLimiter,
  validateRequest(requestPasswordResetValidation),
  requestPasswordReset
);
router.post(
  '/password-reset/confirm',
  passwordResetConfirmRateLimiter,
  passwordResetConfIdentityRateLimiter,
  validateRequest(confirmPasswordResetValidation),
  confirmPasswordReset
);
router.post('/refresh', validateRequest(refreshValidation), refresh);
router.post('/logout', validateRequest(logoutValidation), auditAction({ action: 'logout', entity: 'auth' }), logout);
router.delete('/sessions/others', requireAuth, auditAction({ action: 'revoke_other_sessions', entity: 'auth' }), revokeOtherSessions);
router.post('/accept-terms', requireAuth, auditAction({ action: 'accept_terms', entity: 'auth' }), acceptTerms);
router.patch('/onboarding', requireAuth, auditAction({ action: 'update_onboarding', entity: 'auth' }), updateOnboardingState);

module.exports = router;
