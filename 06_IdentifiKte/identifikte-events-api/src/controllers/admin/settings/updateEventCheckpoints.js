const { updateCheckpoints: updateEventCheckpointsData } = require('../../../services/eventSettingsService');
const db = require('../../../config/database');
const updateEventCheckpoints = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const event = await updateEventCheckpointsData(db, eventId, req.body.checkpoints);
    res.json({ success: true, data: { checkpoints: event.checkpoints } });
  } catch (err) {
    next(err);
  }
};
module.exports = { updateEventCheckpoints };
