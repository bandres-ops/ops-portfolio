const { tenantStore } = require('../middleware/tenantContext');
const deliveryService = require('../services/postEventReportDeliveryService');

const organizationIdFromRequest = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;

const listDeliveries = async (req, res, next) => {
  try {
    res.json({ success: true, data: { deliveries: await deliveryService.listDeliveries(organizationIdFromRequest(req), req.params.eventId) } });
  } catch (error) { next(error); }
};

const getDelivery = async (req, res, next) => {
  try {
    const delivery = await deliveryService.getDelivery(organizationIdFromRequest(req), req.params.eventId, req.params.deliveryId);
    if (!delivery) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Delivery no encontrada' } });
    return res.json({ success: true, data: { delivery } });
  } catch (error) { return next(error); }
};

const manualResend = async (req, res, next) => {
  try {
    const delivery = await deliveryService.manualResend({ organizationId: organizationIdFromRequest(req), eventId: req.params.eventId, deliveryId: req.params.deliveryId, actorId: req.user?.id || null });
    return res.status(202).json({ success: true, data: { delivery: delivery.delivery } });
  } catch (error) { return next(error); }
};

module.exports = { listDeliveries, getDelivery, manualResend };
