const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const {
  normalizeRegistrationFormSchema,
  validateRegistrationSubmission,
} = require('../services/registrationFormSchema');

const mapPublicEvent = (event) => {
  const capacity = Number(event.capacity || 0);
  const occupiedSpots = Number(event.occupied_spots || 0);

  return {
    id: event.id,
    name: event.name,
    slug: event.slug,
    description: event.description,
    startDate: event.start_date,
    endDate: event.end_date,
    location: event.location,
    settings: event.settings,
    registrationFormSchema: normalizeRegistrationFormSchema(event.registration_form_schema),
    status: event.status,
    capacity,
    price: Number(event.price || 0),
    occupiedSpots,
    availableSpots: Math.max(capacity - occupiedSpots, 0),
  };
};

const loadPublicEventBySlug = async (slug, { includeFinished = true } = {}) => {
  const statuses = includeFinished ? ['active', 'finished'] : ['active'];
  const statusPlaceholders = statuses.map((_, index) => `$${index + 2}`).join(', ');

  const result = await db.query(
    `
      SELECT
        e.id,
        e.name,
        e.slug,
        e.description,
        e.start_date,
        e.end_date,
        e.location,
        e.settings,
        e.registration_form_schema,
        e.status,
        COALESCE(NULLIF(e.settings->>'capacity', '')::int, 0) AS capacity,
        COALESCE(NULLIF(e.settings->>'price', '')::numeric, 0) AS price,
        COUNT(r.id) FILTER (WHERE r.payment_status <> 'refunded') AS occupied_spots
      FROM events e
      LEFT JOIN registrations r ON r.event_id = e.id
      WHERE e.slug = $1
        AND e.status IN (${statusPlaceholders})
      GROUP BY e.id
      LIMIT 1
    `,
    [slug, ...statuses]
  );

  if (result.rows.length === 0) {
    throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
  }

  return mapPublicEvent(result.rows[0]);
};

const getPublicEventBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;

    res.json({
      success: true,
      data: {
        event: await loadPublicEventBySlug(slug, { includeFinished: true }),
      },
    });
  } catch (err) {
    next(err);
  }
};

const createPublicRegistration = async (req, res, next) => {
  try {
    const { slug } = req.params;

    const event = await loadPublicEventBySlug(slug, { includeFinished: false });
    if (event.availableSpots <= 0) {
      throw new AppError('No hay cupos disponibles', 409, 'SOLD_OUT');
    }

    const { coreValues, additionalData } = validateRegistrationSubmission(
      event.registrationFormSchema,
      req.body
    );

    const result = await db.query(
      `
        INSERT INTO registrations (
          event_id,
          full_name,
          email,
          phone,
          ticket_type,
          additional_data,
          payment_status
        )
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'pending')
        RETURNING *
      `,
      [
        event.id,
        coreValues.full_name,
        coreValues.email.toLowerCase(),
        coreValues.phone,
        coreValues.ticket_type,
        JSON.stringify(additionalData),
      ]
    );

    const registration = result.rows[0];

    res.status(201).json({
      success: true,
      data: {
        registration: {
          id: registration.id,
          eventId: registration.event_id,
          full_name: registration.full_name,
          email: registration.email,
          phone: registration.phone,
          ticket_type: registration.ticket_type,
          additional_data: registration.additional_data,
          payment_status: registration.payment_status,
          created_at: registration.created_at,
        },
      },
    });
  } catch (err) {
    if (err?.code === '23505') {
      return next(new AppError('Ya existe una inscripción con ese email para este evento', 409, 'REGISTRATION_DUPLICATE'));
    }

    next(err);
  }
};

module.exports = { getPublicEventBySlug, createPublicRegistration };
