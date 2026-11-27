const { assertCheckoutTicketCapacity } = require('./assertCheckoutTicketCapacity');
const { AppError } = require('../../middleware/errorHandler');
const lockCheckoutRegistration = async ({
  client,
  event,
  coreValues,
  selectedTicket,
  occupiedSpots,
  capacity,
}) => {
  await client.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [
    `${event.id}:${coreValues.email.toLowerCase()}`,
  ]);
  const existingResult = await client.query(
    `SELECT id, payment_status, ticket_type, additional_data, updated_at, participant_profile_id FROM registrations WHERE event_id = $1 AND email = $2`,
    [event.id, coreValues.email.toLowerCase()]
  );
  const existing = existingResult.rows[0];

  if (existing && existing.payment_status === 'paid') {
    throw new AppError('Ya tienes una inscripción pagada para este evento.', 409, 'ALREADY_PAID');
  }

  // Pessimistic Cart Lock (15 minutes)
  const lockWindowMinutes = 15;
  if (existing && existing.payment_status === 'pending') {
    const minutesSinceLastUpdate = (new Date() - new Date(existing.updated_at)) / 1000 / 60;
    if (minutesSinceLastUpdate < lockWindowMinutes) {
      const remainingMinutes = Math.ceil(lockWindowMinutes - minutesSinceLastUpdate);
      throw new AppError(
        `Tienes un proceso de pago en curso para un ticket tipo "${existing.ticket_type}". Por favor complétalo o espera ${remainingMinutes} minutos para iniciar uno nuevo.`,
        409,
        'ACTIVE_CHECKOUT_SESSION'
      );
    }
  }

  await assertCheckoutTicketCapacity({ selectedTicket, client, event, existing });

  let adjustedOccupiedSpots = occupiedSpots;
  if (existing && existing.payment_status === 'pending') {
    adjustedOccupiedSpots -= 1;
  }

  if (capacity > 0 && adjustedOccupiedSpots >= capacity) {
    throw new AppError('No hay cupos disponibles', 409, 'SOLD_OUT');
  }
  return { existing };
};
module.exports = { lockCheckoutRegistration };
