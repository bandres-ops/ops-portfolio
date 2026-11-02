const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sharp = require('sharp');
const StorageFactory = require('../services/storage/StorageFactory');
const { AppError } = require('./errorHandler');

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 40_000_000;
const MAX_IMAGE_PAGES = 100;
const tempRoot = path.resolve(process.env.STORAGE_LOCAL_DIR || path.join(process.cwd(), 'uploads'), '.upload-tmp');
fs.mkdirSync(tempRoot, { recursive: true });

const TYPE_BY_MIME = Object.freeze({
  'image/jpeg': { extensions: ['.jpg', '.jpeg'], format: 'jpeg' },
  'image/png': { extensions: ['.png'], format: 'png' },
  'image/gif': { extensions: ['.gif'], format: 'gif' },
  'image/webp': { extensions: ['.webp'], format: 'webp' },
  'image/heic': { extensions: ['.heic'], format: 'heif' },
  'image/avif': { extensions: ['.avif'], format: 'heif' },
  'application/pdf': { extensions: ['.pdf'], format: 'pdf' },
});

const fail = (message = 'El contenido del archivo no coincide con su tipo declarado.') => {
  throw new AppError(message, 400, 'INVALID_FILE_CONTENT');
};

// Structural checks only: this rejects truncated/obviously malformed PDFs; it is not a PDF sandbox.
const validatePdfStructure = (buffer) => {
  const text = buffer.toString('latin1');
  if (!/^%PDF-\d\.\d(?:\r?\n|\s)/.test(text.slice(0, 16))) fail();
  const eof = text.lastIndexOf('%%EOF');
  const startXref = text.lastIndexOf('startxref', eof);
  if (eof < 0 || startXref < 0 || text.slice(eof + 5).trim() !== '') fail();
  const match = text.slice(startXref, eof).match(/startxref\s+(\d+)\s*$/);
  if (!match) fail();
  const offset = Number(match[1]);
  if (!Number.isSafeInteger(offset) || offset < 8 || offset >= startXref) fail();
  const xref = text.slice(offset, Math.min(startXref, offset + 32));
  if (!/^xref(?:\s|$)/.test(xref) && !/^\d+\s+\d+\s+obj\b/.test(xref)) fail();
  if (!/\/Root\s+\d+\s+\d+\s+R\b/.test(text.slice(Math.max(0, offset - 2048), eof))) fail();
  if (!/\/Type\s*\/Catalog\b/.test(text.slice(0, eof))) fail();
};

const validateImage = async (buffer, expectedFormat) => {
  if (expectedFormat === 'heif') {
    const ftypOffset = buffer.indexOf(Buffer.from('ftyp'));
    if (ftypOffset < 4 || ftypOffset > 16) fail();
    const brands = buffer.subarray(ftypOffset + 4, Math.min(buffer.length, ftypOffset + 64)).toString('ascii');
    if (!/(?:heic|heix|hevc|hevx|avif|avis)/.test(brands)) fail();
  }
  let image;
  try {
    image = sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS, animated: true, failOn: 'warning' });
    const metadata = await image.metadata();
    if (metadata.format !== expectedFormat || !metadata.width || !metadata.height) fail();
    const pages = metadata.pages || 1;
    const pageHeight = metadata.pageHeight || metadata.height;
    if (pages > MAX_IMAGE_PAGES || metadata.width * pageHeight > MAX_IMAGE_PIXELS || metadata.width * pageHeight * pages > MAX_IMAGE_PIXELS) fail();
    // Decode each frame/page to ensure the file is parseable beyond its header/metadata.
    for (let page = 0; page < pages; page += 1) {
      await sharp(buffer, { page, limitInputPixels: MAX_IMAGE_PIXELS, failOn: 'warning' }).raw().toBuffer();
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    fail();
  }
};

const validateUploadContent = async (file) => {
  if (!file || !file.path) fail('No se ha subido ningún archivo.');
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_UPLOAD_BYTES) fail();
  const type = TYPE_BY_MIME[String(file.mimetype || '').toLowerCase()];
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!type || !type.extensions.includes(ext)) fail();
  const buffer = await fs.promises.readFile(file.path);
  if (buffer.length !== file.size) fail();
  if (type.format === 'pdf') return validatePdfStructure(buffer);
  return validateImage(buffer, type.format);
};

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const type = TYPE_BY_MIME[String(file.mimetype || '').toLowerCase()];
  if (type && type.extensions.includes(ext)) cb(null, true);
  else cb(new AppError('Tipo de archivo no permitido. Solo se aceptan imágenes y PDF.', 400, 'INVALID_FILE_TYPE'), false);
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, tempRoot),
  filename: (_req, file, cb) => cb(null, `${file.fieldname}-${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
});

const unlinkTemp = async (file) => {
  if (file?.path) await fs.promises.unlink(file.path).catch((error) => { if (error.code !== 'ENOENT') throw error; });
};

const createContentValidationMiddleware = ({ imageOnly = false } = {}) => async (req, _res, next) => {
  if (!req.file) return next();
  try {
    if (imageOnly && !String(req.file.mimetype || '').startsWith('image/')) {
      throw new AppError('Solo se aceptan imágenes para este logotipo.', 400, 'INVALID_FILE_TYPE');
    }
    await validateUploadContent(req.file);
    return next();
  } catch (error) {
    try { await unlinkTemp(req.file); } catch { /* preserve validation error */ }
    return next(error);
  }
};
const validateMagicBytes = createContentValidationMiddleware();
const validateImageUpload = createContentValidationMiddleware({ imageOnly: true });

const uploadMiddleware = multer({ storage, limits: { fileSize: MAX_UPLOAD_BYTES }, fileFilter });

const cleanupUploadedFile = async (req) => {
  if (req.file?.storageCreated && req.file.storageKey) {
    try { await StorageFactory.getInstance().delete(req.file.storageKey); } catch { /* best-effort cleanup; preserve request error */ }
    req.file.storageCreated = false;
  }
  try { await unlinkTemp(req.file); } catch { /* best-effort cleanup */ }
};

const uploadToCloud = async (req, res, next) => {
  if (!req.file) return next();
  try {
    const storageProvider = StorageFactory.getInstance();
    const key = `uploads/${req.file.filename}`;
    const storedKey = await storageProvider.upload(req.file, key);
    req.file.storageKey = storedKey;
    req.file.storageCreated = true;
    req.file.storageProvider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
    req.file.storagePersisted = false;
    // Each storage adapter owns the public URL shape. Building it here duplicated the
    // `uploads/` prefix for local storage and bypassed configured CDN URLs for R2/S3.
    req.file.publicUrl = typeof storageProvider.getPublicUrl === 'function'
      ? storageProvider.getPublicUrl(storedKey)
      : `${(process.env.PUBLIC_API_URL || '').replace(/\/$/, '')}/uploads/${storedKey.replace(/^uploads\//, '')}`;
    await unlinkTemp(req.file);
    const rollback = () => { if (!req.file.storagePersisted) void cleanupUploadedFile(req); };
    res.once('finish', rollback);
    res.once('close', rollback);
    return next();
  } catch (error) {
    await cleanupUploadedFile(req);
    return next(error);
  }
};

module.exports = { uploadMiddleware, validateMagicBytes, validateImageUpload, uploadToCloud, validateUploadContent, MAX_UPLOAD_BYTES, TYPE_BY_MIME };

