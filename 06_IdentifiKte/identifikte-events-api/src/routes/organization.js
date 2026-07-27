const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const apicache = require('apicache');
const { auditAction } = require('../middleware/audit');
const { getBranding, updateBranding } = require('../controllers/organizationController');
const { getOrganizationDashboard, getOrganizationLogs, exportData } = require('../controllers/metricsController');
const cache = apicache.middleware;
const { getSettings, updateSettings, verifyDomain, getLogs } = require('../controllers/organizationEmailController');

// All organization settings routes require admin or superadmin role
router.use(requireAuth);
const { tenantMiddleware } = require('../middleware/tenantContext');
router.use(tenantMiddleware);
router.use(requireRole('admin', 'superadmin', 'owner', 'saas_owner'));

const { uploadMiddleware, validateMagicBytes, uploadToCloud } = require('../middleware/upload');

router.get('/branding', getBranding);
router.put('/branding', auditAction({ action: 'update_branding', entity: 'organization' }), updateBranding);

router.post('/branding/upload-logo', uploadMiddleware.single('file'), validateMagicBytes, uploadToCloud, async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const logoUrl = req.file.publicUrl; // Set by uploadToCloud
    const db = require('../config/database');
    const orgRes = await db.query('SELECT branding FROM organizations WHERE id = $1', [organizationId]);
    const branding = orgRes.rows[0]?.branding || {};
    branding.logo_url = logoUrl;
    
    await db.query(
      'UPDATE organizations SET branding = $1, updated_at = NOW() WHERE id = $2',
      [branding, organizationId]
    );
    res.json({ success: true, data: { logo_url: logoUrl } });
  } catch (err) {
    next(err);
  }
});

router.get('/email/settings', getSettings);
router.put('/email/settings', auditAction({ action: 'update_email_settings', entity: 'organization' }), updateSettings);
router.post('/email/verify-domain', verifyDomain);
router.get('/email/logs', getLogs);

// Metrics Dashboard & Export
router.get('/metrics/dashboard', cache('15 minutes'), getOrganizationDashboard);
router.get('/metrics/logs', cache('1 minutes'), getOrganizationLogs);
router.get('/metrics/export', exportData);

const oauthController = require('../controllers/oauthController');
router.get('/billing/mercadopago/auth-url', oauthController.getMpAuthUrl);
router.post('/billing/mercadopago/callback', oauthController.mpCallback);
router.delete('/billing/mercadopago/disconnect', oauthController.disconnectMp);
router.get('/billing/mercadopago/status', oauthController.getMpStatus);

module.exports = router;
