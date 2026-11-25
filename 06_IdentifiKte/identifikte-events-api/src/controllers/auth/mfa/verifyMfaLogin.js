const {
  createMfaSessionHandler,
} = require('../../../services/controllerSupport/auth/createMfaSessionHandler.js');
const verifyMfaLogin = createMfaSessionHandler(false);
module.exports = { verifyMfaLogin };
