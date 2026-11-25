const { executeUpdateEvent } = require('../../../services/superadmin/operations/updateEvent.js');
const updateEvent = async (req, res, next) =>
  executeUpdateEvent(req, {
    reply: (body, status) => (status === undefined ? res.json(body) : res.status(status).json(body)),
    fail: next,
  });
module.exports = { updateEvent };
