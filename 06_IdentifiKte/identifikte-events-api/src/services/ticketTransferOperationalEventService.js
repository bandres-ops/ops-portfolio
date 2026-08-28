const maskEmail = (email) => {
  const [local, domain] = String(email || '').split('@');
  if (!local || !domain) return null;
  return `${local.slice(0, 1)}${'*'.repeat(Math.min(8, Math.max(1, local.length - 1)))}@${domain}`;
};

const recordTicketTransferEvent = async (client, { organizationId, eventId, registrationId, transferId, type, fromEmail, toEmail, actorType = 'SYSTEM', actorId = null, occurredAt = new Date() }) => {
  const occurrenceKey = `ticket-transfer:${transferId}:${type}`;
  const result = await client.query(
    `INSERT INTO operational_events
      (organization_id, event_id, type, source_entity_id, occurrence_key, occurred_at, metadata, outbound_webhook_eligible_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())
     ON CONFLICT (organization_id, occurrence_key) DO NOTHING
     RETURNING id`,
    [organizationId, eventId, type, registrationId, occurrenceKey, occurredAt, JSON.stringify({
      transferId, registrationId, actorType, actorId,
      fromHolder: maskEmail(fromEmail), toHolder: maskEmail(toEmail),
    })]
  );
  return result.rows[0] || null;
};

module.exports = { maskEmail, recordTicketTransferEvent };
