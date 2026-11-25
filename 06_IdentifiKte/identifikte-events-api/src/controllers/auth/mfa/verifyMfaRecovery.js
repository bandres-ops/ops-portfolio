const {
  createMfaSessionHandler,
} = require('../../../services/controllerSupport/auth/createMfaSessionHandler.js');
const verifyMfaRecovery = createMfaSessionHandler(true);
module.exports = { verifyMfaRecovery };
