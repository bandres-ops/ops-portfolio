const db = require('../config/database');

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const toOwnership = (row) => ({
  registrationId: row.id,
  originalPurchaserEmail: row.original_purchaser_email ? normalizeEmail(row.original_purchaser_email) : null,
  currentHolderEmail: row.email ? normalizeEmail(row.email) : null,
});

const resolveRegistrationOwnership = async ({ registrationId, client = db, forUpdate = false }) => {
  const lock = forUpdate ? ' FOR UPDATE' : '';
  const result = await client.query(
    `SELECT id, email, original_purchaser_email
     FROM registrations_base
     WHERE id = $1
     LIMIT 1${lock}`,
    [registrationId]
  );
  return result.rows[0] ? toOwnership(result.rows[0]) : null;
};

const isCurrentHolder = (ownership, email) => (
  Boolean(ownership?.currentHolderEmail)
  && ownership.currentHolderEmail === normalizeEmail(email)
);

module.exports = {
  normalizeEmail,
  toOwnership,
  resolveRegistrationOwnership,
  isCurrentHolder,
};
