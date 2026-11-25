const { getCheckpoints: getEventCheckpointsData } = require('../../../services/eventSettingsService');
const db = require('../../../config/database');
const { getCheckpointVisitSummaries } = require('../../../services/checkpointVisitSummaryService');
const getEventCheckpoints = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const event = await getEventCheckpointsData(db, eventId);
    const visitSummaries = await getCheckpointVisitSummaries(db, eventId);
    const checkpoints = event.checkpoints.map((checkpoint) => ({
      ...checkpoint,
      crossings: visitSummaries.get(String(checkpoint.id)) || [],
    }));
    res.json({ success: true, data: { checkpoints } });
  } catch (err) {
    next(err);
  }
};
module.exports = { getEventCheckpoints };
