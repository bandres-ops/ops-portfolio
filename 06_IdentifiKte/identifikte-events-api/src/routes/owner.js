const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  getMetrics,
  getFinance,
  getSystemStatus,
  getActivity,
} = require('../controllers/ownerController');

// Solo los saas_owner pueden acceder a estas rutas
const onlySaasOwner = requireRole('saas_owner');

router.use(requireAuth);
router.use(onlySaasOwner);

router.get('/metrics', getMetrics);
router.get('/finance', getFinance);
router.get('/system-status', getSystemStatus);
router.get('/activity', getActivity);

module.exports = router;
