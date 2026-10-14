const crypto = require('node:crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { requireAttendeeContext } = require('../auth/identityContext');
const portal = require('../services/attendeePortalService');

const GENERIC_CLAIM_MESSAGE = 'No es posible vincular perfiles automáticamente con la información disponible. Contacta a la organización para solicitar una revisión.';
const recordClaimEvent = (client, attendeeId, actionCode, identityId = null, reasonCode = null) => client.query(
  `INSERT INTO attendee_identity_link_audit(attendee_id,participant_identity_id,action_code,reason_code)
   VALUES($1,$2,$3,$4)`,
  [attendeeId, identityId, actionCode, reasonCode]
);

const listOrganizations = async (req, res, next) => {
  try {
    const organizations = await portal.listOwnedOrganizations(requireAttendeeContext(req).id);
    res.json({ success: true, data: { organizations: organizations.map(({ id, name, logo }) => ({ id, name, logo })) } });
  } catch (error) { next(error); }
};

const listEvents = async (req, res, next) => {
  try {
    res.json({ success: true, data: { events: await portal.listOwnedEvents(requireAttendeeContext(req).id) } });
  } catch (error) { next(error); }
};

const getEventDetail = async (req, res, next) => {
  try {
    const detail = await portal.getOwnedEventDetail(requireAttendeeContext(req).id, req.params.registrationId);
    if (!detail) throw new AppError('Recurso no encontrado', 404, 'NOT_FOUND');
    res.json({ success: true, data: detail });
  } catch (error) { next(error); }
};

const listCards = async (req, res, next) => {
  try {
    res.json({ success: true, data: { cards: await portal.listOwnedCards(requireAttendeeContext(req).id) } });
  } catch (error) { next(error); }
};

const requestIdentityLink = async (req, res, next) => {
  const attendeeId = requireAttendeeContext(req).id;
  try {
    // Profile/registration contact email has no verified provenance in the
    // current schema. Control of an attendee email therefore cannot establish
    // historical identity ownership. Keep this endpoint generic and fail closed
    // until an explicitly trusted source is introduced.
    await db.withPublicTransaction((client) => recordClaimEvent(
      client, attendeeId, 'REQUESTED', null, 'NO_VERIFIABLE_CANDIDATE_SOURCE'
    ));
    res.json({ success: true, data: { message: GENERIC_CLAIM_MESSAGE } });
  } catch (error) { next(error); }
};

const confirmIdentityLink = async (req, res, next) => {
  const attendeeId = requireAttendeeContext(req).id;
  const token = String(req.body?.token || '');
  if (!/^[a-f0-9]{64}$/i.test(token)) return next(new AppError('El enlace es inválido o expiró.', 400, 'INVALID_IDENTITY_LINK'));
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  try {
    await db.withPublicTransaction(async (client) => {
      // Retire any outstanding challenges created by an older deployment. No
      // profile-email challenge is sufficient proof under the current schema.
      await client.query(
        `UPDATE attendee_identity_link_challenges SET consumed_at=NOW()
         WHERE attendee_id=$1 AND token_hash=$2 AND consumed_at IS NULL`,
        [attendeeId, tokenHash]
      );
      await recordClaimEvent(client, attendeeId, 'FAILED', null, 'NO_VERIFIABLE_CANDIDATE_SOURCE');
    });
    throw new AppError('El enlace es inválido, expiró o el perfil no puede vincularse automáticamente.', 400, 'INVALID_IDENTITY_LINK');
  } catch (error) { next(error); }
};

module.exports = { listOrganizations, listEvents, getEventDetail, listCards, requestIdentityLink, confirmIdentityLink };
