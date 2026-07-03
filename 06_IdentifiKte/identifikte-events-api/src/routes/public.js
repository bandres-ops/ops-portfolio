const express = require('express');
const router = express.Router();
const { validateRequest } = require('../middleware/validateRequest');
const { getPublicEventBySlug } = require('../controllers/publicController');
const {
  createRegistrationCheckout,
  mercadoPagoWebhook,
} = require('../controllers/mercadoPagoController');
const { saasMercadoPagoWebhook } = require('../controllers/saasBillingController');
const { resolveTenant } = require('../controllers/publicTenantController');
const { getPublicEventValidation, createPublicRegistrationValidation } = require('../validation/requestSchemas');

const { uploadMiddleware, validateMagicBytes, uploadToCloud } = require('../middleware/upload');
const { uploadPublicFile } = require('../controllers/publicController');
const { checkEmailExists } = require('../controllers/publicAttendeeController');
const { checkoutRateLimiter, uploadRateLimiter, webhookRateLimiter } = require('../middleware/rateLimiters');
const { cachePublicEvent } = require('../middleware/cache');


router.get('/tenant/resolve', resolveTenant);
router.get('/attendees/check-email', checkEmailExists);
router.get('/events/:slug', cachePublicEvent, validateRequest(getPublicEventValidation), getPublicEventBySlug);
router.post(
  '/events/:slug/registrations',
  checkoutRateLimiter,
  validateRequest(createPublicRegistrationValidation),
  createRegistrationCheckout
);
router.post('/events/:slug/upload', uploadRateLimiter, uploadMiddleware.single('file'), validateMagicBytes, uploadToCloud, uploadPublicFile);
router.post('/payments/mercadopago/webhook', webhookRateLimiter, mercadoPagoWebhook);
router.post('/saas/mercadopago/webhook', webhookRateLimiter, saasMercadoPagoWebhook);

module.exports = router;
