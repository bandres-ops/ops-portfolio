const express = require('express');
const router = express.Router();
const StorageFactory = require('../services/storage/StorageFactory');
const { AppError } = require('../middleware/errorHandler');

router.get('/:filename', async (req, res, next) => {
  try {
    const { filename } = req.params;
    
    if (!filename || filename.includes('/') || filename.includes('..')) {
      throw new AppError('Archivo inválido', 400);
    }

    const storageProvider = StorageFactory.getInstance();
    const filePath = `uploads/${filename}`;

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
