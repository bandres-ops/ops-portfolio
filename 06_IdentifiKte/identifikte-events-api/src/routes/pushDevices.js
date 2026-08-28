const express = require('express');
const { registerDevice, revokeDevice } = require('../controllers/pushDeviceController');
const router = express.Router();
router.post('/', registerDevice);
router.post('/revoke', revokeDevice);
module.exports = router;

