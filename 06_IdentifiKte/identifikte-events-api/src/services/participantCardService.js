const { loadPersonalData } = require('./cardDataService');
const { AppError } = require('../middleware/errorHandler');
const { issuePhysicalCredential, reissuePhysicalCredential, revokeCredential, listProfileCredentials } = require('./participantCredentialService');

const lockProfile = async (client, organizationId, profileId) => {
  const result = await client.query(
    `SELECT id, full_name, email, phone, card_data FROM organization_participant_profiles
     WHERE id = $1 AND organization_id = $2 FOR UPDATE`, [profileId, organizationId],
  );
  if (!result.rows[0]) throw new AppError('Participante no encontrado', 404, 'PARTICIPANT_PROFILE_NOT_FOUND');
  return result.rows[0];
};

const addHistory = (client, organizationId, cardId, actorId, action, metadata = {}) => client.query(
  `INSERT INTO participant_card_history (card_id, organization_id, action, actor_id, metadata)
   VALUES ($1, $2, $3, $4, $5::jsonb)`, [cardId, organizationId, action, actorId, JSON.stringify(metadata)],
);

const nextCardNumber = async (client, organizationId) => {
  const result = await client.query(
    `INSERT INTO organization_card_counters (organization_id, next_number)
     VALUES ($1, 2)
     ON CONFLICT (organization_id) DO UPDATE
       SET next_number = organization_card_counters.next_number + 1, updated_at = NOW()
     RETURNING next_number - 1 AS allocated_number`, [organizationId],
  );
  return result.rows[0].allocated_number;
};

const publicCard = (card) => ({
  ...card,
  card_number: String(card.card_number).padStart(6, '0'),
});

const getParticipants = async ({ client, organizationId, search = '', page = 1, limit = 25, eventId = null }) => {
  const offset = (page - 1) * limit;
  let unlinkedRegistrations = 0;
  if (eventId) {
    const event = await client.query('SELECT e.id,(SELECT COUNT(*)::int FROM registrations r WHERE r.event_id=e.id AND r.organization_id=e.organization_id AND r.deleted_at IS NULL AND r.participant_profile_id IS NULL) AS unlinked FROM events e WHERE e.id=$1 AND e.organization_id=$2 AND e.deleted_at IS NULL', [eventId, organizationId]);
    if (!event.rows[0]) throw new AppError('Evento no encontrado en esta organización.', 404, 'PARTICIPANT_EVENT_NOT_FOUND');
    unlinkedRegistrations = event.rows[0].unlinked || 0;
  }
  const result = await client.query(
    `SELECT p.id, p.full_name, p.email, p.phone, p.created_at,
            c.id AS card_id, c.card_number, c.operational_status AS card_status, print_tracking.pdf_downloaded_at, print_tracking.physically_printed_at,
            EXISTS (SELECT 1 FROM participant_credentials pc WHERE pc.organization_id = p.organization_id
              AND pc.participant_profile_id = p.id AND pc.credential_type = 'physical' AND pc.status = 'active') AS has_active_physical_credential
     FROM organization_participant_profiles p
     LEFT JOIN participant_cards c ON c.organization_id = p.organization_id AND c.participant_profile_id = p.id
     LEFT JOIN LATERAL (
       SELECT MAX(h.occurred_at) FILTER (WHERE h.metadata->>'stage'='PDF_DOWNLOADED') AS pdf_downloaded_at,
              MAX(h.occurred_at) FILTER (WHERE h.metadata->>'stage'='PHYSICALLY_PRINTED') AS physically_printed_at
       FROM participant_card_history h JOIN organization_participant_profiles printing_profile
         ON printing_profile.id=c.participant_profile_id AND printing_profile.organization_id=c.organization_id
       JOIN participant_credentials pc
         ON pc.id::text=h.metadata->>'credential_id' AND pc.organization_id=h.organization_id
         AND pc.credential_type='physical' AND pc.status='active'
       WHERE h.card_id=c.id AND h.organization_id=c.organization_id
         AND COALESCE(h.metadata->>'data_revision','')=COALESCE(printing_profile.card_data->>'_revision','')
     ) print_tracking ON TRUE
     WHERE p.organization_id = $1 AND ($2 = '' OR p.full_name ILIKE '%' || $2 || '%'
       OR COALESCE(p.email, '') ILIKE '%' || $2 || '%' OR COALESCE(p.phone, '') ILIKE '%' || $2 || '%')
       AND ($5::uuid IS NULL OR EXISTS (SELECT 1 FROM registrations r WHERE r.organization_id=p.organization_id AND r.participant_profile_id=p.id AND r.event_id=$5 AND r.deleted_at IS NULL))
     ORDER BY lower(p.full_name), p.id LIMIT $3 OFFSET $4`, [organizationId, search, limit, offset, eventId],
  );
  const count = await client.query(
    `SELECT COUNT(*)::int AS total FROM organization_participant_profiles p
     WHERE p.organization_id = $1 AND ($2 = '' OR p.full_name ILIKE '%' || $2 || '%'
       OR COALESCE(p.email, '') ILIKE '%' || $2 || '%' OR COALESCE(p.phone, '') ILIKE '%' || $2 || '%')
       AND ($3::uuid IS NULL OR EXISTS (SELECT 1 FROM registrations r WHERE r.organization_id=p.organization_id AND r.participant_profile_id=p.id AND r.event_id=$3 AND r.deleted_at IS NULL))`, [organizationId, search, eventId],
  );
  return { participants: result.rows.map((row) => ({ ...row, card_number: row.card_number == null ? null : String(row.card_number).padStart(6, '0') })), total: count.rows[0].total, page, limit, unlinkedRegistrations };
};

