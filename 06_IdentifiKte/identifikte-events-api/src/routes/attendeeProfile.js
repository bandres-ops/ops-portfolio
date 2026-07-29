const express = require('express');
const {
  getProfile,
  updateProfile,
  updatePassword,
  updatePreferences,
  getHistory,
  deleteAccount,
  exportData
} = require('../controllers/attendeeProfileController');
const {
  getWalletBalance,
  getWalletTransactions,
  topupWallet
} = require('../controllers/cashlessController');
const { initiateTransfer, cancelTransfer } = require('../controllers/ticketTransferController');
const { requireAttendeeAuth } = require('../middleware/authAttendee');

const router = express.Router();

router.use(requireAttendeeAuth);

router.get('/me', getProfile);
router.put('/me', updateProfile);
router.put('/password', updatePassword);
router.put('/preferences', updatePreferences);
router.get('/history', getHistory);
router.get('/export', exportData);
router.delete('/account', deleteAccount);

// Ticket transfers (authenticated)
router.post('/wallet/transfer/initiate', initiateTransfer);
router.delete('/wallet/transfer/cancel', cancelTransfer);

// Cashless Wallets
router.get('/wallet/cashless/:eventId/balance', getWalletBalance);
router.get('/wallet/cashless/:eventId/transactions', getWalletTransactions);
router.post('/wallet/cashless/:eventId/topup', topupWallet);

module.exports = router;
