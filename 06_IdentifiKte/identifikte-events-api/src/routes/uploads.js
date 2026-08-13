const express = require('express');
const router = express.Router();
const StorageFactory = require('../services/storage/StorageFactory');
const { AppError } = require('../middleware/errorHandler');
const { verifyAccessToken } = require('../middleware/auth');
const { verifyAttendeeAccessToken } = require('../middleware/authAttendee');

router.get(/(.*)/, async (req, res, next) => {
  try {
    const filename = req.params[0].replace(/^\//, ''); // Remove leading slash if any
    
    if (!filename || filename.includes('..')) {
      throw new AppError('Archivo inválido', 400);
    }

    const isPublicLogoOrCover = filename.startsWith('logo-') || filename.startsWith('cover-') || filename.startsWith('public-');

    if (!isPublicLogoOrCover) {
      const authHeader = req.headers.authorization || (req.query.token ? `Bearer ${req.query.token}` : null);
      if (!authHeader) {
        return next(new AppError('No autorizado para acceder a este archivo', 401));
      }
      
      const token = authHeader.split(' ')[1];
      try {
        // Try admin token
        await verifyAccessToken(token);
      } catch (adminErr) {
        try {
          // Try attendee token
          await verifyAttendeeAccessToken(token);
        } catch (attendeeErr) {
          return next(new AppError('Token inválido o expirado', 401));
        }
      }
    }

    const storageProvider = StorageFactory.getInstance();
    const filePath = filename; // We will pass the full path without the /uploads prefix. Wait, StorageLocalAdapter getStream expects the key relative to uploads for S3 but for local it joins with baseDir.

    try {
      const stream = await storageProvider.getStream(filePath);
      
      // Determine content type based on extension
      const ext = filename.split('.').pop().toLowerCase();
      const mimeTypes = {
        'png': 'image/png',
        'jpg': 'image/jpeg',
        'jpeg': 'image/jpeg',
        'gif': 'image/gif',
        'webp': 'image/webp',
        'pdf': 'application/pdf',
      };
      
      const contentType = mimeTypes[ext] || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      
      // Enforce download for documents and non-public files
      if (!isPublicLogoOrCover || ['pdf', 'doc', 'docx', 'xls', 'xlsx'].includes(ext) || contentType === 'application/octet-stream') {
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      }
      
      // For S3 getObject, the stream is actually an SDK stream which can be piped
      // For local, it's an fs ReadStream
      stream.pipe(res);
    } catch (err) {
      if (err.name === 'NoSuchKey' || err.message === 'File not found') {
        throw new AppError('Archivo no encontrado', 404);
      }
      throw err;
    }

  } catch (error) {
    next(error);
  }
});

module.exports = router;
