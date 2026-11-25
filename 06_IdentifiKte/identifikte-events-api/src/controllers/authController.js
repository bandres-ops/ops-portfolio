const { login } = require('./auth/sessions/login.js');
const { verifyMfaLogin } = require('./auth/mfa/verifyMfaLogin.js');
const { verifyMfaRecovery } = require('./auth/mfa/verifyMfaRecovery.js');
const { refresh } = require('./auth/sessions/refresh.js');
const { logout } = require('./auth/sessions/logout.js');
const { revokeOtherSessions } = require('./auth/sessions/revokeOtherSessions.js');
const { verifyEmail } = require('./auth/verification/verifyEmail.js');
const { resendVerification } = require('./auth/verification/resendVerification.js');
const { updateProfileEmail } = require('./auth/verification/updateProfileEmail.js');
const { cancelProfileEmailChange } = require('./auth/verification/cancelProfileEmailChange.js');
const { requestPasswordReset } = require('./auth/passwords/requestPasswordReset.js');
const { confirmPasswordReset } = require('./auth/passwords/confirmPasswordReset.js');
const { createUser } = require('../services/controllerSupport/auth/createUser.js');
const { BCRYPT_ROUNDS } = require('../services/controllerSupport/auth/BCRYPT_ROUNDS.js');
const { hashPassword } = require('../services/controllerSupport/auth/hashPassword.js');
const { acceptTerms } = require('./auth/onboarding/acceptTerms.js');
const { updateOnboardingState } = require('./auth/onboarding/updateOnboardingState.js');
const { verifyPassword } = require('../services/controllerSupport/auth/verifyPassword.js');
module.exports = {
  login,
  verifyMfaLogin,
  verifyMfaRecovery,
  refresh,
  logout,
  revokeOtherSessions,
  verifyEmail,
  resendVerification,
  updateProfileEmail,
  cancelProfileEmailChange,
  requestPasswordReset,
  confirmPasswordReset,
  createUser,
  BCRYPT_ROUNDS,
  hashPassword,
  acceptTerms,
  updateOnboardingState,
  verifyPassword,
};
