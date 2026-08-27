const { tenantStore } = require('../middleware/tenantContext');
const service = require('../services/vehicleOfflineAlertService');

const organizationIdFor = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;

const RULE_TYPES = { offline: 'VEHICLE_OFFLINE', stopped: 'VEHICLE_STOPPED', deviation: 'ROUTE_DEVIATION', checkpoint: 'VEHICLE_CHECKPOINT_REACHED', destination: 'VEHICLE_DESTINATION_REACHED' };
const ruleTypeFor = (req) => RULE_TYPES[String(req.params.ruleType || '').toLowerCase()];

const getVehicleAlertRule = async (req, res, next) => {
  try {
    const type = ruleTypeFor(req);
    if (!type) return next(Object.assign(new Error('Tipo de alerta de vehículo no válido.'), { statusCode: 400, code: 'INVALID_VEHICLE_ALERT_TYPE' }));
    res.json({ success: true, data: await service.getVehicleAlertRule({ organizationId: organizationIdFor(req), eventId: req.params.eventId, type }) });
  } catch (error) { next(error); }
};

const saveVehicleAlertRule = async (req, res, next) => {
  try {
    const type = ruleTypeFor(req);
    if (!type) return next(Object.assign(new Error('Tipo de alerta de vehículo no válido.'), { statusCode: 400, code: 'INVALID_VEHICLE_ALERT_TYPE' }));
    const allowed = ['enabled', 'thresholdSeconds', 'thresholdMinutes', 'severity', 'distanceMeters', 'durationSeconds', 'config'];
    const unknown = Object.keys(req.body || {}).filter((key) => !allowed.includes(key));
    if (unknown.length) return next(Object.assign(new Error('La configuración contiene campos no permitidos.'), { statusCode: 400, code: 'INVALID_VEHICLE_ALERT_CONFIG' }));
    const data = await service.saveVehicleAlertRule({ organizationId: organizationIdFor(req), eventId: req.params.eventId, actorId: req.user.id, input: req.body || {}, type });
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

module.exports = { getVehicleAlertRule, saveVehicleAlertRule };
