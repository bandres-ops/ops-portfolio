const { getEventAdvancedAnalytics } = require('../../../services/advancedAnalyticsService');
const getAdvancedEventAnalytics = async (req, res, next) => {
  try {
    const data = await getEventAdvancedAnalytics(req.params.eventId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};
module.exports = { getAdvancedEventAnalytics };
