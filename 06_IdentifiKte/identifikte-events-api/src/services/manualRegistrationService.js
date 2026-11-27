const { AppError } = require('../middleware/errorHandler');
const { ensureRegistrationQrCode } = require('./registrationQrCode');
const { queueRegistrationQrEmail } = require('./registrationEmail');
const { recordManualPaymentApproval } = require('./financialLedgerService');
const { assertManualOperationsAllowed } = require('./emergencyControlService');
const { resolveRegistrationParticipant } = require('./registrationParticipantService');
const { quoteOrganizationCommission } = require('./billing/organizationCommission');

const normalizeManualRegistrationInput = (input = {}) => ({
  ...input,
  fullName: String(input.fullName || '').trim(),
  email: String(input.email || '').trim().toLowerCase(),
  amount: Number(input.amount || 0),
});

const createManualRegistration = async ({ client, eventId, organizationId, actorId, input, event }) => {
  if (!client?.query) throw new Error('Database client is required');
  input = normalizeManualRegistrationInput(input);

  await client.query('BEGIN');
  try {
    const eventResult = await client.query(
      `SELECT e.*, COALESCE(NULLIF(e.settings->>'capacity', '')::int, 0) AS capacity
       FROM events e WHERE e.id = $1 ${organizationId ? 'AND e.organization_id = $2' : ''} FOR UPDATE`,
      organizationId ? [eventId, organizationId] : [eventId]
    );
    const lockedEvent = eventResult.rows[0];
    if (!lockedEvent) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    await assertManualOperationsAllowed(client, { organizationId: lockedEvent.organization_id, eventId });

    const capacity = Number(lockedEvent.capacity || 0);
    const occupied = Number(lockedEvent.occupied_spots || 0);
    if (capacity > 0 && occupied >= capacity) {
      throw new AppError('No hay cupos disponibles. El evento está lleno.', 409, 'SOLD_OUT');
    }

    const isComplimentary = input.classification === 'COMPLIMENTARY';
    const amount = Number(input.amount || 0);
    const commission = await quoteOrganizationCommission({ eventId, amount, currency: 'ARS', client });
    const additionalData = { ...input.additionalData, organization_commission_snapshot: commission.snapshot };
    const paymentProvider = 'manual';
    const source = isComplimentary ? 'complimentary' : 'manual';
    const paymentMethod = isComplimentary ? input.paymentMethod : input.paymentMethod;
    const participantProfile = await resolveRegistrationParticipant({
      client,
      organizationId: lockedEvent.organization_id,
      fullName: input.fullName,
      email: input.email || null,
      phone: input.phone || null,
      participantCredential: input.participantCredential,
      participantProfileId: input.participantProfileId,
      allowProfileSelection: true,
    });
    const insert = await client.query(
      `INSERT INTO registrations_base (
        event_id, organization_id, full_name, email, phone, ticket_type, ticket_price,
        payment_status, additional_data, notes, paid_at, payment_approved_at,
        payment_provider, currency, base_amount, buyer_total, identifikte_fee_amount,
        identifikte_fee_percent, approved_by, approved_at, registration_source,
        payment_method, manual_reason, manual_created_by, manual_created_at, updated_at, participant_profile_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'paid', $8, $9, NOW(), NOW(),
        $10, 'ARS', $7, $7, $16, $17, $11, NOW(), $12, $13, $14, $11, NOW(), NOW(), $15)
      RETURNING *`,
      [
        eventId, lockedEvent.organization_id, input.fullName, input.email.toLowerCase(), input.phone || null,
        input.ticketType || null, amount, JSON.stringify(additionalData), input.notes || null,
        paymentProvider, actorId, source, paymentMethod, input.reason, participantProfile.id, commission.amount, commission.feePercent,
      ]
    );
    const registration = insert.rows[0];
    const qrResult = await ensureRegistrationQrCode(client, registration);

    let qrEmailQueued = false;
    if (registration.email) {
      await queueRegistrationQrEmail({
        registration: { ...registration, qr_code: qrResult.qrCode, qr_image_url: qrResult.qrImageUrl },
        event: lockedEvent || event,
        qrKey: qrResult.qrKey,
      }, { client });
      qrEmailQueued = true;
    }

    await recordManualPaymentApproval({
      registration: { ...registration, registration_source: source, payment_method: paymentMethod },
      event: lockedEvent || event,
      actorId,
      client,
    });

    await client.query('COMMIT');
    return {
      registration: { ...registration, qr_code: qrResult.qrCode, qr_image_url: qrResult.qrImageUrl },
      participantProfile,
      qrEmailQueued,
    };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* preserve original error */ }
    throw error;
  }
};

module.exports = { createManualRegistration };
module.exports.normalizeManualRegistrationInput = normalizeManualRegistrationInput;

