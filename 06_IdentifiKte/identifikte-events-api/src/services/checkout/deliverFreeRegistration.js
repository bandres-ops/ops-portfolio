const { ensureRegistrationQrCode } = require('../registrationQrCode');
const { ensureGuestAccount } = require('../registrationCore');
const { createPersistedMagicLink } = require('../magicLinkService');
const { queueRegistrationQrEmail } = require('../registrationEmail');
const { deletePersistedMagicLink } = require('../magicLinkService');
const deliverFreeRegistration = async ({
  postCheckoutClient,
  paidRegistration,
  qrResult,
  registration,
  event,
  correlationId,
}) => {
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
  return { qrResult };
};
module.exports = { deliverFreeRegistration };
