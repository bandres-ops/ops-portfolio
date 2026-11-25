const { completeMfaChallenge } = require('./completeMfaChallenge.js');
const { setRefreshCookie } = require('../../../controllers/auth/sessions/setRefreshCookie.js');
const createMfaSessionHandler = (isRecovery) => async (req, res, next) => {
  try {
    const { tokens, sessionUser, actor } = await completeMfaChallenge(req, isRecovery);
    // Cookies/tokens are exposed only after the DB commit, never on a rollback.
    req.auditActor = actor;
    const isMobile = req.headers['x-client-type'] === 'mobile';
    setRefreshCookie(res, tokens.refreshToken);
    res.json({
      success: true,
      data: {
        user: sessionUser,
        accessToken: tokens.accessToken,
        tokens: { accessToken: tokens.accessToken, ...(isMobile && { refreshToken: tokens.refreshToken }) },
      },
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { createMfaSessionHandler };
