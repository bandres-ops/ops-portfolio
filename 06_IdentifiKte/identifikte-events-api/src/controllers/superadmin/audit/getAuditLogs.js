const { executeGetAuditLogs } = require('../../../services/superadmin/operations/getAuditLogs.js');
const getAuditLogs = async (req, res, next) =>
  executeGetAuditLogs(req, {
    reply: (body, status) => (status === undefined ? res.json(body) : res.status(status).json(body)),
    fail: next,
  });
module.exports = { getAuditLogs };
