const EMAIL_RE = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
const MAX_RECIPIENTS = 10;

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();
const validEmail = (value) => EMAIL_RE.test(normalizeEmail(value)) && !/[\r\n]/.test(String(value || ''));

const resolveRecipients = async (client, { organizationId, eventId }) => {
  const result = await client.query(`
    SELECT e.settings,
           o.email_settings,
           u.id AS user_id,
           u.email,
           u.full_name,
           u.role
      FROM events_base e
      JOIN organizations o ON o.id = e.organization_id
      LEFT JOIN users u ON u.organization_id = e.organization_id
                        AND u.status = 'active'
                        AND u.role IN ('owner', 'admin')
     WHERE e.id = $1 AND e.organization_id = $2 AND e.deleted_at IS NULL
     ORDER BY CASE WHEN u.role = 'owner' THEN 0 ELSE 1 END, u.email ASC
  `, [eventId, organizationId]);
  const first = result.rows[0];
  if (!first) return [];
  const candidates = [];
  const eventContact = first.settings?.contact_email;
  const organizationContact = first.email_settings?.contact_email;
  if (validEmail(eventContact)) candidates.push({ recipientType: 'EVENT_CONTACT', sourceReferenceId: null, email: normalizeEmail(eventContact), displayName: first.settings?.contact_name || null });
  if (validEmail(organizationContact)) candidates.push({ recipientType: 'ORGANIZATION_CONTACT', sourceReferenceId: null, email: normalizeEmail(organizationContact), displayName: first.email_settings?.contact_name || null });
  result.rows.filter((row) => validEmail(row.email)).forEach((row) => candidates.push({ recipientType: row.role === 'owner' ? 'ORGANIZATION_OWNER' : 'ORGANIZATION_ADMIN', sourceReferenceId: row.user_id, email: normalizeEmail(row.email), displayName: row.full_name || null }));
  const seen = new Set();
  return candidates.filter((candidate) => {
    if (seen.has(candidate.email)) return false;
    seen.add(candidate.email);
    return true;
  }).slice(0, MAX_RECIPIENTS);
};

module.exports = { MAX_RECIPIENTS, normalizeEmail, validEmail, resolveRecipients };
