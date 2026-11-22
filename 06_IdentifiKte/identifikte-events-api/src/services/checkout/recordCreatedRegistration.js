const { recordCheckoutCreated } = require('../financialLedgerService');
const recordCreatedRegistration = async ({ buyerTotal, client, registration, event, paymentProvider }) => {
  let paidRegistration = null;

  if (buyerTotal <= 0) {
    const paidRegistrationResult = await client.query(
      `
          UPDATE registrations
          SET payment_status = 'paid',
              paid_at = NOW(),
              updated_at = NOW()
          WHERE id = $1
          RETURNING *
        `,
      [registration.id]
    );

    paidRegistration = paidRegistrationResult.rows[0];
  }

  await recordCheckoutCreated({
    registration,
    event,
    provider: paymentProvider,
    client,
  });
  return { paidRegistration };
};
module.exports = { recordCreatedRegistration };
