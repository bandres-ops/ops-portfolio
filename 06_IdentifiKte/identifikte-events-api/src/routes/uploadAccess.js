const express = require('express');
const { AppError } = require('../middleware/errorHandler');
const { getPrivateFileTtlSeconds, normalizeUploadKey, canAccessUpload, createSignedUploadToken } = require('../services/uploadAccessService');
const StorageFactory = require('../services/storage/StorageFactory');

const router = express.Router();

router.get('/access', async (req, res, next) => {
  try {
    const key = normalizeUploadKey(req.query.key);
    if (!key) throw new AppError('Archivo invalido', 400, 'INVALID_UPLOAD_KEY');
    if (!await canAccessUpload(key, req.user)) throw new AppError('No autorizado para acceder a este archivo', 403, 'UPLOAD_FORBIDDEN');
    const expiresIn = getPrivateFileTtlSeconds();
    const storage = StorageFactory.getInstance();
    const providerUrl = typeof storage.getSignedUrl === 'function'
      ? await storage.getSignedUrl(key, { expiresIn })
      : null;
    const token = providerUrl ? null : createSignedUploadToken({
      key,
      organizationId: req.user.organizationId || 'global',
      ttlSeconds: expiresIn,
    });
    const url = providerUrl || `${req.protocol}://${req.get('host')}/uploads/${key}?signature=${encodeURIComponent(token)}`;
    return res.json({ success: true, data: { url, expiresIn } });
  } catch (error) { return next(error); }
});

module.exports = router;
