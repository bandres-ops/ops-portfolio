const filterSql=`FROM card_print_jobs j
 JOIN card_templates t ON t.id=j.template_id AND t.organization_id=j.organization_id
 JOIN users u ON u.id=j.actor_id
 WHERE j.organization_id=$1
 AND ($2='' OR j.id::text ILIKE $3 ESCAPE '\\' OR EXISTS(
  SELECT 1 FROM card_print_job_items i JOIN organization_participant_profiles p ON p.id=i.participant_profile_id AND p.organization_id=i.organization_id
  LEFT JOIN participant_cards c ON c.id=i.participant_card_id AND c.organization_id=i.organization_id
  WHERE i.job_id=j.id AND i.organization_id=j.organization_id AND
  (p.id::text ILIKE $3 ESCAPE '\\' OR p.full_name ILIKE $3 ESCAPE '\\' OR p.email ILIKE $3 ESCAPE '\\' OR p.card_data->>'document_number' ILIKE $3 ESCAPE '\\' OR lpad(c.card_number::text,6,'0') ILIKE $3 ESCAPE '\\')
 ) OR EXISTS(SELECT 1 FROM card_print_documents d JOIN card_print_document_entries e ON e.document_id=d.id AND e.organization_id=d.organization_id
  WHERE d.job_id=j.id AND d.organization_id=j.organization_id
   AND (e.full_name ILIKE $3 ESCAPE '\\' OR e.document_number ILIKE $3 ESCAPE '\\' OR e.document_normalized ILIKE $9 ESCAPE '\\' OR e.card_number ILIKE $3 ESCAPE '\\' OR d.id::text ILIKE $3 ESCAPE '\\' OR d.pdf_sha256 ILIKE $3 ESCAPE '\\')))
 AND ($10::uuid IS NULL OR EXISTS(SELECT 1 FROM card_print_job_items person_item WHERE person_item.job_id=j.id AND person_item.organization_id=j.organization_id AND person_item.participant_profile_id=$10))
 AND ($4::text IS NULL OR CASE WHEN j.status='EXPIRED' OR (j.status='DRAFT' AND j.created_at<=NOW()-interval '1 hour')
  OR (j.expires_at IS NOT NULL AND j.expires_at<=NOW()) THEN 'EXPIRED' ELSE j.status END=$4)
 AND ($5::date IS NULL OR j.created_at>=$5::date)
 AND ($6::date IS NULL OR j.created_at<$6::date+interval '1 day')`;
const listSql=`WITH filtered AS (
 SELECT j.id,j.status,j.created_at,j.expires_at,t.name AS template_name,u.full_name AS actor_name
 ${filterSql}
), page AS (SELECT * FROM filtered ORDER BY created_at DESC,id DESC LIMIT $7 OFFSET $8),
 enriched AS (SELECT page.*,
 (SELECT COUNT(*)::int FROM card_print_job_items i WHERE i.job_id=page.id AND i.organization_id=$1) AS participant_count,
 (SELECT COUNT(*)::int FROM card_print_documents d WHERE d.job_id=page.id AND d.organization_id=$1) AS document_count,
 (SELECT MAX(d.generated_at) FROM card_print_documents d WHERE d.job_id=page.id AND d.organization_id=$1) AS last_pdf_at
 FROM page)
 SELECT (SELECT COUNT(*)::int FROM filtered) AS total,COALESCE((SELECT jsonb_agg(row_to_json(enriched)) FROM enriched),'[]'::jsonb) AS items`;
const entriesSql=`SELECT e.*,p.full_name AS current_name,pc.status AS credential_status,
 (COALESCE(p.card_data->>'_revision','')=e.data_revision) AS data_current,
 (SELECT MAX(h.occurred_at) FROM participant_card_history h WHERE h.organization_id=e.organization_id
  AND h.card_id=i.participant_card_id AND h.metadata->>'stage'='PHYSICALLY_PRINTED'
  AND h.metadata->>'credential_id'=e.credential_id::text AND COALESCE(h.metadata->>'data_revision','')=e.data_revision) AS printed_revision_at
 FROM card_print_document_entries e
 JOIN card_print_job_items i ON i.id=e.item_id AND i.organization_id=e.organization_id
 JOIN organization_participant_profiles p ON p.id=e.participant_profile_id AND p.organization_id=e.organization_id
 JOIN participant_credentials pc ON pc.id=e.credential_id AND pc.organization_id=e.organization_id
 WHERE e.organization_id=$1 AND e.document_id=ANY($2::uuid[]) ORDER BY e.document_id,e.position`;
module.exports={listSql,entriesSql};
