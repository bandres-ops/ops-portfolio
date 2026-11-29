const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');
const repository = require('../../repositories/commissionPaymentRepository');
const { inAccount } = require('./commissionPaymentService');
const StorageFactory = require('../storage/StorageFactory');
const { createSignedUploadToken, getPrivateFileTtlSeconds } = require('../uploadAccessService');
const ALLOWED_MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

const attach = ({ organizationId, id, actor, file }) => inAccount(organizationId, actor, async (client) => {
  const payment = await repository.paymentById(client, organizationId, id);
  if (payment.status !== 'reported' || payment.receipt_file_id) {
    throw new AppError('El comprobante ya existe o el pago dejó de estar pendiente.', 409, 'COMMISSION_RECEIPT_LOCKED');
  }
  if (!file?.storageKey || !file.storageProvider || !ALLOWED_MIMES.includes(file.mimetype)) {
    throw new AppError('Adjuntá un comprobante PDF, JPG, PNG o WebP.', 400, 'COMMISSION_RECEIPT_INVALID');
  }
  const stored = await client.query(`INSERT INTO stored_files
    (organization_id,storage_provider,object_key,classification,mime_type,size_bytes,created_by)
    VALUES($1,$2,$3,'SENSITIVE_PRIVATE',$4,$5,$6) RETURNING id`,
  [organizationId, file.storageProvider, file.storageKey, file.mimetype, file.size, actor.id]);
  const name = String(file.originalname || 'comprobante').replace(/[\r\n"<>]/g, '_').slice(0, 255);
  await client.query('UPDATE organization_commission_payments SET receipt_file_id=$3,receipt_name=$4,updated_at=NOW() WHERE id=$1 AND organization_id=$2',
    [id, organizationId, stored.rows[0].id, name]);
  await repository.history(client, organizationId, id, actor, 'receipt_attached', { fileId: stored.rows[0].id });
  return { attached: true };
});
const access = (organizationId, id) => db.withTenantTransaction(organizationId, async (client) => {
  const { rows } = await client.query(`SELECT sf.object_key,sf.mime_type FROM organization_commission_payments p
    JOIN stored_files sf ON sf.id=p.receipt_file_id AND sf.organization_id=p.organization_id
    WHERE p.id=$1 AND p.organization_id=$2`, [id, organizationId]);
  if (!rows[0]) throw new AppError('Comprobante no encontrado.', 404, 'COMMISSION_RECEIPT_NOT_FOUND');
  const expiresIn = getPrivateFileTtlSeconds();
  const storage = StorageFactory.getInstance();
  const signed = await storage.getSignedUrl(rows[0].object_key, { expiresIn });
  const token = signed ? null : createSignedUploadToken({ key: rows[0].object_key, organizationId, ttlSeconds: expiresIn });
  return { providerUrl: signed, key: rows[0].object_key, token, expiresIn, mimeType: rows[0].mime_type };
});
// A disconnected upload response must not delete proof that committed successfully.
// If the database cannot confirm absence, retain the private object for recovery.
const discardUnattached = async (organizationId, file) => {
  if (!file?.storageKey) return;
  try {
    const found = await db.withTenantTransaction(organizationId, client => client.query(
      'SELECT id FROM stored_files WHERE organization_id=$1 AND storage_provider=$2 AND object_key=$3',
      [organizationId, file.storageProvider, file.storageKey]));
    if (found.rows.length === 0) {
      await StorageFactory.getInstance().delete(file.storageKey);
      file.storageCreated = false;
    }
  } catch { /* Keep private proof when commit/cleanup outcome is uncertain. */ }
};
module.exports = { attach, access, discardUnattached };
