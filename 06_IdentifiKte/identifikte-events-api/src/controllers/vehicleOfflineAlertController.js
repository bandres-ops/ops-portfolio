const { tenantStore } = require('../middleware/tenantContext');
const service = require('../services/vehicleOfflineAlertService');

const organizationIdFor = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;

const getVehicleOfflineAlertRule = async (req, res, next) => {
  try {
    res.json({ success: true, data: await service.getVehicleOfflineAlertRule({ organizationId: organizationIdFor(req), eventId: req.params.eventId }) });
  } catch (error) { next(error); }
};

const saveVehicleOfflineAlertRule = async (req, res, next) => {
  try {
    const allowed = ['enabled', 'thresholdSeconds', 'thresholdMinutes', 'severity'];
    const unknown = Object.keys(req.body || {}).filter((key) => !allowed.includes(key));
    if (unknown.length) return next(Object.assign(new Error('La configuración contiene campos no permitidos.'), { statusCode: 400, code: 'INVALID_VEHICLE_ALERT_CONFIG' }));
    const data = await service.saveVehicleOfflineAlertRule({ organizationId: organizationIdFor(req), eventId: req.params.eventId, actorId: req.user.id, input: req.body || {} });
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

module.exports = { getVehicleOfflineAlertRule, saveVehicleOfflineAlertRule };
