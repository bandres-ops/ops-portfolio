const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { hasPermission } = require('../middleware/auth');

const ALLOWED_MIMES = Object.freeze(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const MAX_FILES_PER_INCIDENT = 10;
const MAX_NAME_LENGTH = 255;
const isAllowedEvidenceMime = (mimeType) => ALLOWED_MIMES.includes(String(mimeType || '').toLowerCase());

const getIncident = async (client, organizationId, eventId, incidentId, lock = false) => {
  const result = await client.query(`SELECT id, status, created_by, assigned_staff_id FROM incidents WHERE id = $1 AND organization_id = $2 AND event_id = $3 ${lock ? 'FOR UPDATE' : ''} LIMIT 1`, [incidentId, organizationId, eventId]);
  if (!result.rows[0]) throw new AppError('Incidente no encontrado.', 404, 'NOT_FOUND');
  return result.rows[0];
};

const assertStaffEvidenceAccess = (incident, { actorScope, actorId, actorStaffId, permissions, write = false }) => {
  if (actorScope !== 'staff') return;
  if (!hasPermission(permissions, 'incident.view') || (write && !hasPermission(permissions, 'incident.update_own'))) {
    throw new AppError('No tenes permisos para esta evidencia.', 403, 'FORBIDDEN');
  }
  const isOwner = String(incident.created_by) === String(actorId);
  const isAssigned = incident.assigned_staff_id && String(incident.assigned_staff_id) === String(actorStaffId);
  if (!isOwner && !isAssigned) throw new AppError('No tenes acceso a la evidencia de este incidente.', 403, 'FORBIDDEN');
};

const serialize = (row) => ({
  id: row.id,
  originalName: row.original_name,
  mimeType: row.mime_type,
  sizeBytes: Number(row.size_bytes),
  createdAt: row.created_at,
  uploadedBy: row.uploaded_by_name ? { id: row.uploaded_by, name: row.uploaded_by_name } : null,
  fileId: row.file_id,
});

const listEvidence = ({ organizationId, eventId, incidentId, actorScope, actorId, actorStaffId, permissions }) => db.withTenantTransaction(organizationId, async (client) => {
  const incident = await getIncident(client, organizationId, eventId, incidentId);
  assertStaffEvidenceAccess(incident, { actorScope, actorId, actorStaffId, permissions });
  const result = await client.query(`
    SELECT ie.id, ie.file_id, ie.original_name, ie.uploaded_by, ie.created_at,
           sf.mime_type, sf.size_bytes, u.full_name AS uploaded_by_name
      FROM incident_evidence ie
      JOIN stored_files sf ON sf.id = ie.file_id AND sf.organization_id = ie.organization_id
      LEFT JOIN users u ON u.id = ie.uploaded_by AND u.organization_id = ie.organization_id
     WHERE ie.organization_id = $1 AND ie.event_id = $2 AND ie.incident_id = $3
     ORDER BY ie.created_at DESC`, [organizationId, eventId, incidentId]);
  return { items: result.rows.map(serialize) };
});

const addEvidence = ({ organizationId, eventId, incidentId, actorId, actorScope, actorStaffId, permissions, file }) => db.withTenantTransaction(organizationId, async (client) => {
  const incident = await getIncident(client, organizationId, eventId, incidentId, true);
  assertStaffEvidenceAccess(incident, { actorScope, actorId, actorStaffId, permissions, write: true });
  if (['RESOLVED', 'CANCELLED'].includes(incident.status)) throw new AppError('No se puede agregar evidencia a un incidente cerrado.', 409, 'INCIDENT_CLOSED');
  if (!file?.storageKey || !file?.storageProvider) throw new AppError('El archivo no está disponible.', 400, 'UPLOAD_NOT_READY');
  if (!isAllowedEvidenceMime(file.mimetype)) throw new AppError('Este tipo de archivo no está permitido para evidencia.', 400, 'INVALID_EVIDENCE_TYPE');
  const count = await client.query('SELECT COUNT(*)::int AS count FROM incident_evidence WHERE organization_id = $1 AND event_id = $2 AND incident_id = $3', [organizationId, eventId, incidentId]);
  if (count.rows[0].count >= MAX_FILES_PER_INCIDENT) throw new AppError(`Un incidente puede tener hasta ${MAX_FILES_PER_INCIDENT} evidencias.`, 400, 'EVIDENCE_LIMIT_REACHED');
  const stored = await client.query(`
    INSERT INTO stored_files (organization_id, event_id, storage_provider, object_key, classification, mime_type, size_bytes, created_by)
    VALUES ($1, $2, $3, $4, 'SENSITIVE_PRIVATE', $5, $6, $7)
    ON CONFLICT (storage_provider, object_key) DO NOTHING
    RETURNING id`, [organizationId, eventId, file.storageProvider, file.storageKey, file.mimetype, Number(file.size), actorId]);
  let fileId = stored.rows[0]?.id;
  const createdFile = Boolean(fileId);
  if (!fileId) {
    const existing = await client.query('SELECT id, organization_id, event_id FROM stored_files WHERE storage_provider = $1 AND object_key = $2 LIMIT 1', [file.storageProvider, file.storageKey]);
    if (!existing.rows[0] || String(existing.rows[0].organization_id) !== String(organizationId) || String(existing.rows[0].event_id) !== String(eventId)) throw new AppError('El archivo no pertenece a esta organización o evento.', 409, 'FILE_OWNERSHIP_CONFLICT');
    fileId = existing.rows[0].id;
  }
  const originalName = String(file.originalname || 'evidencia').trim().replace(/[\r\n"<>]/g, '_').slice(0, MAX_NAME_LENGTH) || 'evidencia';
  try {
    const attached = await client.query('INSERT INTO incident_evidence (organization_id, event_id, incident_id, file_id, original_name, uploaded_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id', [organizationId, eventId, incidentId, fileId, originalName, actorId]);
    file.evidenceId = attached.rows[0].id;
  } catch (error) {
    if (error.code === '23505') throw new AppError('Esta evidencia ya está asociada al incidente.', 409, 'EVIDENCE_ALREADY_ATTACHED');
    throw error;
  }
  await client.query(`INSERT INTO operational_events (organization_id, event_id, type, source_entity_id, occurrence_key, occurred_at, metadata) VALUES ($1, $2, 'INCIDENT_EVIDENCE_ADDED', $3, $4, NOW(), $5::jsonb) ON CONFLICT (organization_id, occurrence_key) DO NOTHING`, [organizationId, eventId, incidentId, `incident:${incidentId}:evidence:${fileId}`, JSON.stringify({ incidentId })]);
  const result = await client.query(`SELECT ie.id, ie.file_id, ie.original_name, ie.uploaded_by, ie.created_at, sf.mime_type, sf.size_bytes, u.full_name AS uploaded_by_name FROM incident_evidence ie JOIN stored_files sf ON sf.id = ie.file_id LEFT JOIN users u ON u.id = ie.uploaded_by AND u.organization_id = ie.organization_id WHERE ie.id = $1 AND ie.organization_id = $2`, [file.evidenceId, organizationId]);
  return { evidence: serialize(result.rows[0]), objectKey: file.storageKey, createdFile };
});

const removeEvidence = ({ organizationId, eventId, incidentId, evidenceId, actorId }) => db.withTenantTransaction(organizationId, async (client) => {
  const incident = await getIncident(client, organizationId, eventId, incidentId, true);
  if (['RESOLVED', 'CANCELLED'].includes(incident.status)) throw new AppError('No se puede modificar evidencia de un incidente cerrado.', 409, 'INCIDENT_CLOSED');
  const result = await client.query('SELECT id, file_id FROM incident_evidence WHERE id = $1 AND organization_id = $2 AND event_id = $3 AND incident_id = $4 FOR UPDATE', [evidenceId, organizationId, eventId, incidentId]);
  if (!result.rows[0]) throw new AppError('Evidencia no encontrada.', 404, 'NOT_FOUND');
  const file = await client.query('SELECT object_key, registration_id, attendee_id FROM stored_files WHERE id = $1 AND organization_id = $2 FOR UPDATE', [result.rows[0].file_id, organizationId]);
  await client.query('DELETE FROM incident_evidence WHERE id = $1 AND organization_id = $2', [evidenceId, organizationId]);
  await client.query('DELETE FROM stored_files sf WHERE sf.id = $1 AND sf.organization_id = $2 AND sf.registration_id IS NULL AND sf.attendee_id IS NULL AND NOT EXISTS (SELECT 1 FROM incident_evidence ie WHERE ie.file_id = sf.id)', [result.rows[0].file_id, organizationId]);
  await client.query(`INSERT INTO operational_events (organization_id, event_id, type, source_entity_id, occurrence_key, occurred_at, metadata) VALUES ($1, $2, 'INCIDENT_EVIDENCE_REMOVED', $3, $4, NOW(), $5::jsonb) ON CONFLICT (organization_id, occurrence_key) DO NOTHING`, [organizationId, eventId, incidentId, `incident:${incidentId}:evidence-removed:${evidenceId}`, JSON.stringify({ incidentId })]);
  return { objectKey: file.rows[0]?.object_key || null };
});

const getEvidenceObject = ({ organizationId, eventId, incidentId, evidenceId, actorScope, actorId, actorStaffId, permissions }) => db.withTenantTransaction(organizationId, async (client) => {
  const incident = await getIncident(client, organizationId, eventId, incidentId);
  assertStaffEvidenceAccess(incident, { actorScope, actorId, actorStaffId, permissions });
  const result = await client.query(`SELECT sf.object_key, sf.mime_type FROM incident_evidence ie JOIN stored_files sf ON sf.id = ie.file_id AND sf.organization_id = ie.organization_id WHERE ie.id = $1 AND ie.organization_id = $2 AND ie.event_id = $3 AND ie.incident_id = $4 LIMIT 1`, [evidenceId, organizationId, eventId, incidentId]);
  if (!result.rows[0]) throw new AppError('Evidencia no encontrada.', 404, 'NOT_FOUND');
  return result.rows[0];
});

module.exports = { ALLOWED_MIMES, MAX_FILES_PER_INCIDENT, isAllowedEvidenceMime, listEvidence, addEvidence, removeEvidence, getEvidenceObject };
