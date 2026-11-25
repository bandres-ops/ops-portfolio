const {
  executeUpdateOnboardingState,
} = require('../../../services/auth/operations/updateOnboardingState.js');
const updateOnboardingState = async (req, res, next) =>
  executeUpdateOnboardingState(req, {
    reply: (body, status) => (status === undefined ? res.json(body) : res.status(status).json(body)),
    fail: next,
  });
module.exports = { updateOnboardingState };
