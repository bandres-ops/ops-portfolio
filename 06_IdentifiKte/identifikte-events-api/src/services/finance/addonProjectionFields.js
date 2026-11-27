const { toNumber } = require('./financePrimitives');
const accumulateOptionProjection = ({
  consumed,
  field,
  option,
  addonsIncomeByCurrency,
  currency,
  addonsProjectedByCurrency,
  addonDetails,
  row,
}) => {
  const count = consumed[field.key]?.[option.value] || 0;
  const income = count * option.price;
  const limitToUse = option.limit != null ? option.limit : count > 0 ? count : 0;
  const projectedAddon = limitToUse * option.price;

  addonsIncomeByCurrency.set(currency, toNumber(addonsIncomeByCurrency.get(currency)) + income);
  addonsProjectedByCurrency.set(currency, toNumber(addonsProjectedByCurrency.get(currency)) + projectedAddon);

  if (limitToUse > 0 || count > 0) {
    addonDetails.push({
      eventId: row.event_id,
      currency,
      name: `${field.label}: ${option.label}`,
      price: option.price,
      limit: option.limit != null ? option.limit : null,
      consumed: count,
      income,
      projected: projectedAddon,
    });
  }
};
const accumulateCheckboxProjection = ({
  consumed,
  field,
  addonsIncomeByCurrency,
  currency,
  addonsProjectedByCurrency,
  addonDetails,
  row,
}) => {
  const count = consumed[field.key]?.count || 0;
  const income = count * field.price;
  const limitToUse = field.limit != null ? field.limit : count > 0 ? count : 0;
  const projectedAddon = limitToUse * field.price;

  addonsIncomeByCurrency.set(currency, toNumber(addonsIncomeByCurrency.get(currency)) + income);
  addonsProjectedByCurrency.set(currency, toNumber(addonsProjectedByCurrency.get(currency)) + projectedAddon);

  if (limitToUse > 0 || count > 0) {
    addonDetails.push({
      eventId: row.event_id,
      currency,
      name: field.label,
      price: field.price,
      limit: field.limit != null ? field.limit : null,
      consumed: count,
      income,
      projected: projectedAddon,
    });
  }
};
module.exports = { accumulateOptionProjection, accumulateCheckboxProjection };
