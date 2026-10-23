const crypto = require('node:crypto');

const normalizeDisputeStatus = (resource = {}) => {
  const status = String(resource.status || resource.stage || '').toLowerCase();
  const resolution = String(resource.resolution?.reason || resource.resolution?.status || resource.resolution || '').toLowerCase();
  if (['open', 'pending', 'created'].includes(status)) return 'open';
  if (['in_review', 'under_review', 'mediation', 'chargeback'].includes(status)) return 'under_review';
  if (resolution.includes('seller') && /(favor|win|approved)/.test(resolution)) return 'seller_favorable';
  if (resolution.includes('seller') && /(against|lost|reject)/.test(resolution)) return 'seller_unfavorable';
  if (['closed', 'resolved', 'finished'].includes(status)) return 'closed';
  return 'unknown';
};

const normalizeCaseSnapshot = ({ resource, caseType, notifiedCaseId, paymentId, source }) => {
  const canonical = {
    case_id: String(resource.id || notifiedCaseId),
    payment_id: paymentId ? String(paymentId) : (resource.resource === 'payment' && resource.resource_id ? String(resource.resource_id) : null),
    type: caseType,
    resource: resource.resource || null,
    status: resource.status || null,
    stage: resource.stage || null,
    amount: Number.isFinite(Number(resource.amount)) ? Number(resource.amount) : null,
    currency: resource.currency_id || resource.currency || null,
    resolution: resource.resolution || null,
    dates: resource.date_created || resource.date_last_updated ? {
      created: resource.date_created || null,
      updated: resource.date_last_updated || null,
      due: resource.due_date || null,
    } : null,
    source,
  };
  canonical.hash = crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
  return canonical;
};

const saveDisputeSnapshot = async ({ client, organizationId, caseType, notifiedCaseId, paymentId = null, resource, source = 'webhook' }) => {
  const snapshot = normalizeCaseSnapshot({ resource, caseType, notifiedCaseId, paymentId, source });
  let registration = null;
  if (snapshot.payment_id) {
    const result = await client.query(
      `SELECT r.id, r.event_id, r.organization_id
         FROM registrations_base r
        WHERE r.organization_id = $1 AND r.provider_payment_id = $2
        ORDER BY r.created_at DESC LIMIT 2`,
      [organizationId, snapshot.payment_id]
    );
    // Do not associate a dispute if the provider ID resolves ambiguously.
    if (result.rows.length === 1) registration = result.rows[0];
  }
  const saved = await client.query(
    `INSERT INTO payment_dispute_cases (
       organization_id, event_id, registration_id, provider_case_id, provider_payment_id,
       case_type, provider_status, normalized_status, amount, currency, resolution,
       provider_resource, source, last_verified_at, snapshot_hash
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,NOW(),$14)
     ON CONFLICT (organization_id, provider, provider_case_id) DO UPDATE SET
       event_id = EXCLUDED.event_id, registration_id = EXCLUDED.registration_id,
       provider_payment_id = EXCLUDED.provider_payment_id, case_type = EXCLUDED.case_type,
       provider_status = EXCLUDED.provider_status, normalized_status = EXCLUDED.normalized_status,
       amount = EXCLUDED.amount, currency = EXCLUDED.currency, resolution = EXCLUDED.resolution,
       provider_resource = EXCLUDED.provider_resource, source = EXCLUDED.source,
       last_verified_at = EXCLUDED.last_verified_at, snapshot_hash = EXCLUDED.snapshot_hash,
       updated_at = NOW()
     RETURNING id`,
    [organizationId, registration?.event_id || null, registration?.id || null, snapshot.case_id,
      snapshot.payment_id, caseType, resource.status || null, normalizeDisputeStatus(resource),
      snapshot.amount, snapshot.currency, JSON.stringify({ resolution: snapshot.resolution, dates: snapshot.dates }),
      snapshot.resource, source, snapshot.hash]
  );
  const caseRowId = saved.rows[0]?.id;
  await client.query(
    `INSERT INTO payment_dispute_case_snapshots
       (organization_id, case_id, provider_case_id, snapshot, snapshot_hash, source)
     VALUES ($1,$2,$3,$4::jsonb,$5,$6) ON CONFLICT DO NOTHING`,
    [organizationId, caseRowId, snapshot.case_id, JSON.stringify(snapshot), snapshot.hash, source]
  );
  return { snapshot, registration };
};

module.exports = { normalizeDisputeStatus, normalizeCaseSnapshot, saveDisputeSnapshot };
