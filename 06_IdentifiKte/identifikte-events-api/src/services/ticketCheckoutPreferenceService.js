const crypto = require('node:crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const requestHash = ({ registration, event, amount, currencyId, marketplaceFeeAmount }) => crypto
  .createHash('sha256')
  .update(JSON.stringify({ registrationId: registration.id, organizationId: registration.organization_id, eventId: event.id,
    amount: Number(amount), currencyId: String(currencyId || 'ARS').toUpperCase(), marketplaceFeeAmount: Number(marketplaceFeeAmount || 0) }))
  .digest('hex');

const createOrRecoverPreference = async ({ organizationId, event, registration, amount, currencyId, marketplaceFeeAmount, createPreference }) => {
  const hash = requestHash({ registration, event, amount, currencyId, marketplaceFeeAmount });
  const attempt = await db.withTenantTransaction(organizationId, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`checkout-preference:${registration.id}`]);
    const current = await client.query('SELECT * FROM ticket_checkout_preference_attempts WHERE registration_id = $1 FOR UPDATE', [registration.id]);
    const row = current.rows[0];
    if (row && row.request_hash !== hash) throw new AppError('La inscripción ya tiene un intento de pago con otros datos. Requiere revisión.', 409, 'CHECKOUT_PREFERENCE_REQUEST_MISMATCH');
    if (row?.status === 'created' && row.provider_preference_id && row.checkout_url) return { cached: row };
    if (row?.status === 'unknown' || (row?.status === 'creating' && row.lease_until && new Date(row.lease_until) > new Date())) {
      throw new AppError('El intento anterior todavía puede haberse creado en Mercado Pago. No generamos otro automáticamente para evitar preferencias duplicadas.', 409, 'CHECKOUT_PREFERENCE_REVIEW_REQUIRED');
    }
    if (row?.status === 'creating') {
      await client.query("UPDATE ticket_checkout_preference_attempts SET status = 'unknown', lease_until = NULL, last_error_code = 'STALE_CREATION_RESULT_UNKNOWN', updated_at = NOW() WHERE id = $1", [row.id]);
      return { reviewRequired: true };
    }
    if (row) {
      await client.query("UPDATE ticket_checkout_preference_attempts SET status = 'creating', attempt_count = attempt_count + 1, lease_until = NOW() + INTERVAL '2 minutes', last_error_code = NULL, updated_at = NOW() WHERE id = $1", [row.id]);
      return { id: row.id };
    }
    const inserted = await client.query(
      `INSERT INTO ticket_checkout_preference_attempts (organization_id,event_id,registration_id,request_hash,status,lease_until)
       VALUES ($1,$2,$3,$4,'creating',NOW() + INTERVAL '2 minutes') RETURNING id`,
      [organizationId, event.id, registration.id, hash]
    );
    return { id: inserted.rows[0].id };
  });
  if (attempt.reviewRequired) {
    throw new AppError('No pudimos confirmar el resultado del intento anterior. Requiere revisión antes de reintentar.', 409, 'CHECKOUT_PREFERENCE_REVIEW_REQUIRED');
  }
  if (attempt.cached) return { preferenceId: attempt.cached.provider_preference_id, checkoutUrl: attempt.cached.checkout_url, sandboxCheckoutUrl: attempt.cached.sandbox_checkout_url, recovered: true };

  let preference;
  try {
    preference = await createPreference();
    if (!preference?.preferenceId || !preference?.checkoutUrl) throw Object.assign(new Error('Preference response incomplete'), { code: 'MP_PREFERENCE_RESPONSE_INCOMPLETE' });
  } catch (error) {
    // A provider 4xx response is a definitive rejection. Network errors, 5xx,
    // timeouts, and incomplete responses are ambiguous; never retry blindly.
    const definiteRejection = error?.statusCode >= 400 && error.statusCode < 500;
    await db.withTenantTransaction(organizationId, (client) => client.query(
      `UPDATE ticket_checkout_preference_attempts SET status = $1, lease_until = NULL, last_error_code = $2, updated_at = NOW() WHERE id = $3`,
      [definiteRejection ? 'failed' : 'unknown', String(error?.code || 'MP_PREFERENCE_RESULT_UNKNOWN').slice(0, 80), attempt.id]
    ));
    throw error;
  }

  await db.withTenantTransaction(organizationId, async (client) => {
    await client.query(
      `UPDATE ticket_checkout_preference_attempts
          SET status = 'created', lease_until = NULL, provider_preference_id = $1, checkout_url = $2,
              sandbox_checkout_url = $3, last_error_code = NULL, updated_at = NOW()
        WHERE id = $4 AND registration_id = $5 AND organization_id = $6`,
      [preference.preferenceId, preference.checkoutUrl, preference.sandboxCheckoutUrl || null, attempt.id, registration.id, organizationId]
    );
    await client.query(
      `UPDATE registrations_base SET provider_preference_id = $1, updated_at = NOW()
        WHERE id = $2 AND event_id = $3 AND organization_id = $4`,
      [preference.preferenceId, registration.id, event.id, organizationId]
    );
  });
  return preference;
};

module.exports = { requestHash, createOrRecoverPreference };
