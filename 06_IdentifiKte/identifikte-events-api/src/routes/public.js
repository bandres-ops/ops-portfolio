const express = require('express');
const router = express.Router();
const { validateRequest } = require('../middleware/validateRequest');
const { getPublicEventBySlug, listDiscoverableEvents, authorizePublicUpload, ensurePublicUploadEventOpen, uploadPublicFile, getRegistrationStatus } = require('../controllers/publicController');
const {
  createRegistrationCheckout,
  mercadoPagoWebhook,
} = require('../controllers/mercadoPagoController');
const { saasMercadoPagoWebhook } = require('../controllers/saasBillingController');
const { resolveTenant } = require('../controllers/publicTenantController');
const { getPublicEventValidation, createPublicRegistrationValidation } = require('../validation/requestSchemas');
const { previewTransfer, acceptTransfer } = require('../controllers/ticketTransferController');
const publicEventPageController = require('../controllers/publicEventPageController');
const { createMarketingDemoRequest, marketingDemoRequestValidation } = require('../controllers/marketingDemoController');

const { uploadMiddleware, validateMagicBytes, uploadToCloud } = require('../middleware/upload');
const { checkEmailExists } = require('../controllers/publicAttendeeController');
const { checkoutRateLimiter, uploadRateLimiter, webhookRateLimiter, checkEmailRateLimiter, couponValidationRateLimiter, publicEventCatalogRateLimiter, marketingDemoRateLimiter, marketingDemoEmailRateLimiter } = require('../middleware/rateLimiters');
const { PAYMENTS_ENABLED } = require('../config/env');
const paymentsUnavailable = (req, res, next) => PAYMENTS_ENABLED
  ? next()
  : res.status(503).json({ success: false, error: { code: 'PAYMENTS_UNAVAILABLE', message: 'Los pagos no están disponibles en este momento.' } });


router.get('/tenant/resolve', resolveTenant);
router.post('/marketing/demo-requests', marketingDemoRateLimiter, marketingDemoEmailRateLimiter, validateRequest(marketingDemoRequestValidation), createMarketingDemoRequest);
router.get('/attendees/check-email', checkEmailRateLimiter, checkEmailExists);
router.get('/events', publicEventCatalogRateLimiter, listDiscoverableEvents);
router.get('/events/:slug', validateRequest(getPublicEventValidation), getPublicEventBySlug);
router.get('/event-pages/:slug', publicEventPageController.getPublicPage);
router.get('/registrations/:id/status', getRegistrationStatus);
router.post(
  '/events/:slug/registrations',
  checkoutRateLimiter,
  validateRequest(createPublicRegistrationValidation),
  createRegistrationCheckout
);
router.post('/events/:slug/upload', uploadRateLimiter, authorizePublicUpload, uploadMiddleware.single('file'), validateMagicBytes, ensurePublicUploadEventOpen, uploadToCloud, uploadPublicFile);
router.post('/payments/mercadopago/webhook', webhookRateLimiter, paymentsUnavailable, mercadoPagoWebhook);
router.post('/saas/mercadopago/webhook', webhookRateLimiter, paymentsUnavailable, saasMercadoPagoWebhook);

const { validateCouponPublic } = require('../controllers/couponController');

// Ticket transfers (public — no auth required so recipient can accept without account)
router.post('/transfers/preview', previewTransfer);
router.post('/transfers/accept', acceptTransfer);

// Public coupon validation
router.post('/events/:slug/validate-coupon', couponValidationRateLimiter, validateCouponPublic);

module.exports = router;
