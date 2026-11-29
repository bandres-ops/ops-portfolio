const { saasWebhook } = require('./saasWebhookController');

// Preserve the legacy URL and successful text response while sharing signature,
// transaction, payment validation and idempotency with the canonical endpoint.
const saasMercadoPagoWebhook = (req, res, next) => saasWebhook(req, {
  status(code) { res.status(code); return this; },
  json(body) { return body.success ? res.send('OK') : res.json(body); },
}, next);

module.exports = { saasMercadoPagoWebhook };
