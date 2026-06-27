const express = require('express');
const router = express.Router();
const { validateRequest } = require('../middleware/validateRequest');
const { getPublicEventBySlug } = require('../controllers/publicController');
const {
  createRegistrationCheckout,
  mercadoPagoWebhook,
} = require('../controllers/mercadoPagoController');
const { getPublicEventValidation, createPublicRegistrationValidation } = require('../validation/requestSchemas');

const { uploadMiddleware } = require('../middleware/upload');
const { uploadPublicFile } = require('../controllers/publicController');
const { checkoutRateLimiter, uploadRateLimiter } = require('../middleware/rateLimiters');
const { cachePublicEvent } = require('../middleware/cache');


router.get('/events/:slug', cachePublicEvent, validateRequest(getPublicEventValidation), getPublicEventBySlug);
router.post(
  '/events/:slug/registrations',
  checkoutRateLimiter,
  validateRequest(createPublicRegistrationValidation),
  createRegistrationCheckout
);
router.post('/events/:slug/upload', uploadRateLimiter, uploadMiddleware.single('file'), uploadPublicFile);
router.post('/payments/mercadopago/webhook', mercadoPagoWebhook);

module.exports = router;
