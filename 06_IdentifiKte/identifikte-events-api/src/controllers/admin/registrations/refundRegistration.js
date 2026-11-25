const { executeRefundRegistration } = require('../../../services/admin/operations/refundRegistration.js');
const refundRegistration = async (req, res, next) =>
  executeRefundRegistration(req, {
    reply: (body, status) => (status === undefined ? res.json(body) : res.status(status).json(body)),
    fail: next,
  });
module.exports = { refundRegistration };
