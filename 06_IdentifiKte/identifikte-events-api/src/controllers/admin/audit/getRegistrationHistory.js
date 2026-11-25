const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const {
  REGISTRATION_HISTORY_ACTION_LABELS,
} = require('../../../services/controllerSupport/admin/REGISTRATION_HISTORY_ACTION_LABELS.js');
const { getRegistrationTransfers } = require('../../../services/ticketTransferHistoryService');
const {
  toRegistrationHistoryEvent,
} = require('../../../services/controllerSupport/admin/toRegistrationHistoryEvent.js');
const getRegistrationHistory = async (req, res, next) => {
  try {
    const { eventId, regId } = req.params;
    const registration = await db.query(
      `SELECT id, payment_status, notes, updated_at
       FROM registrations
       WHERE id = $1 AND event_id = $2
       LIMIT 1`,
      [regId, eventId]
    );

    if (registration.rows.length === 0) {
      throw new AppError('InscripciÃ³n no encontrada', 404, 'NOT_FOUND');
    }

    const allowedActions = Object.keys(REGISTRATION_HISTORY_ACTION_LABELS);
    const [auditOutcome, transferOutcome] = await Promise.allSettled([
      db.query(
        `SELECT a.id, a.action, a.timestamp, a.details, r.notes AS registration_notes, u.full_name AS actor
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN registrations r ON r.id = a.entity_id AND r.event_id = a.event_id
       WHERE a.event_id = $1
         AND a.entity = 'registration'
         AND a.entity_id = $2
         AND a.action = ANY($3::text[])
       ORDER BY a.timestamp ASC`,
        [eventId, regId, allowedActions]
      ),
      getRegistrationTransfers({ eventId, registrationId: regId }),
    ]);

    const auditEvents =
      auditOutcome.status === 'fulfilled' ? auditOutcome.value.rows.map(toRegistrationHistoryEvent) : [];
    const currentRegistration = registration.rows[0];
    const savedRejectionReason =
      typeof currentRegistration.notes === 'string' ? currentRegistration.notes.trim() : '';
    // Rejections made before audit tracking was made synchronous still need a
    // clear, useful record in the registration timeline. Limit this fallback
    // to records with an explicit rejection reason so provider payment errors
    // are never presented as an administrative rejection.
    const rejectionFallback =
      currentRegistration.payment_status === 'failed' &&
      savedRejectionReason &&
      !auditEvents.some((event) => event.type === 'reject_registration')
        ? [
            {
              id: `rejection-${currentRegistration.id}`,
              type: 'reject_registration',
              label: REGISTRATION_HISTORY_ACTION_LABELS.reject_registration,
              timestamp: currentRegistration.updated_at,
              details: { reason: savedRejectionReason },
            },
          ]
        : [];
    const transferHistory = transferOutcome.status === 'fulfilled' ? transferOutcome.value : [];
    const transferEvents = transferHistory.map((transfer) => ({
      id: `transfer-${transfer.id}`,
      type: `ticket_transfer_${transfer.status}`,
      label: transfer.label,
      timestamp: transfer.completed_at || transfer.created_at,
      details: {
        from: transfer.from.email,
        to: transfer.to.email,
        status: transfer.status,
      },
    }));

    res.json({
      success: true,
      data: [...auditEvents, ...rejectionFallback, ...transferEvents].sort(
        (left, right) => new Date(left.timestamp) - new Date(right.timestamp)
      ),
      warnings: [
        ...(auditOutcome.status === 'rejected' ? ['AUDIT_HISTORY_UNAVAILABLE'] : []),
        ...(transferOutcome.status === 'rejected' ? ['TRANSFER_HISTORY_UNAVAILABLE'] : []),
      ],
    });
  } catch (error) {
    next(error);
  }
};
module.exports = { getRegistrationHistory };
