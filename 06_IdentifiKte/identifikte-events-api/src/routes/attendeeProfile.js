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
const { validateRequest } = require('../middleware/validateRequest');
const { 
  attendeeUpdateProfileValidation, 
  attendeeUpdatePasswordValidation, 
  attendeeUpdatePreferencesValidation 
} = require('../validation/requestSchemas');

const router = express.Router();

const { attendeePublicMiddleware } = require('../middleware/tenantContext');

router.use(requireAttendeeAuth);
router.use(attendeePublicMiddleware);


router.get('/me', getProfile);
router.put('/me', validateRequest(attendeeUpdateProfileValidation), updateProfile);
router.put('/password', validateRequest(attendeeUpdatePasswordValidation), updatePassword);
router.put('/preferences', validateRequest(attendeeUpdatePreferencesValidation), updatePreferences);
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
