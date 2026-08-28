const express = require('express');
const { listNotifications, markNotificationRead } = require('../controllers/notificationController');
const router = express.Router();
router.get('/', listNotifications);
router.patch('/:notificationId/read', markNotificationRead);
module.exports = router;
