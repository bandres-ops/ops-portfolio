const { normalizeRegistrationFormSchema } = require('../registrationFormSchema');
const { toNumber } = require('./financePrimitives');
const { calculateRegistrationTotal } = require('../registrationFormSchema');
const { periodKey } = require('./financePrimitives');
const buildAddonTimeline = ({ addonTimelineRows }) => {
  const addonsByMonth = new Map();
  const addonsByDay = new Map();
  const schemaByEvent = new Map();

  for (const row of addonTimelineRows) {
    let schema = schemaByEvent.get(row.event_id);
    if (!schema) {
      try {
        schema = normalizeRegistrationFormSchema(row.registration_form_schema);
        schemaByEvent.set(row.event_id, schema);
      } catch {
        continue;
      }
    }
    const amount =
      row.addon_amount == null
        ? toNumber(calculateRegistrationTotal(schema, { additional_data: row.additional_data || {} }))
        : toNumber(row.addon_amount);
    if (amount <= 0) continue;
    const month = periodKey(row.occurred_at, 'month');
    const day = periodKey(row.occurred_at, 'day');
    const currency = String(row.currency || 'ARS').toUpperCase();
    if (month) {
      const bucket = addonsByMonth.get(month) || new Map();
      bucket.set(currency, toNumber(bucket.get(currency)) + amount);
      addonsByMonth.set(month, bucket);
    }
    if (day) {
      const bucket = addonsByDay.get(day) || new Map();
      bucket.set(currency, toNumber(bucket.get(currency)) + amount);
      addonsByDay.set(day, bucket);
    }
  }
  return { addonsByMonth, addonsByDay };
};
module.exports = { buildAddonTimeline };
