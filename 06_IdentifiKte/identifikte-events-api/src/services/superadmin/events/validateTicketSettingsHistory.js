const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const validateTicketSettingsHistory = async ({ settings, existingEvent }) => {
  const submittedIds = new Set(settings.ticket_types.map((ticket) => ticket.id));
  const historicalTypes = (existingEvent.settings?.ticket_types || []).filter(
    (ticket) => !submittedIds.has(ticket.id)
  );
  for (const ticket of historicalTypes) {
    const sold = await db.query(
      `SELECT COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' = $2 OR (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' IS NULL AND ticket_type = $3)) AND deleted_at IS NULL`,
      [existingEvent.id, ticket.id, ticket.name]
    );
    if (Number(sold.rows[0]?.count || 0) > 0) {
      throw new AppError(
        `La entrada "${ticket.name}" tiene inscripciones asociadas. Desactivala para conservar su historial.`,
        409,
        'TICKET_TYPE_HAS_HISTORY'
      );
    }
  }
  const configuredTicketQuantity = settings.ticket_types.reduce((sum, ticket) => sum + ticket.quantity, 0);
  if (configuredTicketQuantity > Number(settings.capacity || 0)) {
    throw new AppError(
      'La suma de cupos por entrada supera la capacidad total del evento',
      400,
      'VALIDATION_ERROR'
    );
  }
  for (const ticket of settings.ticket_types) {
    const sold = await db.query(
      `SELECT COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' = $2 OR (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' IS NULL AND ticket_type = $3)) AND deleted_at IS NULL`,
      [existingEvent.id, ticket.id, ticket.name]
    );
    if (ticket.quantity < Number(sold.rows[0]?.count || 0)) {
      throw new AppError(
        `El cupo de "${ticket.name}" no puede ser menor que sus inscripciones existentes.`,
        409,
        'TICKET_CAPACITY_BELOW_SOLD'
      );
    }
  }
};
module.exports = { validateTicketSettingsHistory };
