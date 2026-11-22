const { ensureRegistrationQrCode } = require('../registrationQrCode');
const { ensureGuestAccount } = require('../registrationCore');
const { createPersistedMagicLink } = require('../magicLinkService');
const { queueRegistrationQrEmail } = require('../registrationEmail');
const { buildEventFromRegistrationRow } = require('./webhookEventData');
const { deletePersistedMagicLink } = require('../magicLinkService');
const queuePaidRegistrationAccess = async ({
  client,
  updatedRegistrationResult,
  registration,
  currentStatus,
  correlationId,
}) => {
  const qrResult = await ensureRegistrationQrCode(client, updatedRegistrationResult.rows[0]);
  const emailRegistration = {
    ...registration,
    ...updatedRegistrationResult.rows[0],
    qr_code: qrResult.qrCode,
    qr_image_url: qrResult.qrImageUrl,
  };
  if (currentStatus !== 'paid' || !registration.qr_code) {
    const attendee = await ensureGuestAccount(client, emailRegistration.email, emailRegistration.full_name);
    const { token: magicToken, tokenHash } = await createPersistedMagicLink({
      client,
      attendeeId: attendee.id,
    });

    const emailJob = await queueRegistrationQrEmail(
      {
        registration: emailRegistration,
        event: buildEventFromRegistrationRow(registration),
        qrKey: qrResult.qrKey,
        magicToken,
      },
      { client, correlationId: correlationId }
    );
    if (!emailJob) await deletePersistedMagicLink({ client, tokenHash });
  }
};
module.exports = { queuePaidRegistrationAccess };
