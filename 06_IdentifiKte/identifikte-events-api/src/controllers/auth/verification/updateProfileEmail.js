const { executeUpdateProfileEmail } = require('../../../services/auth/operations/updateProfileEmail.js');
const updateProfileEmail = async (req, res, next) =>
  executeUpdateProfileEmail(req, {
    reply: (body, status) => (status === undefined ? res.json(body) : res.status(status).json(body)),
    fail: next,
  });
module.exports = { updateProfileEmail };