const getParticipantEvents = async ({ client, organizationId }) => {
  const result = await client.query('SELECT id,name FROM events WHERE organization_id=$1 AND deleted_at IS NULL ORDER BY lower(name),id', [organizationId]);
  return { events: result.rows };
};

const getParticipant = async ({ client, organizationId, profileId }) => {
  const profile = await lockProfile(client, organizationId, profileId);
  const cardResult = await client.query(
    `SELECT c.id, c.organization_id, c.participant_profile_id, c.card_number, c.operational_status,
            c.issued_at, c.issued_by, c.delivered_at, c.delivered_by, c.created_at, c.updated_at,
            print_tracking.pdf_downloaded_at, print_tracking.physically_printed_at
     FROM participant_cards c LEFT JOIN LATERAL (
       SELECT MAX(h.occurred_at) FILTER (WHERE h.metadata->>'stage'='PDF_DOWNLOADED') AS pdf_downloaded_at,
              MAX(h.occurred_at) FILTER (WHERE h.metadata->>'stage'='PHYSICALLY_PRINTED') AS physically_printed_at
       FROM participant_card_history h JOIN organization_participant_profiles printing_profile
         ON printing_profile.id=c.participant_profile_id AND printing_profile.organization_id=c.organization_id
       JOIN participant_credentials pc
         ON pc.id::text=h.metadata->>'credential_id' AND pc.organization_id=h.organization_id
         AND pc.credential_type='physical' AND pc.status='active'
       WHERE h.card_id=c.id AND h.organization_id=c.organization_id
         AND COALESCE(h.metadata->>'data_revision','')=COALESCE(printing_profile.card_data->>'_revision','')
     ) print_tracking ON TRUE WHERE c.organization_id = $1 AND c.participant_profile_id = $2`, [organizationId, profileId],
  );
  const credentials = await listProfileCredentials({ client, organizationId, profileId });
  const history = cardResult.rows[0] ? await client.query(
    `SELECT id, action, actor_id, occurred_at, metadata FROM participant_card_history
     WHERE organization_id = $1 AND card_id = $2 ORDER BY occurred_at DESC, id DESC`, [organizationId, cardResult.rows[0].id],
  ) : { rows: [] };
  const events = await client.query(
    `SELECT r.id AS registration_id, r.event_id, e.name AS event_name, r.created_at,
            r.payment_status, r.ticket_type, r.checked_in, r.checked_in_at
     FROM registrations r JOIN events e ON e.id = r.event_id AND e.organization_id = r.organization_id
     WHERE r.organization_id = $1 AND r.participant_profile_id = $2
     ORDER BY r.created_at DESC LIMIT 100`, [organizationId, profileId],
  );
  const activeCredential = credentials.find((item) => item.credential_type === 'physical' && item.status === 'active') || null;
  return {
    participant: { ...profile, ...(await loadPersonalData({ client, organizationId, profiles: [profile] })).get(profileId) },
    card: cardResult.rows[0] ? publicCard(cardResult.rows[0]) : null,
    credentials,
    activeCredential,
    existingCredentialRequiresReissue: !cardResult.rows[0] && Boolean(activeCredential),
    history: history.rows,
    events: events.rows,
  };
};

