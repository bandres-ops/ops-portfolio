const paid = "r.payment_status IN ('paid','manual_approved')";
const payments = `SELECT COUNT(*)::int AS registrations,
  COUNT(*) FILTER(WHERE ${paid})::int AS paid,
  COUNT(*) FILTER(WHERE ${paid} AND NOT EXISTS(SELECT 1 FROM organization_participant_profiles p
    WHERE p.id=r.participant_profile_id AND p.organization_id=r.organization_id))::int AS unlinked,
  COUNT(*) FILTER(WHERE r.payment_status='pending')::int AS pending,
  COUNT(*) FILTER(WHERE r.payment_status IN ('failed','rejected'))::int AS failed,
  COUNT(*) FILTER(WHERE ${paid} AND NULLIF(trim(r.qr_code::text),'') IS NULL)::int AS missing_qr,
  COUNT(*) FILTER(WHERE EXISTS(SELECT 1 FROM payment_reconciliation_state s
    WHERE s.organization_id=r.organization_id AND s.registration_id=r.id AND s.status IN ('discrepancy','exhausted')))::int AS reconciliation
  FROM registrations r WHERE r.organization_id=$1 AND r.event_id=$2 AND r.deleted_at IS NULL`;

// Use jobs linked to this registration/event, never organization-wide email logs.
// Only the latest QR job matters after an explicit resend fixes an older failure.
const emails = `SELECT COUNT(*)::int AS eligible,
  COUNT(*) FILTER(WHERE latest.status='failed')::int AS failed,
  COUNT(*) FILTER(WHERE latest.status IN ('pending','processing'))::int AS queued,
  COUNT(*) FILTER(WHERE latest.status='sent')::int AS sent,
  COUNT(*) FILTER(WHERE latest.status IS NULL)::int AS untracked
  FROM registrations r LEFT JOIN LATERAL (
    SELECT j.status FROM email_jobs j WHERE j.organization_id=r.organization_id AND j.job_type='registration_qr'
      AND (j.payload->'registration'->>'id'=r.id::text OR j.payload->>'registrationId'=r.id::text)
    ORDER BY j.created_at DESC,j.id DESC LIMIT 1
  ) latest ON TRUE WHERE r.organization_id=$1 AND r.event_id=$2 AND r.deleted_at IS NULL AND ${paid}`;

const otherEmails = `SELECT COUNT(*) FILTER(WHERE j.status='failed')::int AS failed,
  COUNT(*) FILTER(WHERE j.status IN ('pending','processing'))::int AS queued
  FROM email_jobs j WHERE j.organization_id=$1 AND j.job_type<>'registration_qr' AND (
    j.payload->>'eventId'=$2::text OR j.payload->'event'->>'id'=$2::text OR EXISTS(
      SELECT 1 FROM registrations r WHERE r.organization_id=$1 AND r.event_id=$2::uuid AND r.deleted_at IS NULL
      AND (j.payload->>'registrationId'=r.id::text OR j.payload->'registration'->>'id'=r.id::text)))`;

const cards = `WITH eligible AS (
  SELECT DISTINCT p.id,p.card_data FROM registrations r JOIN organization_participant_profiles p
    ON p.id=r.participant_profile_id AND p.organization_id=r.organization_id
    WHERE r.organization_id=$1 AND r.event_id=$2 AND r.deleted_at IS NULL AND ${paid}
  ), checked AS (
    SELECT p.id,c.id AS card_id,c.operational_status,
      EXISTS(SELECT 1 FROM participant_credentials pc WHERE pc.organization_id=$1 AND pc.participant_profile_id=p.id
        AND pc.credential_type='physical' AND pc.status='active') AS active_credential,
      EXISTS(SELECT 1 FROM participant_card_history h JOIN participant_credentials pc
        ON pc.id::text=h.metadata->>'credential_id' AND pc.organization_id=h.organization_id
        WHERE h.organization_id=$1 AND h.card_id=c.id AND pc.credential_type='physical' AND pc.status='active'
        AND h.metadata->>'stage'='PHYSICALLY_PRINTED'
        AND COALESCE(h.metadata->>'data_revision','')=COALESCE(p.card_data->>'_revision','')) AS printed
    FROM eligible p LEFT JOIN participant_cards c ON c.organization_id=$1 AND c.participant_profile_id=p.id
  ) SELECT COUNT(*)::int AS profiles,
    COUNT(*) FILTER(WHERE card_id IS NOT NULL)::int AS issued,
    COUNT(*) FILTER(WHERE card_id IS NULL)::int AS missing,
    COUNT(*) FILTER(WHERE operational_status='CANCELLED' OR (card_id IS NOT NULL AND NOT active_credential))::int AS inactive,
    COUNT(*) FILTER(WHERE card_id IS NOT NULL AND NOT printed)::int AS unprinted,
    COUNT(*) FILTER(WHERE operational_status='DELIVERED')::int AS delivered
  FROM checked`;

const staff = `SELECT s.id,s.role,s.permissions,s.status,s.user_id,u.status AS user_status,s.last_active
  FROM staff s LEFT JOIN users u ON u.id=s.user_id AND u.organization_id=s.organization_id
  WHERE s.organization_id=$1 AND s.event_id=$2 ORDER BY s.id`;

const registrations = `SELECT r.id,r.full_name,r.email,r.phone,r.ticket_type,r.additional_data,
  p.full_name AS profile_name,p.card_data
  FROM registrations r LEFT JOIN organization_participant_profiles p
    ON p.id=r.participant_profile_id AND p.organization_id=r.organization_id
  WHERE r.organization_id=$1 AND r.event_id=$2 AND r.deleted_at IS NULL
    AND r.payment_status NOT IN ('cancelled','refunded','charged_back','chargeback') AND r.id>$3::uuid
  ORDER BY r.id LIMIT $4`;
module.exports = { payments, emails, otherEmails, cards, staff, registrations };
