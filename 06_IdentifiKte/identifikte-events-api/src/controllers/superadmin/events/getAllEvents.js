const { executeGetAllEvents } = require('../../../services/superadmin/operations/getAllEvents.js');
const getAllEvents = async (req, res, next) =>
  executeGetAllEvents(req, {
    reply: (body, status) => (status === undefined ? res.json(body) : res.status(status).json(body)),
    fail: next,
  });
module.exports = { getAllEvents };
