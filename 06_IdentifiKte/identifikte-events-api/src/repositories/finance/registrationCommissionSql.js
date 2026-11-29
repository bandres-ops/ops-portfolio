const { paidRegistration, registrationSource, buyerTotal } = require('../../services/metricsDefinitions');
const { eventCommissionContextSql } = require('./eventCommissionContextSql');

const registrationCommissionSql = `
  WITH ${eventCommissionContextSql}, priced AS (
    SELECT COALESCE(NULLIF(r.currency,''),'UNKNOWN') AS currency,
      r.organization_id, o.name AS organization_name, date_trunc('month',COALESCE(r.paid_at,r.created_at)) AS month,
      CASE WHEN ${registrationSource('r', 'e')}='provider' THEN 'provider'
        WHEN LOWER(COALESCE(r.payment_method,'')) IN ('bank_transfer','transfer','transferencia','bank transfer') THEN 'bank_transfer'
        ELSE ${registrationSource('r', 'e')} END AS source,
      ${buyerTotal('r')} AS buyer_total, r.additional_data,
      CASE WHEN r.additional_data->'ticket_pricing_snapshot'->>'applied_fee_percent' ~ '^[0-9]+([.][0-9]+)?$'
        THEN (r.additional_data->'ticket_pricing_snapshot'->>'applied_fee_percent')::numeric
        WHEN r.identifikte_fee_amount=0 THEN 0 ELSE r.identifikte_fee_percent END AS recorded_percent,
      COALESCE(CASE WHEN r.additional_data->'ticket_pricing_snapshot'->>'identifikte_fee_percent' ~ '^[0-9]+([.][0-9]+)?$'
        THEN (r.additional_data->'ticket_pricing_snapshot'->>'identifikte_fee_percent')::numeric END,
        NULLIF(r.identifikte_fee_percent,0), context.current_fee_percent) AS contractual_percent,
      COALESCE(provider_fee.confirmed_amount, r.identifikte_fee_amount,
        CASE WHEN r.buyer_total IS NOT NULL AND r.base_amount IS NOT NULL THEN r.buyer_total-r.base_amount END,
        CASE WHEN r.base_amount IS NOT NULL AND r.identifikte_fee_percent BETWEEN 0 AND 100
          THEN ROUND(r.base_amount*r.identifikte_fee_percent/100,2) END) AS recorded_amount,
      provider_fee.confirmed_amount AS collected_amount
    FROM registrations r JOIN events e ON e.id=r.event_id AND e.organization_id=r.organization_id
    JOIN organizations o ON o.id=e.organization_id
    LEFT JOIN commission_context context ON context.event_id=e.id AND context.organization_id=o.id
    LEFT JOIN LATERAL (
      SELECT CASE WHEN s.provider_status='approved' AND s.discrepancies='[]'::jsonb
        AND s.marketplace_fee_confirmed IS NOT NULL
        AND (s.marketplace_fee_status='confirmed' OR (s.marketplace_fee_status IN ('partially_reversed','reversed')
          AND s.marketplace_fee_reversed IS NOT NULL))
        THEN s.marketplace_fee_confirmed-COALESCE(s.marketplace_fee_reversed,0) END AS confirmed_amount
      FROM payment_provider_snapshots s WHERE s.registration_id=r.id AND s.organization_id=r.organization_id AND s.currency=r.currency
      ORDER BY s.checked_at DESC LIMIT 1
    ) provider_fee ON TRUE
    WHERE r.deleted_at IS NULL AND o.deleted_at IS NULL AND ${paidRegistration('r')}
      AND ($1::uuid IS NULL OR e.id=$1) AND ($2::uuid IS NULL OR e.organization_id=$2)
      AND ($3::timestamp IS NULL OR COALESCE(r.paid_at,r.created_at)>=$3)
      AND ($4::timestamp IS NULL OR COALESCE(r.paid_at,r.created_at)<$4)
      AND ($5::text IS NULL OR o.name ILIKE '%'||$5||'%')
      AND (NOT $6::boolean OR o.name<>'Default Organization')
  ), classified AS (
    SELECT *, source<>'provider' AND COALESCE(recorded_amount,0)=0 AND buyer_total>0
      AND NOT COALESCE(additional_data ? 'organization_commission_snapshot',false) AS estimated FROM priced
  ), resolved AS (
    SELECT *, CASE WHEN estimated THEN contractual_percent ELSE recorded_percent END AS fee_percent,
      CASE WHEN estimated THEN CASE WHEN contractual_percent BETWEEN 0 AND 100
        THEN ROUND(buyer_total*contractual_percent/100,CASE WHEN currency IN ('CLP','COP') THEN 0 ELSE 2 END) END ELSE recorded_amount END AS fee_amount
    FROM classified
  )
  SELECT currency,organization_id,organization_name,month,source,fee_percent,
    COALESCE(SUM(ROUND(fee_amount*100)) FILTER (WHERE fee_amount>=0),0)::text AS amount_minor,
    COUNT(*) FILTER (WHERE fee_amount IS NULL OR fee_amount<0)::int AS unknown_count,
    COUNT(*) FILTER (WHERE estimated)::int AS estimated_count,
    COALESCE(SUM(ROUND(fee_amount*100)) FILTER (WHERE estimated AND fee_amount>=0),0)::text AS estimated_minor,
    COALESCE(SUM(ROUND(collected_amount*100)) FILTER (WHERE collected_amount>=0),0)::text AS collected_minor
  FROM resolved GROUP BY currency,organization_id,organization_name,month,source,fee_percent
  ORDER BY currency,month,source,fee_percent
`;
module.exports = { registrationCommissionSql };