const issueCard = async ({ client, organizationId, profileId, actor, req }) => {
  const profile = await lockProfile(client, organizationId, profileId);
  await loadPersonalData({client,organizationId,profiles:[profile],requireConsistentName:true});
  const existing = await client.query('SELECT id FROM participant_cards WHERE organization_id = $1 AND participant_profile_id = $2', [organizationId, profileId]);
  if (existing.rows[0]) throw new AppError('El participante ya tiene carnet.', 409, 'PARTICIPANT_CARD_EXISTS');
  const active = await client.query(`SELECT id FROM participant_credentials WHERE organization_id=$1 AND participant_profile_id=$2 AND credential_type='physical' AND status='active'`, [organizationId, profileId]);
  if (active.rows[0]) throw new AppError('CREDENCIAL EXISTENTE — REQUIERE REEMISIÓN PARA IMPRIMIR CARNET. Confirma explícitamente reemplazarla.', 409, 'ACTIVE_CREDENTIAL_REQUIRES_EXPLICIT_REISSUE');
  const number = await nextCardNumber(client, organizationId);
  const issued = await issuePhysicalCredential({ client, organizationId, profileId, actor, req });
  const inserted = await client.query(
    `INSERT INTO participant_cards (organization_id, participant_profile_id, card_number, issued_by)
     VALUES ($1, $2, $3, $4) RETURNING *`, [organizationId, profileId, number, actor.id],
  );
  const card = inserted.rows[0];
  await addHistory(client, organizationId, card.id, actor.id, 'ISSUED');
  return { card: publicCard(card), credential: issued.credential, qrPayload: `identifikte:${issued.qrPayload}`, participant: profile };
};

const replaceCard = async ({ client, organizationId, profileId, actor, req, reason = null }) => {
  const profile = await lockProfile(client, organizationId, profileId);
  await loadPersonalData({client,organizationId,profiles:[profile],requireConsistentName:true});
  const result = await client.query(`SELECT * FROM participant_cards WHERE organization_id=$1 AND participant_profile_id=$2 FOR UPDATE`, [organizationId, profileId]);
  let card = result.rows[0];
  if (card?.operational_status === 'CANCELLED') throw new AppError('El carnet cancelado no puede reemitirse.', 409, 'PARTICIPANT_CARD_CANCELLED');
  const issued = await reissuePhysicalCredential({ client, organizationId, profileId, actor, req, reason });
  if (!card) {
    const number = await nextCardNumber(client, organizationId);
    const inserted = await client.query(`INSERT INTO participant_cards (organization_id, participant_profile_id, card_number, issued_by)
      VALUES ($1, $2, $3, $4) RETURNING *`, [organizationId, profileId, number, actor.id]);
    card = inserted.rows[0];
    await addHistory(client, organizationId, card.id, actor.id, 'ISSUED', { reason: 'Credential preexistente reemitida explícitamente' });
  }
  await addHistory(client, organizationId, card.id, actor.id, 'REPLACED');
  return { card: publicCard(card), credential: issued.credential, qrPayload: `identifikte:${issued.qrPayload}`, participant: profile };
};

