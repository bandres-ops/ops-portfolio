const { executeMarkPaid } = require('../../../services/admin/operations/markPaid.js');
const markPaid = async (req, res, next) =>
  executeMarkPaid(req, {
    reply: (body, status) => (status === undefined ? res.json(body) : res.status(status).json(body)),
    fail: next,
  });
module.exports = { markPaid };
