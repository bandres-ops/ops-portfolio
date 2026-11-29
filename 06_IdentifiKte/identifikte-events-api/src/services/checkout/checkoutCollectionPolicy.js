const { AppError } = require('../../middleware/errorHandler');
const resolveCheckoutCollection = (event, tenantToken) => {
  const manualPaymentsEnabled = event.settings?.payment_methods?.manual?.enabled === true
    || event.settings?.allow_offline_payments === true;
  return { manualPaymentsEnabled, manualCollection: !tenantToken && manualPaymentsEnabled };
};
const resolveCheckoutFeePercent = (billingContext, baseAmount) => {
  const feePercent = billingContext.feePercent == null ? null : Number(billingContext.feePercent);
  if (baseAmount > 0 && feePercent == null) throw new AppError('La comisión del plan está pendiente de configurar.', 409, 'PLATFORM_FEE_NOT_CONFIGURED');
  return feePercent;
};
module.exports = { resolveCheckoutCollection, resolveCheckoutFeePercent };
