'use strict';

const StorageLocalAdapter = require('./StorageLocalAdapter');
const StorageS3Adapter    = require('./StorageS3Adapter');
const StorageR2Adapter    = require('./StorageR2Adapter');

/**
 * StorageFactory — singleton that resolves the correct adapter from env vars.
 *
 * The active adapter is chosen exclusively by the STORAGE_PROVIDER variable:
 *
 *   STORAGE_PROVIDER=local    → StorageLocalAdapter  (default)
 *   STORAGE_PROVIDER=s3       → StorageS3Adapter
 *   STORAGE_PROVIDER=r2       → StorageR2Adapter
 *
 * All adapters implement BaseStorageAdapter:
 *   upload(file, key)   → Promise<string>
 *   getStream(key)      → Promise<ReadableStream>
 *   getPublicUrl(key)   → string
 *   delete(key)         → Promise<void>
 *   healthCheck()       → Promise<boolean>
 *
 * Switching providers requires only a variable change — no code changes.
 *
 * @see docs/STORAGE_ARCHITECTURE.md
 */
class StorageFactory {
  /** @type {import('./BaseStorageAdapter')|null} */
  static _instance = null;

  /**
   * Returns the singleton storage adapter.
   * Instantiated lazily on first call.
   *
   * @returns {import('./BaseStorageAdapter')}
   */
  static getInstance() {
    if (!StorageFactory._instance) {
      StorageFactory._instance = StorageFactory._create();
    }
    return StorageFactory._instance;
  }

  /**
   * Replace the singleton (useful in tests to inject a mock adapter).
   *
   * @param {import('./BaseStorageAdapter')} adapter
   */
  static setInstance(adapter) {
    StorageFactory._instance = adapter;
  }

  /**
   * Destroy the singleton (useful in tests to reset state between runs).
   */
  static reset() {
    StorageFactory._instance = null;
  }

  // ---------------------------------------------------------------------------
  // Private
  // ---------------------------------------------------------------------------

  static resolveProvider(env = process.env) {
    let provider = (env.STORAGE_PROVIDER || '').toLowerCase().trim();
    if (!provider) {
      if (env.STORAGE_ENDPOINT?.includes('r2') || env.S3_ENDPOINT?.includes('r2')) {
        provider = 'r2';
      } else if (env.STORAGE_BUCKET || env.S3_BUCKET) {
        provider = 'r2'; // Assuming R2 since they have Cloudflare keys
      } else {
        provider = 'local';
      }
    }

    return provider;
  }

  static _create() {
    const provider = StorageFactory.resolveProvider();

    switch (provider) {
      case 'local':
        return new StorageLocalAdapter({
          baseDir:   process.env.STORAGE_LOCAL_DIR || undefined,
          publicUrl: process.env.PUBLIC_API_URL    || undefined,
        });

      case 's3':
        return new StorageS3Adapter({
          bucket:          process.env.STORAGE_BUCKET || process.env.S3_BUCKET,
          region:          process.env.STORAGE_REGION || process.env.S3_REGION,
          accessKeyId:     process.env.STORAGE_ACCESS_KEY || process.env.S3_ACCESS_KEY_ID,
          secretAccessKey: process.env.STORAGE_SECRET_KEY || process.env.S3_SECRET_ACCESS_KEY,
          endpoint:        process.env.STORAGE_ENDPOINT || process.env.S3_ENDPOINT || undefined,
          publicUrl:       process.env.STORAGE_PUBLIC_URL || process.env.S3_PUBLIC_URL || undefined,
        });

      case 'r2':
        return new StorageR2Adapter({
          bucket:          process.env.STORAGE_BUCKET || process.env.S3_BUCKET,
          endpoint:        process.env.STORAGE_ENDPOINT || process.env.S3_ENDPOINT,
          accessKeyId:     process.env.STORAGE_ACCESS_KEY || process.env.S3_ACCESS_KEY_ID,
          secretAccessKey: process.env.STORAGE_SECRET_KEY || process.env.S3_SECRET_ACCESS_KEY,
          region:          process.env.STORAGE_REGION     || 'auto',
          publicUrl:       process.env.STORAGE_PUBLIC_URL || process.env.S3_PUBLIC_URL || undefined,
        });

      default:
        throw new Error(
          `StorageFactory: unknown STORAGE_PROVIDER="${provider}". ` +
          `Valid values are: local, s3, r2.`
        );
    }
  }

  /**
   * Read a required environment variable and throw a clear error when missing.
   *
   * @param {string} envKey
   * @param {string} provider — label for the error message
   * @returns {string}
   */
  static _require(envKey, provider) {
    const value = process.env[envKey];
    if (!value) {
      throw new Error(
        `StorageFactory: ${envKey} is required when STORAGE_PROVIDER=${provider}. ` +
        `Set it in your environment variables.`
      );
    }
    return value;
  }
}

// ---------------------------------------------------------------------------
// Backward-compatible aliases for code that imported the old class names
// ---------------------------------------------------------------------------
StorageFactory.LocalStorageProvider = StorageLocalAdapter;
StorageFactory.S3StorageProvider    = StorageS3Adapter;

module.exports = StorageFactory;
