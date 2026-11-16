const { syncRegistrationProfileNames } = require('../services/participantProfileNameService');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { normalizeRegistrationFormSchema, validateRegistrationSubmission, makePublicRegistrationAccountNeutral, projectSchemaByMode } = require('../services/registrationFormSchema');
const { ensureRegistrationQrCode } = require('../services/registrationQrCode');
const { queueRegistrationQrEmail } = require('../services/registrationEmail');
const { queuePendingPaymentEmail } = require('../services/pendingPaymentEmail');
const { ensureGuestAccount, loadEventForCheckout, getConsumedOptions } = require('../services/registrationCore');
const { assertEventRegistrationsOpen } = require('../services/eventCompletion');
const { resolveRegistrationParticipant } = require('../services/registrationParticipantService');
const { checkOrgLimit } = require('../middleware/checkLimits');
const mercadoPagoService = require('../services/mercadoPagoService');
const { resolveEventBillingContext } = require('../services/billing/planResolutionService');
const { calculateTicketPrice, currencyFractionDigits, normalizePriceMode, resolveConfiguredTicket, roundCents: toMinorUnits } = require('../services/ticketPricing');
const { hasFeature, createFeatureUnavailableError } = require('../services/billing/featureEntitlementService');
const { assertPublicRegistrationAllowed } = require('../services/emergencyControlService');
const { logger } = require('../config/logger');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');
const { PAYMENTS_ENABLED } = require('../config/env');
const crypto = require('crypto');
const { createPersistedMagicLink, deletePersistedMagicLink } = require('../services/magicLinkService');
const { claimWebhookReceipt, finishWebhookReceipt } = require('../services/providerWebhookReceiptService');
const { runWithGlobalContext } = require('../middleware/tenantContext');
const {
  recordCheckoutCreated,
  recordProviderPaymentEvent,
  recordPartialProviderRefunds,
  reconcileProviderSnapshot,
} = require('../services/financialLedgerService');
const { WEBHOOK_RECEIPT_DOMAINS } = require('../services/paymentContexts');
const { observeCapacityThresholds } = require('../services/automationTriggerService');
const { PAYMENT_TRANSITIONS, recordPaymentAutomationEvent } = require('../services/paymentAutomationService');
const { decryptIfEncrypted } = require('../services/cryptoService');
const { getOrganizationAccessToken } = require('../services/mercadoPagoCredentialService');
const { createOrRecoverPreference } = require('../services/ticketCheckoutPreferenceService');
const { saveDisputeSnapshot } = require('../services/paymentDisputeService');

const resolveWebhookPaymentId = (req) =>
  req.body?.data?.id ||
  req.body?.id ||
  req.query?.['data.id'] ||
  req.query?.id ||
  req.query?.payment_id ||
  null;

const buildEventFromRegistrationRow = (row) => ({
  id: row.event_id,
  name: row.event_name,
  slug: row.event_slug,
  start_date: row.event_start_date,
  end_date: row.event_end_date,
  location: row.event_location,
  settings: row.event_settings,
});



