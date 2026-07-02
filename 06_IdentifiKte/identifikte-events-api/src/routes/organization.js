const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const { auditAction } = require('../middleware/audit');
const { getBranding, updateBranding } = require('../controllers/organizationController');

// All organization settings routes require admin or superadmin role
router.use(requireAuth);
router.use(requireRole('admin', 'superadmin'));

router.get('/branding', getBranding);
router.put('/branding', auditAction({ action: 'update_branding', entity: 'organization' }), updateBranding);

module.exports = router;
