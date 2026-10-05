const db = require('../config/database');

const CLASSIFICATIONS = Object.freeze({
  PUBLIC_ASSET: 'PUBLIC_ASSET',
  ORGANIZATION_PRIVATE: 'ORGANIZATION_PRIVATE',
  ATTENDEE_PRIVATE: 'ATTENDEE_PRIVATE',
  SENSITIVE_PRIVATE: 'SENSITIVE_PRIVATE',
});

const createStoredFile = async ({
  organizationId,
  eventId = null,
  registrationId = null,
  attendeeId = null,
  storageProvider,
  objectKey,
  classification = CLASSIFICATIONS.ORGANIZATION_PRIVATE,
  mimeType,
  sizeBytes,
  createdBy = null,
  client = null,
}) => {
  if (!organizationId || !storageProvider || !objectKey || !mimeType || !Number.isFinite(Number(sizeBytes))) {
    throw new Error('Stored file metadata is incomplete');
  }

  const query = client ? client.query.bind(client) : db.query.bind(db);
  const result = await query(
    `INSERT INTO stored_files
      (organization_id, event_id, registration_id, attendee_id, storage_provider, object_key, classification, mime_type, size_bytes, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (storage_provider, object_key) DO UPDATE SET
       organization_id = EXCLUDED.organization_id,
       event_id = COALESCE(EXCLUDED.event_id, stored_files.event_id),
       registration_id = COALESCE(EXCLUDED.registration_id, stored_files.registration_id),
       attendee_id = COALESCE(EXCLUDED.attendee_id, stored_files.attendee_id),
       classification = EXCLUDED.classification,
       mime_type = EXCLUDED.mime_type,
       size_bytes = EXCLUDED.size_bytes
     RETURNING *`,
    [organizationId, eventId, registrationId, attendeeId, storageProvider, objectKey, classification, mimeType, Number(sizeBytes), createdBy]
  );
  return result.rows[0];
};

module.exports = { CLASSIFICATIONS, createStoredFile };
