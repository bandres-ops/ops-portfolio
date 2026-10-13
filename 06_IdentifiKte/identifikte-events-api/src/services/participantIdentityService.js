const createParticipantProfile = async ({
  client,
  organizationId,
  fullName,
  email = null,
  phone = null,
  verifiedIdentityId = null,
}) => {
  if (!client?.query) throw new Error('Database client is required');
  if (!organizationId) throw new Error('Organization is required to create a participant profile');
  if (!String(fullName || '').trim()) throw new Error('Participant name is required');

  let participantIdentityId = verifiedIdentityId;
  if (!participantIdentityId) {
    const identityResult = await client.query(
      `INSERT INTO participant_identities (created_in_organization_id)
       VALUES ($1)
       RETURNING id`,
      [organizationId]
    );
    participantIdentityId = identityResult.rows[0]?.id;
  }

  if (!participantIdentityId) throw new Error('Participant identity could not be created');

  const result = await client.query(
    `INSERT INTO organization_participant_profiles (
       organization_id, participant_identity_id, full_name, email, phone
     )
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (organization_id, participant_identity_id) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           email = EXCLUDED.email,
           phone = EXCLUDED.phone,
           updated_at = NOW()
     RETURNING id, organization_id, participant_identity_id, full_name, email, phone`,
    [
      organizationId,
      participantIdentityId,
      String(fullName).trim(),
      email ? String(email).trim().toLowerCase() : null,
      phone ? String(phone).trim() : null,
    ]
  );

  if (!result.rows[0]) throw new Error('Participant profile could not be created');
  return result.rows[0];
};

module.exports = { createParticipantProfile };
