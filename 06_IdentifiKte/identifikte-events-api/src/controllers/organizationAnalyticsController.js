const { AppError } = require('../middleware/errorHandler');
const { tenantStore } = require('../middleware/tenantContext');
const { getOrganizationAdvancedAnalytics } = require('../services/organizationAnalyticsService');

const getOrganizationAnalytics = async (req, res, next) => {
  try {
    const context = tenantStore.getStore();
    const isGlobalOperator = ['superadmin', 'saas_owner'].includes(req.user?.role);
    const requestedOrganizationId = req.query.organizationId || null;
    const organizationId = isGlobalOperator
      ? (requestedOrganizationId || context?.organizationId || null)
      : (context?.organizationId || req.user?.organizationId || null);

    if (!organizationId) {
      throw new AppError('Se requiere seleccionar una organización.', 400, 'ORGANIZATION_CONTEXT_REQUIRED');
    }

    const { eventId, from, to } = req.query;
    if (from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new AppError('La fecha desde no es válida.', 400, 'INVALID_DATE_RANGE');
    if (to && !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new AppError('La fecha hasta no es válida.', 400, 'INVALID_DATE_RANGE');
    if (from && to && from > to) throw new AppError('La fecha desde debe ser anterior o igual a la fecha hasta.', 400, 'INVALID_DATE_RANGE');
    const data = await getOrganizationAdvancedAnalytics(organizationId, null, { eventId: eventId || null, from: from || null, to: to || null });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

module.exports = { getOrganizationAnalytics };
