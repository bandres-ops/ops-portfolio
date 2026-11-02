const express = require('express');
const router = express.Router();
const StorageFactory = require('../services/storage/StorageFactory');
const { AppError } = require('../middleware/errorHandler');
const { verifyAccessToken } = require('../middleware/auth');
const { normalizeUploadKey, resolvePublicBrandingUploadKey, verifySignedUploadToken, canAccessUpload } = require('../services/uploadAccessService');

router.get(/(.*)/, async (req, res, next) => {
  try {
    const filename = normalizeUploadKey(req.params[0]);
    if (!filename) throw new AppError('Archivo invalido', 400, 'INVALID_UPLOAD_KEY');
    // Public access is granted only when DB metadata/legacy branding
    // references classify this object as PUBLIC_ASSET. A filename prefix is
    // never an authorization decision.
    const publicStorageKey = await resolvePublicBrandingUploadKey(filename);
    const isPublicLogoOrCover = Boolean(publicStorageKey);

    if (!isPublicLogoOrCover) {
      if (req.query.token) return next(new AppError('La autenticacion por query string no esta permitida', 401, 'QUERY_TOKEN_NOT_ALLOWED'));
      const signedAccess = verifySignedUploadToken(req.query.signature, { key: filename });
      if (signedAccess.valid) {
        const allowed = await canAccessUpload(filename, { role: 'signed-upload', organizationId: signedAccess.organizationId });
        if (!allowed) return next(new AppError('No autorizado para acceder a este archivo', 403, 'UPLOAD_FORBIDDEN'));
      } else {
        const authHeader = req.headers.authorization;
        if (!authHeader || !/^Bearer\s+[^\s]+$/i.test(authHeader)) return next(new AppError('No autorizado para acceder a este archivo', 401, 'AUTH_REQUIRED'));
        let user;
        try { user = await verifyAccessToken(authHeader.split(/\s+/)[1]); } catch { return next(new AppError('Token invalido o expirado', 401, 'INVALID_TOKEN')); }
        if (!await canAccessUpload(filename, user)) return next(new AppError('No autorizado para acceder a este archivo', 403, 'UPLOAD_FORBIDDEN'));
      }
    }

    const storageProvider = StorageFactory.getInstance();
    const stream = await storageProvider.getStream(publicStorageKey || filename);
    const ext = filename.split('.').pop().toLowerCase();
    const mimeTypes = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', avif: 'image/avif', pdf: 'application/pdf' };
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!isPublicLogoOrCover || ['pdf', 'doc', 'docx', 'xls', 'xlsx'].includes(ext) || contentType === 'application/octet-stream') {
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    }
    stream.pipe(res);
  } catch (error) {
    if (error.name === 'NoSuchKey' || error.message === 'File not found') return next(new AppError('Archivo no encontrado', 404));
    return next(error);
  }
});

module.exports = router;

