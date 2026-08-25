'use strict';

/**
 * BaseStorageAdapter — Abstract base class for all storage adapters.
 *
 * All adapters MUST implement the following interface:
 *
 *   upload(file, destinationPath)  → Promise<string>  (the stored key/path)
 *   getStream(key)                 → Promise<ReadableStream>
 *   getPublicUrl(key)              → string
 *   delete(key)                    → Promise<void>
 *   healthCheck()                  → Promise<boolean>
 *
 * The "key" is the canonical path inside the storage backend, e.g.
 * "uploads/file-1234.png". It never includes a leading slash.
 */
class BaseStorageAdapter {
  /**
   * Upload a file to the storage backend.
   *
   * @param {import('multer').File} file — multer file object (disk storage)
   * @param {string} key — destination path inside the storage backend
   *   e.g. "uploads/image.png"
   * @returns {Promise<string>} — the stored key (same as input key)
   */
  // eslint-disable-next-line no-unused-vars
  async upload(file, key) {
    throw new Error(`${this.constructor.name}.upload() is not implemented`);
  }

  /**
   * Upload a Buffer to the storage backend.
   *
   * @param {Buffer} buffer — the file content in memory
   * @param {string} key — destination path inside the storage backend
   * @param {string} mimetype — e.g. "image/png"
   * @returns {Promise<string>} — the stored key
   */
  // eslint-disable-next-line no-unused-vars
  async uploadBuffer(buffer, key, mimetype) {
    throw new Error(`${this.constructor.name}.uploadBuffer() is not implemented`);
  }

  /**
   * Open a readable stream to the stored object.
   *
   * @param {string} key — the key returned by upload()
   * @returns {Promise<NodeJS.ReadableStream>}
   */
  // eslint-disable-next-line no-unused-vars
  async getStream(key) {
    throw new Error(`${this.constructor.name}.getStream() is not implemented`);
  }

  /**
   * Return the canonical public URL for a stored key.
   * For cloud adapters this may be a CDN URL; for local it is a relative path.
   *
   * @param {string} key — the key returned by upload()
   * @returns {string}
   */
  // eslint-disable-next-line no-unused-vars
  getPublicUrl(key) {
    throw new Error(`${this.constructor.name}.getPublicUrl() is not implemented`);
  }

  /**
   * Return a short-lived private download URL when the provider supports it.
   * Providers without native signing return null and the API uses its local
   * authorization-signature fallback.
   */
  // eslint-disable-next-line no-unused-vars
  async getSignedUrl(key, { expiresIn } = {}) {
    return null;
  }

  /**
   * Permanently delete an object from the storage backend.
   *
   * @param {string} key
   * @returns {Promise<void>}
   */
  // eslint-disable-next-line no-unused-vars
  async delete(key) {
    throw new Error(`${this.constructor.name}.delete() is not implemented`);
  }

  /**
   * Verify that the adapter can reach the storage backend.
   * Used in health check endpoints and startup validation.
   *
   * @returns {Promise<boolean>}
   */
  async healthCheck() {
    throw new Error(`${this.constructor.name}.healthCheck() is not implemented`);
  }
}

module.exports = BaseStorageAdapter;
