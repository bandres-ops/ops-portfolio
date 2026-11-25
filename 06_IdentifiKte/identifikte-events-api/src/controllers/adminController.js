const {
  createManualRegistrationController,
} = require('./admin/registrations/createManualRegistrationController.js');
const { rejectRegistration } = require('./admin/registrations/rejectRegistration.js');
const { updateRegistrationEmail } = require('./admin/registrations/updateRegistrationEmail.js');
const { getRegistrations } = require('./admin/registrations/getRegistrations.js');
const { getRegistrationDetail } = require('./admin/registrations/getRegistrationDetail.js');
const { markPaid } = require('./admin/registrations/markPaid.js');
const { resendRegistrationQr } = require('./admin/registrations/resendRegistrationQr.js');
const { scanRegistration } = require('./admin/scanner/scanRegistration.js');
const { getOfflineScannerCache } = require('./admin/scanner/getOfflineScannerCache.js');
const { cancelRegistration } = require('./admin/registrations/cancelRegistration.js');
const { refundRegistration } = require('./admin/registrations/refundRegistration.js');
const { deleteRegistration } = require('./admin/registrations/deleteRegistration.js');
const { getEventStats } = require('./admin/analytics/getEventStats.js');
const { getAdvancedEventAnalytics } = require('./admin/analytics/getAdvancedEventAnalytics.js');
const { getEventCheckpoints } = require('./admin/settings/getEventCheckpoints.js');
const { updateEventCheckpoints } = require('./admin/settings/updateEventCheckpoints.js');
const { getEventSettings } = require('./admin/settings/getEventSettings.js');
const { updateEventSettings } = require('./admin/settings/updateEventSettings.js');
const { uploadEventLogo } = require('./admin/settings/uploadEventLogo.js');
const { auditMedicalReveal } = require('./admin/scanner/auditMedicalReveal.js');
const { getEventAuditLogs } = require('./admin/audit/getEventAuditLogs.js');
const { getRegistrationHistory } = require('./admin/audit/getRegistrationHistory.js');
const { getRegistrationTransfersHistory } = require('./admin/audit/getRegistrationTransfersHistory.js');
const {
  REGISTRATION_HISTORY_ACTION_LABELS,
} = require('../services/controllerSupport/admin/REGISTRATION_HISTORY_ACTION_LABELS.js');
const {
  toRegistrationHistoryEvent,
} = require('../services/controllerSupport/admin/toRegistrationHistoryEvent.js');
module.exports = {
  createManualRegistrationController,
  rejectRegistration,
  updateRegistrationEmail,
  getRegistrations,
  getRegistrationDetail,
  markPaid,
  resendRegistrationQr,
  scanRegistration,
  getOfflineScannerCache,
  cancelRegistration,
  refundRegistration,
  deleteRegistration,
  getEventStats,
  getAdvancedEventAnalytics,
  getEventCheckpoints,
  updateEventCheckpoints,
  getEventSettings,
  updateEventSettings,
  uploadEventLogo,
  auditMedicalReveal,
  getEventAuditLogs,
  getRegistrationHistory,
  getRegistrationTransfersHistory,
  REGISTRATION_HISTORY_ACTION_LABELS,
  toRegistrationHistoryEvent,
};
