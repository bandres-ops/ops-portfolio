const { summarizeRevenueProjection } = require('./revenueProjectionSummary');
const { accumulateCheckboxProjection } = require('./addonProjectionFields');
const { accumulateOptionProjection } = require('./addonProjectionFields');
const { toNumber } = require('./financePrimitives');
const { normalizeRegistrationFormSchema } = require('../registrationFormSchema');
const buildRevenueProjection = ({ projectedResultRows, consumedByRow, events, summary }) => {
  const projectedMap = {};
  const projectedByCurrency = new Map();

  // Add-ons data
  const addonsIncomeByCurrency = new Map();
  const addonsProjectedByCurrency = new Map();
  let addonDetails = [];

  for (const row of projectedResultRows) {
    const currency = String(row.currency || 'ARS').toUpperCase();
    // 1. Base Projection
    const basePrice = toNumber(row.price);
    const projected = toNumber(row.capacity) * basePrice;
    const eventProjection = projectedMap[row.event_id] || [];
    eventProjection.push({ currency, amount: projected });
    projectedMap[row.event_id] = eventProjection;
    projectedByCurrency.set(currency, toNumber(projectedByCurrency.get(currency)) + projected);

    // 2. Add-ons metrics
    try {
      const schema = normalizeRegistrationFormSchema(row.registration_form_schema);
      const consumed = consumedByRow.get(row);
      if (consumed === undefined) continue;

      for (const field of schema.fields) {
        if (['select', 'radio'].includes(field.type)) {
          for (const option of field.options || []) {
            if (option.price > 0) {
              accumulateOptionProjection({
                consumed,
                field,
                option,
                addonsIncomeByCurrency,
                currency,
                addonsProjectedByCurrency,
                addonDetails,
                row,
              });
            }
          }
        } else if (field.type === 'checkbox' && field.price > 0) {
          accumulateCheckboxProjection({
            consumed,
            field,
            addonsIncomeByCurrency,
            currency,
            addonsProjectedByCurrency,
            addonDetails,
            row,
          });
        }
      }
    } catch {
      // Ignore schema parse errors
    }
  }

  // Enrich events with projected revenue
  for (const evt of events) {
    const buckets = projectedMap[evt.eventId] || [];
    const uniqueCurrencies = [...new Set(buckets.map((bucket) => bucket.currency))];
    evt.projectedTotalsByCurrency = buckets;
    evt.projectedMixedCurrencies = uniqueCurrencies.length > 1;
    evt.projectedRevenue = uniqueCurrencies.length > 1 ? null : buckets[0]?.amount || 0;
  }

  const {
    projectedTotalsByCurrency,
    addonIncomeTotalsByCurrency,
    addonProjectedTotalsByCurrency,
    summaryCurrencyCount,
    totalProjectedRevenue,
    addonsIncome,
    addonsProjected,
    incomeCurrencies,
    projectedAddonCurrencies,
  } = summarizeRevenueProjection({
    projectedByCurrency,
    addonsIncomeByCurrency,
    addonsProjectedByCurrency,
    summary,
  });
  return {
    projectedTotalsByCurrency,
    addonIncomeTotalsByCurrency,
    addonProjectedTotalsByCurrency,
    summaryCurrencyCount,
    totalProjectedRevenue,
    addonsIncome,
    addonsProjected,
    incomeCurrencies,
    projectedAddonCurrencies,
    addonDetails,
  };
};
module.exports = { buildRevenueProjection };
