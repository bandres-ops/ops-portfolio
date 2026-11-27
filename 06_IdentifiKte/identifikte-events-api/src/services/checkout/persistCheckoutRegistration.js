const { resolveRegistrationParticipant } = require('../registrationParticipantService');
const { assertEventRegistrationsOpen } = require('../eventCompletion');
const { AppError } = require('../../middleware/errorHandler');
const { syncRegistrationProfileNames } = require('../participantProfileNameService');
const persistCheckoutRegistration = async ({
  additionalData,
  existing,
  submission,
  client,
  event,
  coreValues,
  buyerTotal,
  feePercent,
  orgCurrency,
  baseAmount,
  platformFeeAmount,
  paymentProvider,
}) => {
  delete additionalData.password;
  delete additionalData.participant_credential;

  // A current card proves continuity across events. Otherwise preserve only
  // this exact retry's profile; contact details alone never identify a person.
  const participantProfile =
    existing?.participant_profile_id && !submission.participant_credential
      ? { id: existing.participant_profile_id }
      : await resolveRegistrationParticipant({
          client,
          organizationId: event.organization_id,
          fullName: coreValues.full_name,
          email: coreValues.email,
          phone: coreValues.phone,
          participantCredential: submission.participant_credential,
        });

  const registrationResult = await client.query(
    `
        INSERT INTO registrations_base (
          event_id,
          full_name,
          email,
          phone,
          ticket_type,
          ticket_price,
          additional_data,
          payment_status,
          organization_id,
          identifikte_fee_percent,
          currency,
          base_amount,
          identifikte_fee_amount,
          buyer_total,
          payment_provider,
          participant_profile_id
        )
        SELECT $1, $2, $3, $4, $5, $6, $7::jsonb, 'pending', $8, $9, $10, $11, $12, $13, $14, $15
        WHERE EXISTS (
          SELECT 1 FROM events_base e
          WHERE e.id = $1 AND e.organization_id = $8 AND e.status = 'active'
            AND e.end_date > (clock_timestamp() AT TIME ZONE 'UTC')
        )
        ON CONFLICT (event_id, email) WHERE deleted_at IS NULL DO UPDATE
        SET full_name = EXCLUDED.full_name,
            phone = EXCLUDED.phone,
            ticket_type = EXCLUDED.ticket_type,
            ticket_price = EXCLUDED.ticket_price,
            additional_data = EXCLUDED.additional_data,
            payment_status = 'pending',
            organization_id = EXCLUDED.organization_id,
            identifikte_fee_percent = EXCLUDED.identifikte_fee_percent,
            currency = EXCLUDED.currency,
            base_amount = EXCLUDED.base_amount,
            identifikte_fee_amount = EXCLUDED.identifikte_fee_amount,
            buyer_total = EXCLUDED.buyer_total,
            payment_provider = EXCLUDED.payment_provider,
            participant_profile_id = EXCLUDED.participant_profile_id,
            updated_at = NOW()
        WHERE registrations_base.payment_status IN ('pending', 'failed')
        RETURNING *
      `,
    [
      event.id,
      coreValues.full_name,
      coreValues.email.toLowerCase(),
      coreValues.phone,
      coreValues.ticket_type,
      buyerTotal, // We keep ticket_price as the buyerTotal for backwards compatibility in old UI components
      JSON.stringify(additionalData),
      event.organization_id,
      feePercent,
      orgCurrency,
      baseAmount,
      platformFeeAmount,
      buyerTotal,
      paymentProvider,
      participantProfile.id,
    ]
  );

  const registration = registrationResult.rows[0];

  if (!registration) {
    assertEventRegistrationsOpen(event);
    throw new AppError('Ya tienes una inscripción procesada para este evento.', 409, 'ALREADY_PAID');
  }

  await syncRegistrationProfileNames({
    client,
    organizationId: event.organization_id,
    profileIds: [registration.participant_profile_id],
  });
  return { registration };
};
module.exports = { persistCheckoutRegistration };
