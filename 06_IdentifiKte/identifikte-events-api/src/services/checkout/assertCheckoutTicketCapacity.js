const { AppError } = require('../../middleware/errorHandler');
const assertCheckoutTicketCapacity = async ({ selectedTicket, client, event, existing }) => {
  if (selectedTicket) {
    const ticketSold = await client.query(
      `SELECT COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' = $2 OR (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' IS NULL AND ticket_type = $3)) AND payment_status IN ('paid', 'pending') AND deleted_at IS NULL`,
      [event.id, selectedTicket.id, selectedTicket.name]
    );
    const existingTicketId = existing?.additional_data?.ticket_pricing_snapshot?.ticket_type_id;
    const ownPending =
      existing?.payment_status === 'pending' &&
      (existingTicketId
        ? existingTicketId === selectedTicket.id
        : existing.ticket_type === selectedTicket.name)
        ? 1
        : 0;
    if (Number(ticketSold.rows[0]?.count || 0) - ownPending >= Number(selectedTicket.quantity)) {
      throw new AppError(
        'Este tipo de entrada ya no tiene lugares disponibles.',
        409,
        'TICKET_TYPE_SOLD_OUT'
      );
    }
  }
  return {};
};
module.exports = { assertCheckoutTicketCapacity };
