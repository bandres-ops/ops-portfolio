const { AppError } = require('../middleware/errorHandler');

const normalizeCardNumber = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const number = String(value).trim();
  if (!/^\d{1,19}$/.test(number) || BigInt(number) < 1n || BigInt(number) > 9223372036854775807n) {
    throw new AppError('Número de carnet inválido en la importación.', 400, 'IMPORT_INVALID_CARD_NUMBER');
  }
  return BigInt(number).toString();
};
const resolveImportCardProfiles = async ({ client, organizationId, cardNumbers }) => {
  const numbers = [...new Set(cardNumbers.filter(Boolean))];
  if (!numbers.length) return new Map();
  // Administrative selection by a known card number preserves identity even if
  // that physical credential was lost or revoked. It does not authorize entry.
  const result = await client.query(
    `SELECT card_number::text,participant_profile_id FROM participant_cards
     WHERE organization_id=$1 AND card_number=ANY($2::bigint[])`, [organizationId, numbers],
  );
  const profiles = new Map(result.rows.map((row) => [row.card_number, row.participant_profile_id]));
  if (numbers.some((number) => !profiles.has(number))) throw new AppError('Hay carnets que no pertenecen a esta organización. Revisá la importación.', 400, 'IMPORT_CARD_NOT_FOUND');
  return profiles;
};
module.exports = { normalizeCardNumber, resolveImportCardProfiles };
