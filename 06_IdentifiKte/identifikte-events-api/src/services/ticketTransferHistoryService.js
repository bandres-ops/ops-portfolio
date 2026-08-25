const db = require('../config/database');

const TRANSFER_STATUS_LABELS = Object.freeze({
  pending: 'Transferencia pendiente',
  accepted: 'Entrada transferida',
  cancelled: 'Transferencia cancelada',
  expired: 'Transferencia expirada',
});

const maskEmail = (email) => {
  const [localPart, domain] = String(email || '').split('@');
  if (!localPart || !domain) return null;
  if (localPart.length <= 1) return `*@${domain}`;
  return `${localPart[0]}${'*'.repeat(Math.min(localPart.length - 1, 8))}@${domain}`;
};

const toTransferDto = (row) => ({
  id: row.id,
  registration_id: row.ticket_id,
  event_id: row.event_id,
  status: row.status,
  label: TRANSFER_STATUS_LABELS[row.status] || 'Transferencia',
  from: { email: maskEmail(row.from_email) },
  to: { email: maskEmail(row.to_email) },
  created_at: row.created_at,
  completed_at: row.accepted_at || null,
});

const getRegistrationTransfers = async ({ eventId, registrationId, client = db }) => {
  const result = await client.query(
    `SELECT t.id, t.ticket_id, t.from_email, t.to_email, t.status,
            t.created_at, t.accepted_at, r.event_id
     FROM ticket_transfers t
     INNER JOIN registrations_base r ON r.id = t.ticket_id
     INNER JOIN events e ON e.id = r.event_id
     WHERE t.ticket_id = $1
       AND r.event_id = $2
       AND e.id = $2
     ORDER BY t.created_at ASC, t.id ASC`,
    [registrationId, eventId]
  );
  return result.rows.map(toTransferDto);
};

module.exports = {
  TRANSFER_STATUS_LABELS,
  getRegistrationTransfers,
  toTransferDto,
};
