const { executeConfirmPasswordReset } = require('../../../services/auth/operations/confirmPasswordReset.js');
const confirmPasswordReset = async (req, res, next) =>
  executeConfirmPasswordReset(req, {
    reply: (body, status) => (status === undefined ? res.json(body) : res.status(status).json(body)),
    fail: next,
  });
module.exports = { confirmPasswordReset };
