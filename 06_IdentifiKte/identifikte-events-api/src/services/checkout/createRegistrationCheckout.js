const { syncRegistrationProfileNames } = require('../participantProfileNameService');
const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');
const {
  normalizeRegistrationFormSchema,
  validateRegistrationSubmission,
  makePublicRegistrationAccountNeutral,
  projectSchemaByMode,
} = require('../registrationFormSchema');
const { ensureRegistrationQrCode } = require('../registrationQrCode');
const { queueRegistrationQrEmail } = require('../registrationEmail');
const { ensureGuestAccount, loadEventForCheckout, getConsumedOptions } = require('../registrationCore');
const { assertEventRegistrationsOpen } = require('../eventCompletion');
const { resolveRegistrationParticipant } = require('../registrationParticipantService');
const { checkOrgLimit } = require('../../middleware/checkLimits');
const mercadoPagoService = require('../mercadoPagoService');
const { resolveEventBillingContext } = require('../billing/planResolutionService');
const {
  calculateTicketPrice,
  currencyFractionDigits,
  normalizePriceMode,
  resolveConfiguredTicket,
  roundCents: toMinorUnits,
} = require('../ticketPricing');
const { hasFeature, createFeatureUnavailableError } = require('../billing/featureEntitlementService');
const { assertPublicRegistrationAllowed } = require('../emergencyControlService');
const { logger } = require('../../config/logger');
const { PAYMENTS_ENABLED } = require('../../config/env');
const { createPersistedMagicLink, deletePersistedMagicLink } = require('../magicLinkService');
const { recordCheckoutCreated } = require('../financialLedgerService');
const { observeCapacityThresholds } = require('../automationTriggerService');
const { decryptIfEncrypted } = require('../cryptoService');
const { getOrganizationAccessToken } = require('../mercadoPagoCredentialService');
const { createOrRecoverPreference } = require('../ticketCheckoutPreferenceService');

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

    const capacity = Number(event.capacity || 0);
    const occupiedSpots = Number(event.occupied_spots || 0);

    const normalizedSchema = makePublicRegistrationAccountNeutral(
      normalizeRegistrationFormSchema(
        projectSchemaByMode(event.registration_form_schema, event.registration_mode)
      )
    );

    // Public registration never authenticates an existing attendee and never
    // persists the submitted password. Access is established later through a
    // magic link, so password requirements must not vary by account existence.

    const { coreValues, additionalData } = validateRegistrationSubmission(normalizedSchema, submission);
    const configuredTicketTypes = Array.isArray(event.settings?.ticket_types)
      ? event.settings.ticket_types
      : [];
    const selectedTicket = resolveConfiguredTicket(configuredTicketTypes, coreValues.ticket_type);

    // Validate consumed options (Inventory/Limits Check)
    const consumedOptions = await getConsumedOptions(client, event.id);
    for (const field of normalizedSchema.fields) {
      if (['select', 'radio'].includes(field.type)) {
        const selectedVal = additionalData[field.key];
        if (selectedVal) {
          const option = field.options?.find((o) => String(o.value) === String(selectedVal));
          if (option && option.limit != null) {
            const consumed = consumedOptions[field.key]?.[option.value] || 0;
            if (consumed >= option.limit) {
              throw new AppError(`La opción "${option.label}" se encuentra agotada.`, 409, 'OPTION_SOLD_OUT');
            }
          }
        }
      } else if (field.type === 'checkbox') {
        const isChecked = additionalData[field.key];
        if (isChecked && field.limit != null) {
          const consumed = consumedOptions[field.key]?.count || 0;
          if (consumed >= field.limit) {
            throw new AppError(`La opción "${field.label}" se encuentra agotada.`, 409, 'OPTION_SOLD_OUT');
          }
        }
      }
    }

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
    const couponCode = submission.coupon_code ? String(submission.coupon_code).trim().toUpperCase() : null;

    if (couponCode) {
      const couponRes = await client.query(
        `SELECT * FROM event_coupons WHERE event_id = $1 AND code = $2 FOR UPDATE`,
        [event.id, couponCode]
      );
      if (couponRes.rows.length > 0) {
        const coupon = couponRes.rows[0];
        const now = new Date();

        const isStarted = !coupon.valid_from || new Date(coupon.valid_from) <= now;
        const isNotExpired = !coupon.valid_until || new Date(coupon.valid_until) >= now;
        const hasUsesLeft = coupon.usage_limit === null || coupon.times_used < coupon.usage_limit;

        if (isStarted && isNotExpired && hasUsesLeft) {
          const discountVal = Number(coupon.discount_value);
          if (coupon.discount_type !== 'percentage') toMinorUnits(discountVal, orgCurrency);

          const discountBase = selectedTicket ? configuredTicketSubtotal : dynamicTotal;
          let discounted = discountBase;
          if (coupon.discount_type === 'percentage') {
            discounted = discountBase - discountBase * (discountVal / 100);
          } else {
            discounted = discountBase - discountVal;
          }
          const roundedDiscounted = Number(
            Math.max(0, discounted).toFixed(currencyFractionDigits(orgCurrency))
          );
          if (selectedTicket) configuredTicketSubtotal = roundedDiscounted;
          else dynamicTotal = roundedDiscounted;

          additionalData.applied_coupon = {
            code: coupon.code,
            discount_type: coupon.discount_type,
            discount_value: discountVal,
          };

          await client.query(`UPDATE event_coupons SET times_used = times_used + 1 WHERE id = $1`, [
            coupon.id,
          ]);
        } else {
          throw new AppError('El código de descuento no es válido o ha expirado.', 400, 'INVALID_COUPON');
        }
      } else {
        throw new AppError('El código de descuento no es válido.', 400, 'INVALID_COUPON');
      }
    }

    // Save total_amount to additional_data
    additionalData.total_amount = dynamicTotal;
    // New Financial Model: The ticket price + addons (after discount) is the base_amount
    const baseAmount = mercadoPagoService.normalizeAmount(
      selectedTicket
        ? configuredTicketSubtotal
        : mercadoPagoService.normalizeAmount(event.price || 0) + dynamicTotal
    );

    const billingContext = await resolveEventBillingContext(event.id, client);
    const allowsFreeEvents = await hasFeature(event.organization_id, event.id, 'FREE_EVENTS', client);
    if (baseAmount === 0 && !allowsFreeEvents) {
      throw createFeatureUnavailableError('FREE_EVENTS');
    }

    // Ticket sales always use the seller OAuth account, never the platform
    // credential or an event-level legacy override.
    const tenantToken = decryptIfEncrypted(orgQuery.rows[0]?.mp_access_token);
    const feePercent = Number(billingContext.feePercent ?? 0);
    const manualPaymentsEnabled =
      event.settings?.payment_methods?.manual?.enabled === true ||
      event.settings?.allow_offline_payments === true;
    const manualCollection = !tenantToken && manualPaymentsEnabled;

    const pricingMode = normalizePriceMode(
      selectedTicket?.pricing_mode || event.settings?.ticket_pricing_mode,
      { legacyDefault: true }
    );
    // Offline payments have no Marketplace split. Never describe or store a
    // manual transfer as if IdentifiKte had collected the platform commission.
    const appliedFeePercent = manualCollection ? 0 : feePercent;
    const priceBreakdown = calculateTicketPrice({
      baseAmount,
      feePercent: appliedFeePercent,
      pricingMode,
      currency: orgCurrency,
    });
    const platformFeeAmount = priceBreakdown.identifikteFeeAmount;
    const buyerTotal = priceBreakdown.buyerTotal;
    additionalData.ticket_pricing_snapshot = {
      version: 1,
      pricing_mode: pricingMode,
      ticket_type: selectedTicket?.name || String(coreValues.ticket_type || ''),
      ticket_type_id: selectedTicket?.id || null,
      base_amount: priceBreakdown.baseAmount,
      identifikte_fee_percent: feePercent,
      applied_fee_percent: appliedFeePercent,
      identifikte_fee_amount: platformFeeAmount,
      buyer_total: buyerTotal,
      currency: orgCurrency,
      captured_at: new Date().toISOString(),
    };
    if (buyerTotal > 0 && !PAYMENTS_ENABLED) {
      throw new AppError('Los pagos no están disponibles en este momento.', 503, 'PAYMENTS_UNAVAILABLE');
    }

    if (buyerTotal > 0 && !tenantToken && !manualPaymentsEnabled) {
      throw new AppError(
        'El organizador de este evento aun no configuro los metodos de pago',
        400,
        'MP_NOT_CONFIGURED'
      );
    }

    // Determine Provider
    const paymentProvider = buyerTotal > 0 && manualCollection ? 'manual' : 'mercadopago';

    // Idempotency and Capacity adjustment
    // Serialize retries for the same event/contact key. This preserves the
    // existing registration idempotency contract without treating email as
    // proof that two registrations belong to the same person.
    await client.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [
      `${event.id}:${coreValues.email.toLowerCase()}`,
    ]);
    const existingResult = await client.query(
      `SELECT id, payment_status, ticket_type, additional_data, updated_at, participant_profile_id FROM registrations WHERE event_id = $1 AND email = $2`,
      [event.id, coreValues.email.toLowerCase()]
    );
    const existing = existingResult.rows[0];

    if (existing && existing.payment_status === 'paid') {
      throw new AppError('Ya tienes una inscripción pagada para este evento.', 409, 'ALREADY_PAID');
    }

    // Pessimistic Cart Lock (15 minutes)
    const lockWindowMinutes = 15;
    if (existing && existing.payment_status === 'pending') {
      const minutesSinceLastUpdate = (new Date() - new Date(existing.updated_at)) / 1000 / 60;
      if (minutesSinceLastUpdate < lockWindowMinutes) {
        const remainingMinutes = Math.ceil(lockWindowMinutes - minutesSinceLastUpdate);
        throw new AppError(
          `Tienes un proceso de pago en curso para un ticket tipo "${existing.ticket_type}". Por favor complétalo o espera ${remainingMinutes} minutos para iniciar uno nuevo.`,
          409,
          'ACTIVE_CHECKOUT_SESSION'
        );
      }
    }

    if (selectedTicket) {
      const ticketSold = await client.query(
        `SELECT COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' = $2 OR (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' IS NULL AND ticket_type = $3)) AND payment_status IN ('paid', 'pending') AND deleted_at IS NULL`,
        [event.id, selectedTicket.id, selectedTicket.name]
      );
      const existingTicketId = existing?.additional_data?.ticket_pricing_snapshot?.ticket_type_id;
      const ownPending =
        existing?.payment_status === 'pending' &&
        (existingTicketId
          ? existingTicketId === selectedTicket.id
          : existing.ticket_type === selectedTicket.name)
          ? 1
          : 0;
      if (Number(ticketSold.rows[0]?.count || 0) - ownPending >= Number(selectedTicket.quantity)) {
        throw new AppError(
          'Este tipo de entrada ya no tiene lugares disponibles.',
          409,
          'TICKET_TYPE_SOLD_OUT'
        );
      }
    }

    let adjustedOccupiedSpots = occupiedSpots;
    if (existing && existing.payment_status === 'pending') {
      adjustedOccupiedSpots -= 1;
    }

    if (capacity > 0 && adjustedOccupiedSpots >= capacity) {
      throw new AppError('No hay cupos disponibles', 409, 'SOLD_OUT');
    }

    // Always remove password from additional_data before saving to registrations table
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

    let checkout = null;
    let qrResult = null;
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

    // Commit early to release pessimistic lock on 'events'
    await client.query('COMMIT');
    client.release();
    clientReleased = true;
    void observeCapacityThresholds({ organizationId: event.organization_id, eventId: event.id }).catch(
      (error) =>
        logger.warn({
          event: 'capacity_automation_observation_failed',
          eventId: event.id,
          organizationId: event.organization_id,
          errorCode: error.code,
        })
    );

    if (buyerTotal <= 0 && paidRegistration) {
      await db.withTenantTransaction(event.organization_id, async (postCheckoutClient) => {
        qrResult = await ensureRegistrationQrCode(postCheckoutClient, paidRegistration);

        if (qrResult) {
          const attendee = await ensureGuestAccount(
            postCheckoutClient,
            paidRegistration.email,
            paidRegistration.full_name
          );
          const { token: magicToken, tokenHash } = await createPersistedMagicLink({
            client: postCheckoutClient,
            attendeeId: attendee.id,
          });

          const emailJob = await queueRegistrationQrEmail(
            {
              registration: {
                ...registration,
                ...paidRegistration,
                qr_code: qrResult.qrCode,
                qr_image_url: qrResult.qrImageUrl,
              },
              event,
              qrKey: qrResult.qrKey,
              magicToken,
            },
            { client: postCheckoutClient, correlationId: correlationId }
          );
          if (!emailJob) await deletePersistedMagicLink({ client: postCheckoutClient, tokenHash });
        }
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
        checkout = await createOrRecoverPreference({
          organizationId: event.organization_id,
          event,
          registration,
          amount: buyerTotal,
          currencyId: orgCurrency,
          marketplaceFeeAmount: platformFeeAmount,
          createPreference: () =>
            mercadoPagoService.createCheckoutPreference({
              event,
              registration,
              amount: buyerTotal,
              currencyId: orgCurrency,
              tenantToken: accessToken,
              marketplaceFeeAmount: platformFeeAmount,
            }),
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

    if (err?.message && err.message.includes('SOLD_OUT_TRIGGER')) {
      throw new AppError('No hay cupos disponibles. El evento está lleno.', 409, 'SOLD_OUT');
    }

    if (err?.code === '23505') {
      throw new AppError(
        'Ya existe una inscripcion con ese email para este evento',
        409,
        'REGISTRATION_DUPLICATE'
      );
    }

    throw err;
  } finally {
    if (!clientReleased) {
      client.release();
    }
  }
};
module.exports = { createRegistrationCheckout };
