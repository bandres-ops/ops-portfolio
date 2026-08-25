const multer = require('multer');
const path = require('path');
const fs = require('fs');
const StorageFactory = require('../services/storage/StorageFactory');
const { AppError } = require('./errorHandler');

const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const crypto = require('crypto');

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    // SECURITY FIX: Cryptographically secure random filenames instead of predictable Math.random()
    const uniqueSuffix = crypto.randomBytes(16).toString('hex');
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  },
});

// SVG removed: can contain embedded JavaScript (<script>, event handlers)
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/heic',
  'application/pdf',
];

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.pdf'];

// Magic byte signatures for file type verification
const MAGIC_BYTES = {
  'image/jpeg': [Buffer.from([0xFF, 0xD8, 0xFF])],
  'image/png': [Buffer.from([0x89, 0x50, 0x4E, 0x47])],
  'image/gif': [Buffer.from('GIF87a'), Buffer.from('GIF89a')],
  'image/webp': [Buffer.from('RIFF')], // RIFF....WEBP
  'image/heic': [
    // HEIC files typically have ftypheic or ftypmif1 at offset 4
    Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]), // ftypheic
    Buffer.from([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]), // ftypheic (32 byte header)
    Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6D, 0x69, 0x66, 0x31]), // ftypmif1
    Buffer.from([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x6D, 0x69, 0x66, 0x31]), // ftypmif1
    Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x78]), // ftypheix
  ],
  'application/pdf': [Buffer.from('%PDF')],
};

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mimeOk = ALLOWED_MIME_TYPES.includes(file.mimetype);
  const extOk = ALLOWED_EXTENSIONS.includes(ext);

  if (mimeOk && extOk) {
    cb(null, true);
  } else {
    cb(new AppError('Tipo de archivo no permitido. Solo se aceptan: imágenes (JPG, PNG, GIF, WebP, HEIC) y PDF.', 400, 'INVALID_FILE_TYPE'), false);
  }
};

/**
 * Validates uploaded file's actual content against known magic byte signatures.
 * Must be used AFTER multer has written the file to disk.
 */
const validateMagicBytes = (req, res, next) => {
  if (!req.file) return next();

  const filePath = req.file.path;
  const declaredMime = req.file.mimetype;
  const signatures = MAGIC_BYTES[declaredMime];

  if (!signatures) {
    // No magic bytes check available for this type — allow (already passed mime+ext)
    return next();
  }

  let fd = fs.openSync(filePath, 'r');
  try {
    const maxLen = Math.max(...signatures.map((s) => s.length));
    const header = Buffer.alloc(maxLen);
    fs.readSync(fd, header, 0, maxLen, 0);

    const match = signatures.some((sig) => header.subarray(0, sig.length).equals(sig));
    if (!match) {
      fs.closeSync(fd);
      fd = null;
      // Delete the fraudulent file immediately
      fs.unlinkSync(filePath);
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_FILE_CONTENT',
          message: 'El contenido del archivo no coincide con su tipo declarado.',
        },
      });
    }

    next();
  } finally {
    if (fd !== null) {
      fs.closeSync(fd);
    }
  }
};

const uploadMiddleware = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter,
});

/**
 * Middleware para subir al proveedor Cloud después de validar.
 */
const uploadToCloud = async (req, res, next) => {
  if (!req.file) return next();

  try {
    const storageProvider = StorageFactory.getInstance();
    // Canonical key inside the storage backend (never changes regardless of provider)
    const key = `uploads/${req.file.filename}`;

    // Upload to cloud (or copy locally for local adapter)
    const storedKey = await storageProvider.upload(req.file, key);

    // Route every uploaded object through the API. Storage-provider public URLs
    // would bypass the authorization and tenant checks in /uploads.
    req.file.storageKey = storedKey;
    req.file.storageProvider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
    const apiBaseUrl = (process.env.PUBLIC_API_URL || '').replace(/\/$/, '');
    req.file.publicUrl = `${apiBaseUrl}/uploads/${storedKey}`;

    // Remove the multer temp file after the upload succeeds, unless it's LocalStorage which uses the same path
    if (storageProvider.constructor.name !== 'StorageLocalAdapter' && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    next();
  } catch (error) {
    // Clean up temp file on failure
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    return res.status(500).json({
      success: false,
      error: {
        code: 'UPLOAD_FAILED',
        message: 'No se pudo subir el archivo al almacenamiento.',
      },
    });
  }
};

module.exports = {
  uploadMiddleware,
  validateMagicBytes,
  uploadToCloud,
};
