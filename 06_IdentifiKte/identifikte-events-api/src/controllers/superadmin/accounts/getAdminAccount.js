const { executeGetAdminAccount } = require('../../../services/superadmin/operations/getAdminAccount.js');
const getAdminAccount = async (req, res, next) =>
  executeGetAdminAccount(req, {
    reply: (body, status) => (status === undefined ? res.json(body) : res.status(status).json(body)),
    fail: next,
  });
module.exports = { getAdminAccount };
