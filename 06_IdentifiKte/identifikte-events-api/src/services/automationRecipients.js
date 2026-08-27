const { AppError } = require('../middleware/errorHandler');

const MAX_DIRECT_RECIPIENTS = 25;
const MAX_RECIPIENT_FANOUT = 100;
const RECIPIENT_TYPES = Object.freeze(['EVENT_ADMINS', 'EVENT_STAFF', 'EVENT_COORDINATORS', 'SPECIFIC_STAFF', 'CUSTOM_EMAILS']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateRecipients = (recipients, { allowCustomEmails = true, field = 'recipients' } = {}) => {
  if (!Array.isArray(recipients) || recipients.length < 1 || recipients.length > RECIPIENT_TYPES.length) {
    throw new AppError(`${field} debe contener selectores válidos`, 400, 'INVALID_RECIPIENTS');
  }
  const seen = new Set();
  return recipients.map((selector, index) => {
    if (!selector || typeof selector !== 'object' || Array.isArray(selector) || !RECIPIENT_TYPES.includes(selector.type)) {
      throw new AppError(`${field}[${index}] no es válido`, 400, 'INVALID_RECIPIENTS');
    }
    if (seen.has(selector.type)) throw new AppError(`${field} no puede repetir selectores`, 400, 'INVALID_RECIPIENTS');
    seen.add(selector.type);
    const keys = Object.keys(selector);
    const expected = selector.type === 'SPECIFIC_STAFF' ? ['type', 'staffIds'] : selector.type === 'CUSTOM_EMAILS' ? ['type', 'emails'] : ['type'];
    if (keys.some((key) => !expected.includes(key))) throw new AppError(`${field}[${index}] contiene campos no permitidos`, 400, 'INVALID_RECIPIENTS');
    if (selector.type === 'CUSTOM_EMAILS' && !allowCustomEmails) throw new AppError('Las notificaciones internas no aceptan emails personalizados', 400, 'INVALID_RECIPIENTS');
    if (selector.type === 'SPECIFIC_STAFF' || selector.type === 'CUSTOM_EMAILS') {
      const values = selector.type === 'SPECIFIC_STAFF' ? selector.staffIds : selector.emails;
      if (!Array.isArray(values) || values.length < 1 || values.length > MAX_DIRECT_RECIPIENTS || values.some((value) => typeof value !== 'string' || !value.trim())) {
        throw new AppError(`${field}[${index}] supera el límite o no contiene valores válidos`, 400, 'INVALID_RECIPIENTS');
      }
      const normalized = values.map((value) => String(value).trim());
      if (selector.type === 'CUSTOM_EMAILS' && normalized.some((email) => !EMAIL_RE.test(email))) throw new AppError('Uno de los emails personalizados no es válido', 400, 'INVALID_RECIPIENTS');
      return { type: selector.type, [selector.type === 'SPECIFIC_STAFF' ? 'staffIds' : 'emails']: [...new Set(normalized)] };
    }
    return { type: selector.type };
  });
};

const resolveRecipients = async (client, { organizationId, eventId, selectors }) => {
  const normalized = validateRecipients(selectors);
  const recipients = [];
  const add = (row) => {
    const email = String(row.email || '').trim().toLowerCase();
    if (!email || recipients.some((item) => item.email === email)) return;
    if (recipients.length >= MAX_RECIPIENT_FANOUT) throw new AppError('La automatización supera el máximo de destinatarios', 400, 'RECIPIENT_FANOUT_EXCEEDED');
    recipients.push({ email, userId: row.user_id || null, staffId: row.staff_id || null, displayName: row.display_name || null });
  };
  for (const selector of normalized) {
    if (selector.type === 'EVENT_ADMINS') {
      const result = await client.query("SELECT id AS user_id, email, full_name AS display_name, NULL::uuid AS staff_id FROM users WHERE organization_id = $1 AND status = 'active' AND role IN ('owner', 'admin') AND email IS NOT NULL", [organizationId]);
      result.rows.forEach(add);
    } else if (selector.type === 'EVENT_STAFF' || selector.type === 'EVENT_COORDINATORS') {
      const roleClause = selector.type === 'EVENT_COORDINATORS' ? "AND s.role = 'coordinator'" : '';
      const result = await client.query(`SELECT s.user_id, s.id AS staff_id, COALESCE(NULLIF(s.email, ''), u.email) AS email, s.full_name AS display_name FROM staff s LEFT JOIN users u ON u.id = s.user_id AND u.organization_id = s.organization_id WHERE s.organization_id = $1 AND s.event_id = $2 AND s.status = 'active' ${roleClause} AND COALESCE(NULLIF(s.email, ''), u.email) IS NOT NULL`, [organizationId, eventId]);
      result.rows.forEach(add);
    } else if (selector.type === 'SPECIFIC_STAFF') {
      const result = await client.query('SELECT s.user_id, s.id AS staff_id, COALESCE(NULLIF(s.email, \'\'), u.email) AS email, s.full_name AS display_name FROM staff s LEFT JOIN users u ON u.id = s.user_id AND u.organization_id = s.organization_id WHERE s.id = ANY($1::uuid[]) AND s.organization_id = $2 AND s.event_id = $3 AND s.status = \'active\'', [selector.staffIds, organizationId, eventId]);
      result.rows.forEach(add);
    } else if (selector.type === 'CUSTOM_EMAILS') selector.emails.forEach((email) => add({ email }));
  }
  return recipients;
};

module.exports = { MAX_DIRECT_RECIPIENTS, MAX_RECIPIENT_FANOUT, RECIPIENT_TYPES, validateRecipients, resolveRecipients };
