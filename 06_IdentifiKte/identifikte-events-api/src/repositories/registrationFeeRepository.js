const db = require('../config/database');
const { paidRegistration } = require('../services/metricsDefinitions');

const getRecordedFees = async ({ eventId = null, organizationId = null }, client = db) => {
  const result = await client.query(`
    WITH recorded AS (
      SELECT COALESCE(NULLIF(r.currency,''),'UNKNOWN') AS currency,
        CASE
          WHEN r.additional_data->'ticket_pricing_snapshot'->>'applied_fee_percent' ~ '^[0-9]+([.][0-9]+)?$'
            THEN (r.additional_data->'ticket_pricing_snapshot'->>'applied_fee_percent')::numeric
          WHEN r.identifikte_fee_amount = 0 THEN 0
          ELSE r.identifikte_fee_percent
        END AS fee_percent,
        COALESCE(CASE WHEN provider_fee.provider_status = 'approved' AND provider_fee.discrepancies = '[]'::jsonb
          AND provider_fee.marketplace_fee_confirmed IS NOT NULL
          AND (provider_fee.marketplace_fee_status = 'confirmed'
            OR (provider_fee.marketplace_fee_status IN ('partially_reversed','reversed') AND provider_fee.marketplace_fee_reversed IS NOT NULL))
          THEN provider_fee.marketplace_fee_confirmed-COALESCE(provider_fee.marketplace_fee_reversed,0) END,
          r.identifikte_fee_amount,
          CASE WHEN r.buyer_total IS NOT NULL AND r.base_amount IS NOT NULL
            THEN r.buyer_total-r.base_amount END,
          CASE WHEN r.base_amount IS NOT NULL AND r.identifikte_fee_percent BETWEEN 0 AND 100
            THEN ROUND(r.base_amount*r.identifikte_fee_percent/100,2) END) AS fee_amount
      FROM registrations r JOIN events e ON e.id=r.event_id AND e.organization_id=r.organization_id
      LEFT JOIN LATERAL (
        SELECT s.* FROM payment_provider_snapshots s
        WHERE s.registration_id=r.id AND s.organization_id=r.organization_id AND s.currency=r.currency
        ORDER BY s.checked_at DESC LIMIT 1
      ) provider_fee ON TRUE
      WHERE r.deleted_at IS NULL AND ${paidRegistration('r')}
        AND ($1::uuid IS NULL OR e.id=$1)
        AND ($2::uuid IS NULL OR e.organization_id=$2)
    )
    SELECT currency, fee_percent,
      COALESCE(SUM(ROUND(fee_amount*100)) FILTER (WHERE fee_amount >= 0),0)::text AS amount_minor,
      COUNT(*) FILTER (WHERE fee_amount IS NULL OR fee_amount < 0)::int AS unknown_count
    FROM recorded GROUP BY currency,fee_percent ORDER BY currency,fee_percent
  `, [eventId, organizationId]);
  return result.rows;
};

module.exports = { getRecordedFees };
