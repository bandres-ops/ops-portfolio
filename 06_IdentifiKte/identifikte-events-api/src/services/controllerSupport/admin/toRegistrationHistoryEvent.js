const { REGISTRATION_HISTORY_ACTION_LABELS } = require('./REGISTRATION_HISTORY_ACTION_LABELS.js');
const toRegistrationHistoryEvent = (row) => {
  const reason =
    row.action === 'reject_registration' ? row.details?.reason || row.registration_notes || null : null;
  return {
    id: row.id,
    type: row.action,
    label: REGISTRATION_HISTORY_ACTION_LABELS[row.action],
    timestamp: row.timestamp,
    actor: row.actor || null,
    details: reason ? { reason } : undefined,
  };
};
module.exports = { toRegistrationHistoryEvent };
