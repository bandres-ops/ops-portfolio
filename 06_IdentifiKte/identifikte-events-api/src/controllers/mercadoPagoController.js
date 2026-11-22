const resolveWebhookEventType = (req) =>
  String(
    req.body?.type || req.body?.action || req.body?.data?.type || req.query?.topic || 'payment'
  ).toLowerCase();
const mercadoPagoService = require('../services/mercadoPagoService');
const {
  createRegistrationCheckout: executeCheckout,
} = require('../services/checkout/createRegistrationCheckout');
const { processMercadoPagoWebhook } = require('../services/payments/processMercadoPagoWebhook');

const resolveWebhookPaymentId = (req) =>
  req.body?.data?.id ||
  req.body?.id ||
  req.query?.['data.id'] ||
  req.query?.id ||
  req.query?.payment_id ||
  null;

const createRegistrationCheckout = async (req, res, next) => {
  try {
    const result = await executeCheckout({
      slug: req.params.slug,
      submission: req.body,
      correlationId: req.correlationId,
    });
    const { registration, checkout, buyerTotal, qrResult } = result;
    if (result.kind === 'manual') {
      const publicRegistration = Object.fromEntries(
        Object.entries(registration).filter(([key]) => key !== 'participant_profile_id')
      );
      return res.json({
        success: true,
        data: {
          checkout_url: null,
          registration: publicRegistration,
          payment_status: 'pending',
          qr_code: null,
        },
      });
    }
    return res.status(201).json({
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
  } catch (error) {
    return next(error);
  }
};

const mercadoPagoWebhook = async (req, res, next) => {
  try {
    mercadoPagoService.verifyWebhookSignature(req);
  } catch (err) {
    return res.status(err.statusCode || 403).json({ success: false, error: err.message, code: err.code });
  }
  try {
    const result = await processMercadoPagoWebhook({
      resourceId: resolveWebhookPaymentId(req),
      eventType: resolveWebhookEventType(req),
      notificationId: req.body?.id || req.body?.data?.id,
      sellerUserId: req.body?.user_id,
      requestId: req.headers['x-request-id'],
      body: req.body,
      correlationId: req.correlationId,
    });
    if (result.kind === 'ignored')
      return res.status(200).json({ success: true, ignored: true, reason: result.reason });
    if (result.kind === 'seller_unresolved')
      return res.status(503).json({ success: false, error: result.message, code: result.code });
    if (result.kind === 'dispute')
      return res.status(200).json({ success: true, dispute: true, caseId: result.caseId });
    if (result.kind === 'wallet') return res.status(200).json({ success: true });
    const { registrationId, paymentId, paymentStatus, amount } = result;
    return res
      .status(200)
      .json({ success: true, data: { registrationId, paymentId, paymentStatus, amount } });
  } catch (err) {
    if (err?.message && err.message.includes('SOLD_OUT_TRIGGER'))
      return res
        .status(409)
        .json({ success: false, error: 'No hay cupos disponibles. El evento está lleno.', code: 'SOLD_OUT' });
    return next(err);
  }
};
module.exports = { createRegistrationCheckout, mercadoPagoWebhook };
