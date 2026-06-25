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

router.get('/events/:slug', validateRequest(getPublicEventValidation), getPublicEventBySlug);
router.post(
  '/events/:slug/registrations',
  validateRequest(createPublicRegistrationValidation),
  createRegistrationCheckout
);
router.post('/events/:slug/upload', uploadMiddleware.single('file'), uploadPublicFile);
router.post('/payments/mercadopago/webhook', mercadoPagoWebhook);

module.exports = router;
