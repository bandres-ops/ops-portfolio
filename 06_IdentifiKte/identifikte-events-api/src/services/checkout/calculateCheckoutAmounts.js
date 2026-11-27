const { applyCheckoutCoupon } = require('./applyCheckoutCoupon');
const mercadoPagoService = require('../mercadoPagoService');
const { roundCents: toMinorUnits } = require('../ticketPricing');

const calculateCheckoutAmounts = async ({
  coreValues,
  additionalData,
  normalizedSchema,
  selectedTicket,
  client,
  event,
  submission,
}) => {
  const calculateRegistrationTotal = require('../registrationFormSchema').calculateRegistrationTotal;
  // SECURITY FIX: Execute mathematical calculations ONLY on strictly validated and sanitized Zod data, NEVER on raw submission
  const combinedValidData = { ...coreValues, ...additionalData };
  let dynamicTotal = calculateRegistrationTotal(normalizedSchema, combinedValidData);
  let configuredTicketSubtotal = selectedTicket
    ? mercadoPagoService.normalizeAmount(Number(selectedTicket.price) + dynamicTotal)
    : null;
  const orgQuery = await client.query(
    `
      SELECT bd.mp_access_token, o.currency
        FROM organizations o
        LEFT JOIN billing_details bd ON o.id = bd.organization_id
       WHERE o.id = $1
    `,
    [event.organization_id]
  );
  const orgCurrency = orgQuery.rows[0]?.currency || 'ARS';
  // Reject amounts that the currency policy cannot represent before a coupon
  // is consumed or a registration/payment attempt is created.
  if (selectedTicket) toMinorUnits(Number(selectedTicket.price), orgCurrency);
  else toMinorUnits(Number(event.price || 0), orgCurrency);
  toMinorUnits(dynamicTotal, orgCurrency);

  // Apply Coupon Logic
  ({ dynamicTotal, configuredTicketSubtotal } = await applyCheckoutCoupon({
    submission,
    client,
    event,
    orgCurrency,
    selectedTicket,
    configuredTicketSubtotal,
    dynamicTotal,
    additionalData,
  }));

  // Save total_amount to additional_data
  additionalData.total_amount = dynamicTotal;
  // New Financial Model: The ticket price + addons (after discount) is the base_amount
  const baseAmount = mercadoPagoService.normalizeAmount(
    selectedTicket
      ? configuredTicketSubtotal
      : mercadoPagoService.normalizeAmount(event.price || 0) + dynamicTotal
  );
  return { orgQuery, orgCurrency, baseAmount };
};
module.exports = { calculateCheckoutAmounts };
