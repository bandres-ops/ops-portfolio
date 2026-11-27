const { rethrowCheckoutFailure } = require('./rethrowCheckoutFailure');
const { observeCheckoutCapacity } = require('./observeCheckoutCapacity');
const { createCheckoutPreference } = require('./createCheckoutPreference');
const { deliverFreeRegistration } = require('./deliverFreeRegistration');
const { recordCreatedRegistration } = require('./recordCreatedRegistration');
const { persistCheckoutRegistration } = require('./persistCheckoutRegistration');
const { lockCheckoutRegistration } = require('./lockCheckoutRegistration');
const { quoteCheckoutPayment } = require('./quoteCheckoutPayment');
const { calculateCheckoutAmounts } = require('./calculateCheckoutAmounts');
const { validateCheckoutRequest } = require('./validateCheckoutRequest');

const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');

const { loadEventForCheckout } = require('../registrationCore');
const { assertEventRegistrationsOpen } = require('../eventCompletion');

const { checkOrgLimit } = require('../../middleware/checkLimits');

const { assertPublicRegistrationAllowed } = require('../emergencyControlService');
const { logger } = require('../../config/logger');

const { getOrganizationAccessToken } = require('../mercadoPagoCredentialService');

const createRegistrationCheckout = async ({ slug, submission, correlationId }) => {
  const client = await db.pool.connect();
  let clientReleased = false;

  try {
    // Serialize registrations per event so the capacity check and insert see a stable count.
    await client.query('BEGIN');

    const event = await loadEventForCheckout(client, slug);
    // Public checkout starts without an organization context. Once the event
    // is resolved, every subsequent read/write must run under that tenant's
    // RLS context inside the same transaction.
    await db.applyContext(client, { organizationId: event.organization_id, scope: 'tenant' });
    await assertPublicRegistrationAllowed(client, {
      organizationId: event.organization_id,
      eventId: event.id,
    });

    // Check attendees limit at the organization level
    await checkOrgLimit(event.organization_id, 'attendees', { eventId: event.id }, client);

    const { capacity, occupiedSpots, normalizedSchema, coreValues, additionalData, selectedTicket } =
      await validateCheckoutRequest({ event, submission, client });

    const { orgQuery, orgCurrency, baseAmount } = await calculateCheckoutAmounts({
      coreValues,
      additionalData,
      normalizedSchema,
      selectedTicket,
      client,
      event,
      submission,
    });

    const { buyerTotal, platformFeeAmount, paymentProvider, feePercent } = await quoteCheckoutPayment({
      event,
      client,
      baseAmount,
      orgQuery,
      selectedTicket,
      orgCurrency,
      additionalData,
      coreValues,
    });

    // Idempotency and Capacity adjustment
    // Serialize retries for the same event/contact key. This preserves the
    // existing registration idempotency contract without treating email as
    // proof that two registrations belong to the same person.
    const { existing } = await lockCheckoutRegistration({
      client,
      event,
      coreValues,
      selectedTicket,
      occupiedSpots,
      capacity,
    });

    // Always remove password from additional_data before saving to registrations table
    const { registration } = await persistCheckoutRegistration({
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
    });

    let checkout = null;
    let qrResult = null;
    const { paidRegistration } = await recordCreatedRegistration({
      buyerTotal,
      client,
      registration,
      event,
      paymentProvider,
    });

    // Commit early to release pessimistic lock on 'events'
    await client.query('COMMIT');
    client.release();
    clientReleased = true;
    observeCheckoutCapacity({ event });

    if (buyerTotal <= 0 && paidRegistration) {
      await db.withTenantTransaction(event.organization_id, async (postCheckoutClient) => {
        ({ qrResult } = await deliverFreeRegistration({
          postCheckoutClient,
          paidRegistration,
          qrResult,
          registration,
          event,
          correlationId,
        }));
      });
    }

    // Make external HTTP call outside the transaction
    if (paymentProvider === 'manual') {
      // Offline payment mode: skip Mercado Pago, return pending registration
      return { kind: 'manual', registration };
    } else if (buyerTotal > 0 && paymentProvider === 'mercadopago') {
      const currentEvent = await db.withPublicTransaction(async (publicClient) => {
        const current = await publicClient.query(
          `SELECT status, end_date AT TIME ZONE 'UTC' AS end_date FROM events_base WHERE id=$1 LIMIT 1`,
          [event.id]
        );
        return current.rows[0];
      });
      if (!currentEvent) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
      assertEventRegistrationsOpen(currentEvent);
      try {
        const accessToken = await db.withTenantTransaction(event.organization_id, () =>
          getOrganizationAccessToken(event.organization_id)
        );
        checkout = await createCheckoutPreference({
          event,
          registration,
          buyerTotal,
          orgCurrency,
          platformFeeAmount,
          accessToken,
        });
      } catch (err) {
        logger.error({ err, registrationId: registration.id }, 'Error creating MP checkout preference');
        if (String(err?.code || '').startsWith('CHECKOUT_PREFERENCE_')) throw err;
        throw new AppError('Error al procesar el pago. Por favor intenta nuevamente.', 502, 'MP_ERROR');
      }
    }

    return { kind: 'checkout', registration, checkout, buyerTotal, qrResult };
  } catch (err) {
    if (!clientReleased) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback errors.
      }
    }

    rethrowCheckoutFailure({ err });
  } finally {
    if (!clientReleased) {
      client.release();
    }
  }
};
module.exports = { createRegistrationCheckout };
