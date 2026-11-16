const { AppError } = require('../middleware/errorHandler');
const { normalizeScannerCode, classifyScannerCode } = require('./scannerQrParser');
const { verifyQrPayload } = require('./qrCrypto');
const { resolveActiveCredential } = require('./participantCredentialService');

const fail = (message, status, code) => { throw new AppError(message, status, code); };

const getKitRegistration = async ({ client, organizationId, eventId, code }) => {
  const normalized = normalizeScannerCode(code);
  const parsed = classifyScannerCode(normalized);
  if (parsed.type !== 'registration' || parsed.malformed) fail('Presentá el QR enviado por correo para retirar el kit.', 400, 'KIT_REGISTRATION_QR_REQUIRED');
  const event = await client.query('SELECT settings FROM events WHERE id=$1 AND organization_id=$2', [eventId, organizationId]);
  const secret = event.rows[0]?.settings?.qr_secret;
  const payload = secret ? verifyQrPayload(normalized, secret) : null;
  if (!payload?.valid || payload.eventId !== eventId) fail('QR inválido para este evento.', 400, 'INVALID_KIT_QR');
  const result = await client.query(
    `SELECT id, full_name, participant_profile_id, payment_status FROM registrations_base
     WHERE id=$1 AND event_id=$2 AND organization_id=$3 AND qr_code=$4 AND deleted_at IS NULL FOR UPDATE`,
    [payload.registrationId, eventId, organizationId, normalized],
  );
  const registration = result.rows[0];
  if (!registration) fail('QR inválido o reemplazado.', 400, 'INVALID_KIT_QR');
  if (registration.payment_status !== 'paid') fail('La inscripción no está pagada.', 403, 'KIT_REGISTRATION_UNPAID');
  return registration;
};

const pickupKit = async ({ client, organizationId, eventId, code, cardCode, actorId }) => {
  const registration = await getKitRegistration({ client, organizationId, eventId, code });
  const previous = await client.query(
    'SELECT id, delivered_at FROM registration_kit_pickups WHERE organization_id=$1 AND event_id=$2 AND registration_id=$3',
    [organizationId, eventId, registration.id],
  );
  if (previous.rows[0]) fail('El kit ya fue entregado.', 409, 'KIT_ALREADY_DELIVERED');
  const parsed = classifyScannerCode(normalizeScannerCode(cardCode));
  const credential = parsed.type === 'participant' && !parsed.malformed
    ? await resolveActiveCredential({ client, organizationId, token: parsed.token }) : null;
  if (!credential) fail('Escaneá un carnet vigente para confirmar la entrega.', 400, 'KIT_ACTIVE_CARD_REQUIRED');
  if (!registration.participant_profile_id || registration.participant_profile_id !== credential.participant_profile_id) {
    fail('El carnet no corresponde al participante de esta inscripción. Un administrador debe revisar la vinculación.', 409, 'KIT_CARD_PARTICIPANT_MISMATCH');
  }
  const cards = await client.query(
    `SELECT id, operational_status FROM participant_cards
     WHERE organization_id=$1 AND participant_profile_id=$2 AND operational_status <> 'CANCELLED' FOR UPDATE`,
    [organizationId, credential.participant_profile_id],
  );
  const card = cards.rows[0];
  if (!card) fail('El carnet no está disponible para entrega.', 409, 'KIT_CARD_UNAVAILABLE');
  const result = await client.query(
    `INSERT INTO registration_kit_pickups
      (organization_id,event_id,registration_id,participant_profile_id,card_id,credential_id,delivered_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id,delivered_at`,
    [organizationId, eventId, registration.id, credential.participant_profile_id, card.id, credential.credential_id, actorId],
  );
  // Kit pickup deliberately never changes registrations.checked_in.
  if (card.operational_status === 'ISSUED') {
    await client.query(`UPDATE participant_cards SET operational_status='DELIVERED',delivered_at=NOW(),delivered_by=$1,updated_at=NOW() WHERE id=$2 AND organization_id=$3`, [actorId, card.id, organizationId]);
    await client.query(`INSERT INTO participant_card_history(card_id,organization_id,action,actor_id,metadata) VALUES($1,$2,'DELIVERED',$3,$4::jsonb)`, [card.id, organizationId, actorId, JSON.stringify({ registration_id: registration.id, event_id: eventId })]);
  }
  return { pickup: result.rows[0], registration: { id: registration.id, full_name: registration.full_name }, status: 'delivered' };
};

module.exports = { pickupKit, getKitRegistration };
