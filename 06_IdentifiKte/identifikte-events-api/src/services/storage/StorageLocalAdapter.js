'use strict';

const fs = require('fs');
const path = require('path');
const BaseStorageAdapter = require('./BaseStorageAdapter');

/**
 * StorageLocalAdapter — stores files on the local filesystem.
 *
 * Activated by: STORAGE_PROVIDER=local
 *
 * Configuration:
 *   STORAGE_LOCAL_DIR  — absolute path to the upload directory.
 *                        Defaults to <cwd>/uploads
 *   PUBLIC_API_URL     — base URL used to build public file URLs.
 *                        Defaults to "" (relative URLs like "/uploads/file.png")
 *
 * Suitable for: local development, single-server deployments.
 * NOT suitable for: multi-replica deployments (files only exist on one node).
 */
class StorageLocalAdapter extends BaseStorageAdapter {
  /**
   * @param {Object} [config]
   * @param {string} [config.baseDir]   — absolute path for upload storage
   * @param {string} [config.publicUrl] — base URL prefix for public URLs
   */
  constructor(config = {}) {
    super();

    this.baseDir = config.baseDir
      || process.env.STORAGE_LOCAL_DIR
      || path.join(process.cwd(), 'uploads');

    this.publicUrl = (config.publicUrl || process.env.PUBLIC_API_URL || '').replace(/\/$/, '');

    // Ensure the directory exists at startup
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  /**
   * Copies the multer temp file into the local upload directory.
   *
   * @param {import('multer').File} file
   * @param {string} key — e.g. "uploads/image.png"
   * @returns {Promise<string>} — the stored key
   */
  async upload(file, key) {
    // key looks like "uploads/file-1234.png" — strip the leading segment
    // to get only the filename, then place inside this.baseDir.
    const filename = path.basename(key);
    const destPath = path.join(this.baseDir, filename);

    if (file.path !== destPath) {
      fs.copyFileSync(file.path, destPath, fs.constants.COPYFILE_EXCL);
    }

    return key;
  }

  /**
   * Writes a buffer directly into the local upload directory.
   *
   * @param {Buffer} buffer
   * @param {string} key
   * @param {string} mimetype
   * @returns {Promise<string>}
   */
  async uploadBuffer(buffer, key, _mimetype) {
    const filename = path.basename(key);
    // ensure subdirectories if key has them (e.g. qr-codes/123.png)
    const dirname = path.dirname(key);
    const destDir = path.join(this.baseDir, dirname);
    
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }

    const destPath = path.join(destDir, filename);
    await fs.promises.writeFile(destPath, buffer);

    return key;
  }

  /**
   * @param {string} key — e.g. "uploads/image.png"
   * @returns {Promise<fs.ReadStream>}
   */
  async getStream(key) {
    // Strip 'uploads/' prefix if present because baseDir is already the uploads directory
    const cleanKey = key.startsWith('uploads/') ? key.replace('uploads/', '') : key;
    const absolutePath = path.join(this.baseDir, cleanKey);

    if (!fs.existsSync(absolutePath)) {
      const err = new Error('File not found');
      err.name = 'NoSuchKey';
      throw err;
    }

    return fs.createReadStream(absolutePath);
  }

  /**
   * Returns a relative URL path ("/uploads/<filename>") or an absolute URL
   * if PUBLIC_API_URL is configured.
   *
   * @param {string} key — e.g. "uploads/image.png"
   * @returns {string}
   */
  getPublicUrl(key) {
    const cleanKey = key.startsWith('uploads/') ? key.replace('uploads/', '') : key;
    const relativePath = `/uploads/${cleanKey}`;
    return this.publicUrl ? `${this.publicUrl}${relativePath}` : relativePath;
  }

  /**
   * @param {string} key — e.g. "uploads/image.png"
   * @returns {Promise<void>}
   */
  async delete(key) {
    const cleanKey = key.startsWith('uploads/') ? key.replace('uploads/', '') : key;
    const absolutePath = path.join(this.baseDir, cleanKey);

    if (fs.existsSync(absolutePath)) {
      fs.unlinkSync(absolutePath);
    }
  }

  /**
   * Health check: verify the upload directory exists and is writable.
   * @returns {Promise<boolean>}
   */
  async healthCheck() {
    try {
      fs.accessSync(this.baseDir, fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }
}

module.exports = StorageLocalAdapter;