const createRegistrationCheckout = async (req, res, next) => {
  const client = await db.pool.connect();
  let clientReleased = false;

  try {
    const { slug } = req.params;

    // Serialize registrations per event so the capacity check and insert see a stable count.
    await client.query('BEGIN');

    const event = await loadEventForCheckout(client, slug);
    // Public checkout starts without an organization context. Once the event
    // is resolved, every subsequent read/write must run under that tenant's
    // RLS context inside the same transaction.
    await db.applyContext(client, { organizationId: event.organization_id, scope: 'tenant' });
    await assertPublicRegistrationAllowed(client, { organizationId: event.organization_id, eventId: event.id });
    
    // Check attendees limit at the organization level
    await checkOrgLimit(event.organization_id, 'attendees', { eventId: event.id }, client);

    const capacity = Number(event.capacity || 0);
    const occupiedSpots = Number(event.occupied_spots || 0);

    const normalizedSchema = makePublicRegistrationAccountNeutral(
      normalizeRegistrationFormSchema(projectSchemaByMode(event.registration_form_schema, event.registration_mode))
    );
    
    // Public registration never authenticates an existing attendee and never
    // persists the submitted password. Access is established later through a
    // magic link, so password requirements must not vary by account existence.

    const { coreValues, additionalData } = validateRegistrationSubmission(normalizedSchema, req.body);
    const configuredTicketTypes = Array.isArray(event.settings?.ticket_types) ? event.settings.ticket_types : [];
    const selectedTicket = resolveConfiguredTicket(configuredTicketTypes, coreValues.ticket_type);
    
    // Validate consumed options (Inventory/Limits Check)
    const consumedOptions = await getConsumedOptions(client, event.id);
    for (const field of normalizedSchema.fields) {
      if (['select', 'radio'].includes(field.type)) {
        const selectedVal = additionalData[field.key];
        if (selectedVal) {
          const option = field.options?.find(o => String(o.value) === String(selectedVal));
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
    
    const calculateRegistrationTotal = require('../services/registrationFormSchema').calculateRegistrationTotal;
    // SECURITY FIX: Execute mathematical calculations ONLY on strictly validated and sanitized Zod data, NEVER on raw req.body
    const combinedValidData = { ...coreValues, ...additionalData };
    let dynamicTotal = calculateRegistrationTotal(normalizedSchema, combinedValidData);
    let configuredTicketSubtotal = selectedTicket ? mercadoPagoService.normalizeAmount(Number(selectedTicket.price) + dynamicTotal) : null;
    const orgQuery = await client.query(`
      SELECT bd.mp_access_token, o.currency
        FROM organizations o
        LEFT JOIN billing_details bd ON o.id = bd.organization_id
       WHERE o.id = $1
    `, [event.organization_id]);
    const orgCurrency = orgQuery.rows[0]?.currency || 'ARS';
    // Reject amounts that the currency policy cannot represent before a coupon
    // is consumed or a registration/payment attempt is created.
    if (selectedTicket) toMinorUnits(Number(selectedTicket.price), orgCurrency);
    else toMinorUnits(Number(event.price || 0), orgCurrency);
    toMinorUnits(dynamicTotal, orgCurrency);

    // Apply Coupon Logic
    const couponCode = req.body.coupon_code ? String(req.body.coupon_code).trim().toUpperCase() : null;
    let appliedCoupon = null;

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
          appliedCoupon = coupon;
          const discountVal = Number(coupon.discount_value);
          if (coupon.discount_type !== 'percentage') toMinorUnits(discountVal, orgCurrency);
          
          const discountBase = selectedTicket ? configuredTicketSubtotal : dynamicTotal;
          let discounted = discountBase;
          if (coupon.discount_type === 'percentage') {
            discounted = discountBase - (discountBase * (discountVal / 100));
          } else {
            discounted = discountBase - discountVal;
          }
          const roundedDiscounted = Number(Math.max(0, discounted).toFixed(currencyFractionDigits(orgCurrency)));
          if (selectedTicket) configuredTicketSubtotal = roundedDiscounted;
          else dynamicTotal = roundedDiscounted;
          
          additionalData.applied_coupon = {
            code: coupon.code,
            discount_type: coupon.discount_type,
            discount_value: discountVal
          };

          await client.query(
            `UPDATE event_coupons SET times_used = times_used + 1 WHERE id = $1`,
            [coupon.id]
          );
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
    const baseAmount = mercadoPagoService.normalizeAmount(selectedTicket ? configuredTicketSubtotal : mercadoPagoService.normalizeAmount(event.price || 0) + dynamicTotal);

    const billingContext = await resolveEventBillingContext(event.id, client);
    const allowsFreeEvents = await hasFeature(event.organization_id, event.id, 'FREE_EVENTS', client);
    if (baseAmount === 0 && !allowsFreeEvents) {
      throw createFeatureUnavailableError('FREE_EVENTS');
    }
    
    // Ticket sales always use the seller OAuth account, never the platform
    // credential or an event-level legacy override.
    const tenantToken = decryptIfEncrypted(orgQuery.rows[0]?.mp_access_token);
    const feePercent = Number(billingContext.feePercent ?? 0);
    const manualPaymentsEnabled = event.settings?.payment_methods?.manual?.enabled === true || event.settings?.allow_offline_payments === true;
    const manualCollection = !tenantToken && manualPaymentsEnabled;

    const pricingMode = normalizePriceMode(selectedTicket?.pricing_mode || event.settings?.ticket_pricing_mode, { legacyDefault: true });
    // Offline payments have no Marketplace split. Never describe or store a
    // manual transfer as if IdentifiKte had collected the platform commission.
    const appliedFeePercent = manualCollection ? 0 : feePercent;
    const priceBreakdown = calculateTicketPrice({ baseAmount, feePercent: appliedFeePercent, pricingMode, currency: orgCurrency });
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
      throw new AppError('El organizador de este evento aun no configuro los metodos de pago', 400, 'MP_NOT_CONFIGURED');
    }

    // Determine Provider
    const paymentProvider = buyerTotal > 0 && manualCollection ? 'manual' : 'mercadopago';

    // Idempotency and Capacity adjustment
    // Serialize retries for the same event/contact key. This preserves the
    // existing registration idempotency contract without treating email as
    // proof that two registrations belong to the same person.
    await client.query(
      `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
      [`${event.id}:${coreValues.email.toLowerCase()}`]
    );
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
        throw new AppError(`Tienes un proceso de pago en curso para un ticket tipo "${existing.ticket_type}". Por favor complétalo o espera ${remainingMinutes} minutos para iniciar uno nuevo.`, 409, 'ACTIVE_CHECKOUT_SESSION');
      }
    }

    if (selectedTicket) {
      const ticketSold = await client.query(
        `SELECT COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' = $2 OR (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' IS NULL AND ticket_type = $3)) AND payment_status IN ('paid', 'pending') AND deleted_at IS NULL`,
        [event.id, selectedTicket.id, selectedTicket.name]
      );
      const existingTicketId = existing?.additional_data?.ticket_pricing_snapshot?.ticket_type_id;
      const ownPending = existing?.payment_status === 'pending'
        && (existingTicketId ? existingTicketId === selectedTicket.id : existing.ticket_type === selectedTicket.name) ? 1 : 0;
      if (Number(ticketSold.rows[0]?.count || 0) - ownPending >= Number(selectedTicket.quantity)) {
        throw new AppError('Este tipo de entrada ya no tiene lugares disponibles.', 409, 'TICKET_TYPE_SOLD_OUT');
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
    const participantProfile = existing?.participant_profile_id && !req.body.participant_credential
      ? { id: existing.participant_profile_id }
      : await resolveRegistrationParticipant({
        client,
        organizationId: event.organization_id,
        fullName: coreValues.full_name,
        email: coreValues.email,
        phone: coreValues.phone,
        participantCredential: req.body.participant_credential,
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
        participantProfile.id
      ]
    );

    const registration = registrationResult.rows[0];

    if (!registration) {
      assertEventRegistrationsOpen(event);
      throw new AppError('Ya tienes una inscripción procesada para este evento.', 409, 'ALREADY_PAID');
    }

    await syncRegistrationProfileNames({ client, organizationId: event.organization_id, profileIds: [registration.participant_profile_id] });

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
    void observeCapacityThresholds({ organizationId: event.organization_id, eventId: event.id }).catch((error) => logger.warn({ event: 'capacity_automation_observation_failed', eventId: event.id, organizationId: event.organization_id, errorCode: error.code }));

    if (buyerTotal <= 0 && paidRegistration) {
      await db.withTenantTransaction(event.organization_id, async (postCheckoutClient) => {
        qrResult = await ensureRegistrationQrCode(postCheckoutClient, paidRegistration);

        if (qrResult) {
          const attendee = await ensureGuestAccount(postCheckoutClient, paidRegistration.email, paidRegistration.full_name);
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
            { client: postCheckoutClient, correlationId: req.correlationId }
          );
          if (!emailJob) await deletePersistedMagicLink({ client: postCheckoutClient, tokenHash });
        }
      });
    }

    // Make external HTTP call outside the transaction
    if (paymentProvider === 'manual') {
      // Offline payment mode: skip Mercado Pago, return pending registration
      const publicRegistration = Object.fromEntries(
        Object.entries(registration).filter(([key]) => key !== 'participant_profile_id')
      );
      return res.json({
        success: true,
        data: {
          checkout_url: null,
          registration: publicRegistration,
          payment_status: 'pending',
          qr_code: null
        }
      });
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
        const accessToken = await db.withTenantTransaction(event.organization_id, () => getOrganizationAccessToken(event.organization_id));
        checkout = await createOrRecoverPreference({
          organizationId: event.organization_id,
          event,
          registration,
          amount: buyerTotal,
          currencyId: orgCurrency,
          marketplaceFeeAmount: platformFeeAmount,
          createPreference: () => mercadoPagoService.createCheckoutPreference({
            event, registration, amount: buyerTotal, currencyId: orgCurrency,
            tenantToken: accessToken, marketplaceFeeAmount: platformFeeAmount,
          }),
        });
      } catch (err) {
        logger.error({ err, registrationId: registration.id }, 'Error creating MP checkout preference');
        if (String(err?.code || '').startsWith('CHECKOUT_PREFERENCE_')) throw err;
        throw new AppError('Error al procesar el pago. Por favor intenta nuevamente.', 502, 'MP_ERROR');
      }
    }

    res.status(201).json({
      success: true,
      data: {
        registration: {
          id: registration.id,
          eventId: registration.event_id,
          full_name: registration.full_name,
          email: registration.email,
          phone: registration.phone,
          ticket_type: registration.ticket_type,
          amount: registration.ticket_price,
          ticket_price: registration.ticket_price,
          base_amount: registration.base_amount,
          identifikte_fee_amount: registration.identifikte_fee_amount,
          buyer_total: registration.buyer_total,
          currency: registration.currency,
          additional_data: registration.additional_data,
          payment_status: buyerTotal > 0 ? 'pending' : 'paid',
          paid_at: buyerTotal > 0 ? null : new Date().toISOString(),
          qr_code: qrResult?.qrCode || null,
          qr_image_url: qrResult?.qrImageUrl || null,
          created_at: registration.created_at,
        },
        checkout,
      },
    });
  } catch (err) {
    if (!clientReleased) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback errors.
      }
    }

    if (err?.message && err.message.includes('SOLD_OUT_TRIGGER')) {
      return next(new AppError('No hay cupos disponibles. El evento está lleno.', 409, 'SOLD_OUT'));
    }

    if (err?.code === '23505') {
      return next(new AppError('Ya existe una inscripcion con ese email para este evento', 409, 'REGISTRATION_DUPLICATE'));
    }

    next(err);
  } finally {
    if (!clientReleased) {
      client.release();
    }
  }
};

const mercadoPagoWebhook = async (req, res, next) => {
  try {
    // 1. Validacion de Firma y Replay Attacks
    mercadoPagoService.verifyWebhookSignature(req);
  } catch (err) {
    return res.status(err.statusCode || 403).json({ success: false, error: err.message, code: err.code });
  }

  return runWithGlobalContext(
    { actor: { type: 'internal_webhook', name: 'mercadopago-ticketing-webhook' }, reason: 'ticketing-provider-webhook' },
    async () => {
    let client = null;
    let webhookReceiptId = null;
    let finishReceipt = async () => {};
    let tokenOrganizationId = null;

    try {
      const resourceId = resolveWebhookPaymentId(req);
      const eventType = String(req.body?.type || req.body?.action || req.body?.data?.type || req.query?.topic || 'payment').toLowerCase();
      const isChargeback = eventType.includes('chargeback');
      const isClaim = eventType.includes('claim');
      const isPayment = !isChargeback && !isClaim && eventType.includes('payment');

      // Phase A: claim the durable receipt and resolve the organizer token in
      // one short authorized webhook transaction. No contextual query may
      // run before BEGIN; the database wrapper applies global RLS context
      // only for this trusted provider lookup/receipt phase.
      client = await db.pool.connect();
      await client.query('BEGIN');

      const claim = await claimWebhookReceipt({
        provider: 'mercadopago',
        domain: WEBHOOK_RECEIPT_DOMAINS.ticketing,
        providerEventId: req.body?.id || req.body?.data?.id || resourceId || crypto.randomUUID(),
        providerPaymentId: isPayment ? resourceId : null,
        requestId: req.headers['x-request-id'],
        eventType,
        body: req.body,
      }, { client });
      if (claim.duplicate) {
        await client.query('COMMIT');
        client.release();
        client = null;
        return res.status(200).json({ success: true, ignored: true, reason: 'duplicate_webhook' });
      }
      webhookReceiptId = claim.receipt.id;
      finishReceipt = async (status, error, transactionClient = null) => {
        try {
          await finishWebhookReceipt(webhookReceiptId, status, error, { client: transactionClient });
        } catch (receiptError) {
          logger.warn({ err: receiptError, webhookReceiptId }, 'Unable to finalize Mercado Pago webhook receipt');
        }
      };

      const mpUserId = req.body?.user_id;
      let sellerId = null;

      if (mpUserId) {
        const tokenRes = await client.query(
          'SELECT organization_id, mp_user_id FROM billing_details WHERE mp_user_id = $1',
          [String(mpUserId)]
        );
        if (tokenRes.rows.length > 0) {
          tokenOrganizationId = tokenRes.rows[0].organization_id;
          sellerId = String(tokenRes.rows[0].mp_user_id);
        }
      }

      await client.query('COMMIT');
      client.release();
      client = null;

      if (!resourceId) {
        await finishReceipt('ignored');
        return res.status(200).json({ success: true, ignored: true, reason: 'resource_id_missing' });
      }
      if (!isPayment && !isChargeback && !isClaim) {
        await finishReceipt('ignored');
        return res.status(200).json({ success: true, ignored: true, reason: 'unsupported_topic' });
      }
      if (!tokenOrganizationId || !sellerId) {
        const identityError = new AppError('No se pudo verificar la cuenta vendedora de la notificación.', 503, 'MERCADOPAGO_SELLER_IDENTITY_UNRESOLVED');
        await finishReceipt('failed', identityError);
        return res.status(503).json({ success: false, error: identityError.message, code: identityError.code });
      }
      const tenantToken = await db.withTenantTransaction(tokenOrganizationId, () => getOrganizationAccessToken(tokenOrganizationId));

      if (isChargeback || isClaim) {
        const dispute = isChargeback
          ? await mercadoPagoService.fetchChargeback(resourceId, tenantToken, sellerId)
          : await mercadoPagoService.fetchClaim(resourceId, tenantToken);
        let relatedPaymentId = null;
        if (isChargeback) {
          relatedPaymentId = dispute.payment_id || dispute.payments?.find((item) => item?.id)?.id || null;
        } else if (String(dispute.resource || '').toLowerCase() === 'payment' && dispute.resource_id) {
          relatedPaymentId = String(dispute.resource_id);
        }
        if (relatedPaymentId) {
          const relatedPayment = await mercadoPagoService.fetchPayment(relatedPaymentId, tenantToken);
          if (relatedPayment.collector_id != null && String(relatedPayment.collector_id) !== sellerId) {
            throw new AppError('El caso corresponde a otra cuenta vendedora.', 409, 'MERCADOPAGO_DISPUTE_SELLER_MISMATCH');
          }
        }
        client = await db.pool.connect();
        await client.query('BEGIN');
        await db.applyContext(client, { organizationId: tokenOrganizationId, scope: 'tenant' });
        await saveDisputeSnapshot({
          client, organizationId: tokenOrganizationId,
          caseType: isChargeback ? 'chargeback' : 'claim',
          notifiedCaseId: resourceId, paymentId: relatedPaymentId, resource: dispute,
        });
        await finishReceipt('processed', null, client);
        await client.query('COMMIT');
        return res.status(200).json({ success: true, dispute: true, caseId: String(dispute.id || resourceId) });
      }

      const paymentId = resourceId;

      // Provider lookup deliberately happens after Phase A commits. A slow
      // Mercado Pago response must not hold a PostgreSQL transaction open.
      const payment = await mercadoPagoService.fetchPayment(paymentId, tenantToken);
      if (payment.collector_id != null && String(payment.collector_id) !== sellerId) {
        throw new AppError('El pago pertenece a otra cuenta vendedora.', 409, 'MERCADOPAGO_COLLECTOR_MISMATCH');
      }
      const referenceId = mercadoPagoService.getPaymentReferenceId(payment);

      if (!referenceId) {
        throw new AppError('Mercado Pago no envio una referencia valida', 400, 'MERCADOPAGO_REFERENCE_REQUIRED');
      }
      const providerRefunds = referenceId.startsWith('WALLET_')
        ? []
        : await mercadoPagoService.fetchPaymentRefunds(paymentId, tenantToken);

      // Phase B: apply the provider result and finalize the same durable
      // receipt in one short transaction.
      client = await db.pool.connect();
      await client.query('BEGIN');

      if (referenceId.startsWith('WALLET_')) {
      const walletTxId = referenceId.replace('WALLET_', '');
      
      try {
        // Step 1: Read the transaction WITHOUT locking to know which wallet to lock first (anti-deadlock)
        const initialTxResult = await client.query(
          `SELECT wt.wallet_id, e.organization_id
           FROM wallet_transactions wt
           INNER JOIN wallets w ON w.id = wt.wallet_id
           INNER JOIN events_base e ON e.id = w.event_id
           WHERE wt.id = $1`,
          [walletTxId]
        );
        
        if (initialTxResult.rows.length === 0) {
          await client.query('ROLLBACK');
          await finishReceipt('ignored');
          return res.status(200).json({ success: true, ignored: true, reason: 'wallet_tx_not_found' });
        }
        
        const walletId = initialTxResult.rows[0].wallet_id;
        if (tokenOrganizationId && String(tokenOrganizationId) !== String(initialTxResult.rows[0].organization_id)) {
          throw new AppError('El pago no pertenece a la organizaciÃ³n esperada', 409, 'ORGANIZATION_MISMATCH');
        }
        
        // Step 2: Lock wallet FIRST (anti-deadlock order: wallets -> wallet_transactions)
        await client.query(`SELECT id FROM wallets WHERE id = $1 FOR UPDATE`, [walletId]);
        
        // Step 3: Lock transaction SECOND
        const txResult = await client.query(
          `SELECT * FROM wallet_transactions WHERE id = $1 FOR UPDATE`,
          [walletTxId]
        );
        const tx = txResult.rows[0];

        const nextStatus = mercadoPagoService.mapMercadoPagoStatus(payment.status);
        
        // Handle Topup Approval
        if (nextStatus === 'paid' && tx.reference_id === 'PENDING') {
          await client.query(
            `UPDATE wallet_transactions SET reference_id = $1 WHERE id = $2`,
            [paymentId, walletTxId]
          );
          await client.query(
            `UPDATE wallets SET balance = balance + $1, updated_at = NOW() WHERE id = $2`,
            [tx.amount, walletId]
          );
        }
        
        // Handle Topup Reversal / Chargeback / Refund
        // If the webhook reports refunded/charged_back, AND we already applied the funds (reference_id = paymentId)
        const terminalNegativeStates = ['refunded', 'charged_back', 'cancelled'];
        if (terminalNegativeStates.includes(nextStatus) && tx.reference_id === paymentId) {
          // Prevent double deducting by checking if we already registered a refund for this paymentId
          const refundCheck = await client.query(
            `SELECT id FROM wallet_transactions WHERE wallet_id = $1 AND reference_id = $2 AND type = 'REFUND'`,
            [walletId, `REFUND_${paymentId}`]
          );
          
          if (refundCheck.rows.length === 0) {
            // Deduct funds from wallet (can go negative, which means they owe money)
            await client.query(
              `UPDATE wallets SET balance = balance - $1, updated_at = NOW() WHERE id = $2`,
              [tx.amount, walletId]
            );
            
            // Register compensation transaction
            await client.query(
              `INSERT INTO wallet_transactions (wallet_id, type, amount, description, reference_id)
               VALUES ($1, 'REFUND', $2, 'Reverso de recarga por contracargo/reembolso', $3)`,
              [walletId, -Math.abs(tx.amount), `REFUND_${paymentId}`]
            );
            
            // Mark original transaction as reversed
            await client.query(
              `UPDATE wallet_transactions SET reference_id = $1 WHERE id = $2`,
              [`REVERSED_${paymentId}`, walletTxId]
            );
          }
        } else if (terminalNegativeStates.includes(nextStatus) && tx.reference_id === 'PENDING') {
           // It failed before being paid, just mark as failed
           await client.query(
             `UPDATE wallet_transactions SET reference_id = $1 WHERE id = $2`,
             [`FAILED_${paymentId}`, walletTxId]
           );
        }

        await finishReceipt('processed', null, client);
        await client.query('COMMIT');
        return res.status(200).json({ success: true });
      } catch (txErr) {
        throw txErr;
      }
    }

    const registrationId = referenceId;

    const registrationResult = await client.query(
      `
        SELECT
          r.*,
          e.slug AS event_slug,
          e.name AS event_name,
          e.start_date AS event_start_date,
          e.end_date AS event_end_date,
          e.location AS event_location,
          e.settings AS event_settings
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        WHERE r.id = $1
        FOR UPDATE
      `,
      [registrationId]
    );

    if (registrationResult.rows.length === 0) {
      throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
    }

    const registration = registrationResult.rows[0];

    if (String(tokenOrganizationId) !== String(registration.organization_id)) {
      throw new AppError('El pago no pertenece a la organizaciÃ³n esperada', 409, 'ORGANIZATION_MISMATCH');
    }

    // The provider snapshot remains authoritative. Establish the owning
    // tenant before writing the internal audit ledger.
    await db.applyContext(client, { organizationId: registration.organization_id, scope: 'tenant' });

    // 2. Autenticidad (Metadata validation against our DB)
    if (payment.metadata?.event_id && payment.metadata.event_id !== registration.event_id) {
      throw new AppError('El pago pertenece a otro evento', 409, 'EVENT_MISMATCH');
    }

    const nextStatus = mercadoPagoService.mapMercadoPagoStatus(payment.status);
    const currentStatus = registration.payment_status;
    const reconciliation = reconcileProviderSnapshot({ registration, payment });
    const expectedAmount = reconciliation.expectedAmount;
    const paidAmount = reconciliation.providerAmount;
    const confirmedRefunds = providerRefunds.filter((refund) => ['approved', 'processed', 'refunded', 'success'].includes(String(refund.status || '').toLowerCase()));
    const confirmedRefundTotal = confirmedRefunds.reduce((sum, refund) => sum + (Number.isFinite(Number(refund.amount)) ? Number(refund.amount) : 0), 0);
    const isPartialRefund = currentStatus === 'paid'
      && confirmedRefundTotal > 0 && confirmedRefundTotal < expectedAmount;
    const refundEvidenceUnknown = nextStatus === 'refunded' && currentStatus === 'paid' && confirmedRefundTotal <= 0;
    const isFullRefund = currentStatus === 'paid' && confirmedRefundTotal >= expectedAmount;

    // 3. Idempotencia: Si ya estaba pagado y el nuevo status es 'paid', abortar temprano (no error, solo 200 OK silencioso)
    if (currentStatus === 'paid' && nextStatus === 'paid' && confirmedRefundTotal <= 0) {
      await client.query('ROLLBACK');
      await finishReceipt('ignored');
      return res.status(200).json({ success: true, ignored: true, reason: 'already_paid' });
    }

    // 4. Validacion de Monto y Moneda
    if (!reconciliation.matched && reconciliation.mismatches.includes('amount')) {
      throw new AppError('El monto pagado no coincide con la inscripcion', 409, 'AMOUNT_MISMATCH', {
        expectedAmount,
        paidAmount,
      });
    }

    if (reconciliation.mismatches.includes('currency')) {
      throw new AppError('La moneda de pago no coincide', 409, 'CURRENCY_MISMATCH');
    }

    if (reconciliation.mismatches.includes('event_id')) {
      throw new AppError('El pago pertenece a otro evento', 409, 'EVENT_MISMATCH');
    }

    // Capturar fees de MP si vienen (processor_fee)
    const processorFee = reconciliation.processorFee;
    const moneyReleaseDate = payment.money_release_date ? new Date(payment.money_release_date).toISOString() : null;

    // 5. Máquina de Estados Profesional (Strict FSM)
    let resolvedStatus = currentStatus;
    const terminalStates = ['refunded', 'cancelled', 'charged_back'];

    if (terminalStates.includes(currentStatus) && !terminalStates.includes(nextStatus)) {
      // Regla 1: Inmutabilidad Terminal. Si el ticket ya fue cancelado, reembolsado o contracargado,
      // ignoramos webhooks tardíos de 'paid' o 'pending' para evitar revivir el ticket.
      // (Nota: Permitimos transición entre estados terminales, ej. cancelled -> refunded).
      await client.query('ROLLBACK');
      await finishReceipt('ignored');
      return res.status(200).json({ success: true, ignored: true, reason: 'terminal_state_immutable' });
    }

    if (isFullRefund) {
      resolvedStatus = 'refunded';
    } else if (isPartialRefund || refundEvidenceUnknown) {
      // Do not revoke a paid ticket on a partial refund (or on a provider
      // status that cannot be reconciled to any refund amount).
      resolvedStatus = currentStatus;
    } else if (terminalStates.includes(nextStatus)) {
      // Regla 2: Terminal Destructivo. Cualquier reembolso o contracargo invalida todo inmediatamente.
      // Si el ticket era "paid", pasará a ser "refunded", "cancelled" o "charged_back".
      resolvedStatus = nextStatus;
    } else if (currentStatus === 'pending' && nextStatus === 'paid') {
      // Regla 3: Aprobación. Si no está en estado terminal, se aprueba el ticket.
      resolvedStatus = 'paid';
    } else if (nextStatus === 'pending' && currentStatus !== 'paid') {
      // Regla 4: Preservación. Ignora webhooks 'pending' retrasados si ya está 'paid'.
      resolvedStatus = 'pending';
    }

    const paidAt = resolvedStatus === 'paid' ? registration.paid_at || new Date() : registration.paid_at;
    const providerPaymentId = String(payment.id || paymentId);
    
    const updatedRegistrationResult = await client.query(
      `
        UPDATE registrations_base
        SET payment_id = $1,
            provider_payment_id = $1,
            payment_status = $2::varchar(50),
            paid_at = $3::timestamp without time zone,
            payment_approved_at = $3::timestamp with time zone,
            ticket_price = COALESCE(ticket_price, $4),
            buyer_total = COALESCE(buyer_total, $4),
            additional_data = jsonb_set(
              CASE
                WHEN $2::varchar(50) = 'refunded' AND COALESCE(additional_data, '{}'::jsonb) ? 'refund_request'
                  THEN jsonb_set(COALESCE(additional_data, '{}'::jsonb), '{refund_request,status}', to_jsonb('completed'::text), true)
                ELSE COALESCE(additional_data, '{}'::jsonb)
              END,
              '{mp_status}', to_jsonb($6::text)
            ),
            processor_fee = COALESCE(processor_fee, $7),
            money_release_date = COALESCE(money_release_date, $8),
            updated_at = NOW(),
            qr_code = CASE WHEN $2::varchar(50) IN ('refunded', 'cancelled', 'charged_back') THEN NULL ELSE qr_code END,
            qr_image_url = CASE WHEN $2::varchar(50) IN ('refunded', 'cancelled', 'charged_back') THEN NULL ELSE qr_image_url END
        WHERE id = $5
        RETURNING *
      `,
      [
        providerPaymentId,
        resolvedStatus,
        paidAt ? new Date(paidAt).toISOString() : null,
        expectedAmount,
        registration.id,
        payment.status || '',
        processorFee,
        moneyReleaseDate
      ]
    );

    const negativeTransition = resolvedStatus === 'refunded'
      ? PAYMENT_TRANSITIONS.REFUND
      : resolvedStatus === 'charged_back'
        ? PAYMENT_TRANSITIONS.CHARGEBACK
        : null;
    if (negativeTransition && currentStatus !== resolvedStatus) {
      await recordPaymentAutomationEvent({
        client,
        organizationId: registration.organization_id,
        eventId: registration.event_id,
        registrationId: registration.id,
        paymentId: providerPaymentId,
        transitionType: negativeTransition,
        amount: updatedRegistrationResult.rows[0]?.buyer_total ?? updatedRegistrationResult.rows[0]?.ticket_price ?? expectedAmount,
        occurredAt: new Date(),
        metadata: { source: 'mercadopago_webhook', providerEventId: req.body?.id || req.body?.data?.id || paymentId },
      });
    }

    if (resolvedStatus === 'paid') {
      const qrResult = await ensureRegistrationQrCode(client, updatedRegistrationResult.rows[0]);
      const emailRegistration = {
        ...registration,
        ...updatedRegistrationResult.rows[0],
        qr_code: qrResult.qrCode,
        qr_image_url: qrResult.qrImageUrl,
      };

      if (currentStatus !== 'paid' || !registration.qr_code) {
        const attendee = await ensureGuestAccount(client, emailRegistration.email, emailRegistration.full_name);
        const { token: magicToken, tokenHash } = await createPersistedMagicLink({ client, attendeeId: attendee.id });

        const emailJob = await queueRegistrationQrEmail(
          {
            registration: emailRegistration,
            event: buildEventFromRegistrationRow(registration),
            qrKey: qrResult.qrKey,
            magicToken
          },
          { client, correlationId: req.correlationId }
        );
        if (!emailJob) await deletePersistedMagicLink({ client, tokenHash });
      }

      await recordProviderPaymentEvent({
        registration: updatedRegistrationResult.rows[0],
        event: buildEventFromRegistrationRow(registration),
        payment,
        providerEventId: req.body?.id || req.body?.data?.id || paymentId,
        providerPaymentId,
        resolvedStatus,
        processorFee,
        client,
      });
      if (isPartialRefund || refundEvidenceUnknown) {
        await recordPartialProviderRefunds({ registration: updatedRegistrationResult.rows[0], event: buildEventFromRegistrationRow(registration), refunds: providerRefunds, providerPaymentId, client });
      } else if (resolvedStatus === 'refunded') {
        await recordPartialProviderRefunds({ registration: updatedRegistrationResult.rows[0], event: buildEventFromRegistrationRow(registration), refunds: providerRefunds, providerPaymentId, client, recordLedger: false, stateOverride: 'full' });
      }

      await finishReceipt('processed', null, client);
      await client.query('COMMIT');

      res.status(200).json({
        success: true,
        data: {
          registrationId: registration.id,
          paymentId: String(payment.id || paymentId),
          paymentStatus: resolvedStatus,
          amount: expectedAmount,
        },
      });

      return;
    }

    await recordProviderPaymentEvent({
      registration: updatedRegistrationResult.rows[0],
      event: buildEventFromRegistrationRow(registration),
      payment,
      providerEventId: req.body?.id || req.body?.data?.id || paymentId,
      providerPaymentId,
      resolvedStatus,
      processorFee,
      client,
    });
    if (isPartialRefund || refundEvidenceUnknown) {
      await recordPartialProviderRefunds({ registration: updatedRegistrationResult.rows[0], event: buildEventFromRegistrationRow(registration), refunds: providerRefunds, providerPaymentId, client });
    } else if (resolvedStatus === 'refunded') {
      await recordPartialProviderRefunds({ registration: updatedRegistrationResult.rows[0], event: buildEventFromRegistrationRow(registration), refunds: providerRefunds, providerPaymentId, client, recordLedger: false, stateOverride: 'full' });
    }

    await finishReceipt('processed', null, client);
    await client.query('COMMIT');

    res.status(200).json({
      success: true,
      data: {
        registrationId: registration.id,
        paymentId: String(payment.id || paymentId),
        paymentStatus: resolvedStatus,
        amount: expectedAmount,
      },
    });
  } catch (err) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback errors.
      }
    }

    await finishReceipt('failed', err);

    if (err?.message && err.message.includes('SOLD_OUT_TRIGGER')) {
      return res.status(409).json({ success: false, error: 'No hay cupos disponibles. El evento está lleno.', code: 'SOLD_OUT' });
    }

    next(err);
  } finally {
    client?.release();
  }
    }
  );
};

module.exports = {
  createRegistrationCheckout,
  mercadoPagoWebhook,
};

