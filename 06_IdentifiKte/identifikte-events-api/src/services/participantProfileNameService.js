// Registration retries/imports may correct a name without changing identity.
// Synchronize only when all live registrations agree; never merge profiles.
const syncRegistrationProfileNames = async ({ client, organizationId, profileIds }) => {
  if (!profileIds.length) return;
  await client.query(`WITH agreed_names AS (
    SELECT participant_profile_id,MIN(trim(full_name)) AS full_name
    FROM registrations_base WHERE organization_id=$1 AND participant_profile_id=ANY($2::uuid[]) AND deleted_at IS NULL
    GROUP BY participant_profile_id HAVING COUNT(DISTINCT lower(trim(full_name)))=1
  ) UPDATE organization_participant_profiles p SET full_name=n.full_name,
      card_data=p.card_data || jsonb_build_object('_revision',gen_random_uuid()::text),updated_at=NOW()
    FROM agreed_names n WHERE p.id=n.participant_profile_id AND p.organization_id=$1
      AND COALESCE(p.card_data->>'_name_override','false')<>'true'
      AND lower(trim(p.full_name))<>lower(n.full_name)`, [organizationId, profileIds]);
};
module.exports = { syncRegistrationProfileNames };
