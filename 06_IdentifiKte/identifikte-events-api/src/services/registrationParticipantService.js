const { AppError } = require('../middleware/errorHandler');
const { normalizeScannerCode, classifyScannerCode } = require('./scannerQrParser');
const { resolveActiveCredential } = require('./participantCredentialService');
const { createParticipantProfile } = require('./participantIdentityService');

// An email address is contact data, not proof of identity continuity.
const resolveRegistrationParticipant = async ({ client, organizationId, fullName, email, phone, participantCredential, participantProfileId, allowProfileSelection = false }) => {
  if (participantCredential && participantProfileId) throw new AppError('Elegí un participante o presentá su carnet.', 400, 'AMBIGUOUS_PARTICIPANT_SELECTION');
  if (participantCredential) {
    const parsed = classifyScannerCode(normalizeScannerCode(participantCredential));
    const credential = parsed.type === 'participant' && !parsed.malformed
      ? await resolveActiveCredential({ client, organizationId, token: parsed.token }) : null;
    if (!credential) throw new AppError('El carnet no está vigente o no pertenece a esta organización.', 400, 'INVALID_PARTICIPANT_CARD');
    return { id: credential.participant_profile_id };
  }
  if (participantProfileId) {
    if (!allowProfileSelection) throw new AppError('Selección de participante no autorizada.', 403, 'FORBIDDEN');
    const result = await client.query(
      `SELECT id FROM organization_participant_profiles WHERE id=$1 AND organization_id=$2 FOR KEY SHARE`,
      [participantProfileId, organizationId],
    );
    if (!result.rows[0]) throw new AppError('Participante no encontrado en esta organización.', 404, 'PARTICIPANT_PROFILE_NOT_FOUND');
    return result.rows[0];
  }
  return createParticipantProfile({ client, organizationId, fullName, email, phone });
};

module.exports = { resolveRegistrationParticipant };