const recordPrinted = async ({ client, organizationId, profileId, actor }) => {
  const profile = await lockProfile(client, organizationId, profileId);
  const result = await client.query(
    `SELECT c.id,pc.id AS credential_id FROM participant_cards c
     JOIN participant_credentials pc ON pc.organization_id=c.organization_id AND pc.participant_profile_id=c.participant_profile_id
       AND pc.credential_type='physical' AND pc.status='active'
     WHERE c.organization_id=$1 AND c.participant_profile_id=$2 AND c.operational_status <> 'CANCELLED'`, [organizationId, profileId]);
  if (!result.rows[0]) throw new AppError('Carnet activo no encontrado.', 404, 'PARTICIPANT_CARD_NOT_FOUND');
  const card = result.rows[0];
  await client.query(`INSERT INTO participant_card_history(card_id,organization_id,action,actor_id,metadata)
    SELECT $1,$2,'PRINTED',$3,$4::jsonb WHERE NOT EXISTS (
      SELECT 1 FROM participant_card_history WHERE card_id=$1 AND organization_id=$2
        AND metadata->>'stage'='PHYSICALLY_PRINTED' AND metadata->>'credential_id'=$5
        AND COALESCE(metadata->>'data_revision','')=$6)`,
  [card.id, organizationId, actor.id, JSON.stringify({ stage: 'PHYSICALLY_PRINTED', credential_id: card.credential_id, data_revision: profile.card_data?._revision || '' }), card.credential_id, profile.card_data?._revision || '']);
  return { recorded: true };
};

const deliverCard = async ({ client, organizationId, profileId, actor }) => {
  const result = await client.query(`UPDATE participant_cards SET operational_status='DELIVERED', delivered_at=NOW(), delivered_by=$1, updated_at=NOW()
    WHERE organization_id=$2 AND participant_profile_id=$3 AND operational_status='ISSUED' RETURNING *`, [actor.id, organizationId, profileId]);
  if (!result.rows[0]) throw new AppError('Carnet no disponible para entrega.', 409, 'PARTICIPANT_CARD_NOT_DELIVERABLE');
  await addHistory(client, organizationId, result.rows[0].id, actor.id, 'DELIVERED');
  return publicCard(result.rows[0]);
};

const cancelCard = async ({ client, organizationId, profileId, actor, req, reason = null }) => {
  await lockProfile(client, organizationId, profileId);
  const result = await client.query(`SELECT * FROM participant_cards WHERE organization_id=$1 AND participant_profile_id=$2 FOR UPDATE`, [organizationId, profileId]);
  const card = result.rows[0];
  if (!card) throw new AppError('Carnet no encontrado.', 404, 'PARTICIPANT_CARD_NOT_FOUND');
  if (card.operational_status === 'CANCELLED') throw new AppError('El carnet ya está cancelado.', 409, 'PARTICIPANT_CARD_CANCELLED');
  const active = await client.query(`SELECT id FROM participant_credentials WHERE organization_id=$1 AND participant_profile_id=$2 AND credential_type='physical' AND status='active'`, [organizationId, profileId]);
  if (active.rows[0]) await revokeCredential({ client, organizationId, credentialId: active.rows[0].id, actor, req, reason: reason || 'Carnet cancelado' });
  const updated = await client.query(`UPDATE participant_cards SET operational_status='CANCELLED', updated_at=NOW() WHERE id=$1 AND organization_id=$2 RETURNING *`, [card.id, organizationId]);
  await addHistory(client, organizationId, card.id, actor.id, 'CANCELLED');
  return publicCard(updated.rows[0]);
};

const revokeProfilePhysicalCredential = async ({ client, organizationId, profileId, actor, req, reason = null }) => {
  await lockProfile(client, organizationId, profileId);
  const active = await client.query(`SELECT id FROM participant_credentials WHERE organization_id=$1 AND participant_profile_id=$2
    AND credential_type='physical' AND status='active'`, [organizationId, profileId]);
  if (!active.rows[0]) throw new AppError('No hay credencial física activa.', 409, 'NO_ACTIVE_PHYSICAL_CREDENTIAL');
  const credential = await revokeCredential({ client, organizationId, credentialId: active.rows[0].id, actor, req, reason });
  const card = await client.query('SELECT id FROM participant_cards WHERE organization_id=$1 AND participant_profile_id=$2', [organizationId, profileId]);
  if (card.rows[0]) await addHistory(client, organizationId, card.rows[0].id, actor.id, 'REVOKED');
  return credential;
};

const checkPrint = async ({client,organizationId,profileId}) => {
  const profile=await lockProfile(client,organizationId,profileId);
  const personal=await loadPersonalData({client,organizationId,profiles:[profile],requireConsistentName:true});
  return {canPrint:true,participant:{...profile,...personal.get(profileId)}};
};
module.exports = { getParticipantEvents, getParticipants, getParticipant, issueCard, replaceCard, recordPrinted, deliverCard, cancelCard, revokeProfilePhysicalCredential,checkPrint };
