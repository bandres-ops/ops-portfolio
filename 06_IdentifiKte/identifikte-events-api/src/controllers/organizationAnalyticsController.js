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

    const data = await getOrganizationAdvancedAnalytics(organizationId);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

module.exports = { getOrganizationAnalytics };
