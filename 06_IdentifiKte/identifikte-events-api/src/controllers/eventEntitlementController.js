const { resolveLimits } = require('../services/billing/featureEntitlementService');
const { tenantStore } = require('../middleware/tenantContext');

// Read-only metadata for frontend gating. Protected endpoints keep their own
// server-side feature checks.
const getEventEntitlements = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const limits = await resolveLimits(organizationId, req.params.eventId);
    res.json({ success: true, data: { limits } });
  } catch (error) {
    next(error);
  }
};

module.exports = { getEventEntitlements };
