'use strict';

const fs = require('fs');
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const BaseStorageAdapter = require('./BaseStorageAdapter');

/**
 * StorageR2Adapter — stores files in Cloudflare R2.
 *
 * Cloudflare R2 is S3-compatible but has specific endpoint and configuration
 * requirements. This adapter handles those details explicitly so that the
 * caller simply sets STORAGE_PROVIDER=r2.
 *
 * Activated by: STORAGE_PROVIDER=r2
 *
 * Required variables:
 *   STORAGE_BUCKET         — R2 bucket name
 *   STORAGE_ACCESS_KEY     — R2 Access Key ID (from Cloudflare dashboard)
 *   STORAGE_SECRET_KEY     — R2 Secret Access Key
 *   STORAGE_ENDPOINT       — R2 endpoint URL:
 *                            "https://<ACCOUNT_ID>.r2.cloudflarestorage.com"
 *
 * Optional variables:
 *   STORAGE_REGION         — Always "auto" for R2. Defaults to "auto".
 *   STORAGE_PUBLIC_URL     — Custom domain or public R2 bucket URL.
 *                            e.g. "https://files.identifikte.com"
 *                            Required if objects should be publicly accessible.
 *                            If omitted, getPublicUrl() returns an internal key.
 *
 * Important R2 differences vs S3:
 *   - R2 uses forcePathStyle=true
 *   - R2 region is always "auto"
 *   - Public URLs require either a custom domain or enabling "Public Access"
 *     in the Cloudflare dashboard. The R2 endpoint URL itself is private.
 *   - No outbound egress fees for data reads (unlike S3)
 */
class StorageR2Adapter extends BaseStorageAdapter {
  /**
   * @param {Object} config
   * @param {string} config.bucket
   * @param {string} config.endpoint    — "https://<ACCOUNT_ID>.r2.cloudflarestorage.com"
   * @param {string} config.accessKeyId
   * @param {string} config.secretAccessKey
   * @param {string} [config.region]    — defaults to "auto"
   * @param {string} [config.publicUrl] — public CDN / custom domain
   */
  constructor(config) {
    super();

    this._validateConfig(config, ['bucket', 'endpoint', 'accessKeyId', 'secretAccessKey']);

    this.bucket    = config.bucket;
    this.endpoint  = config.endpoint.replace(/\/$/, '');
    this.region    = config.region || 'auto';
    this.publicUrl = (config.publicUrl || '').replace(/\/$/, '');

    this.client = new S3Client({
      region:    this.region,
      endpoint:  this.endpoint,
      // R2 requires path-style URLs, not virtual-hosted-style
      forcePathStyle: true,
      credentials: {
        accessKeyId:     config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  _validateConfig(config, requiredKeys) {
    for (const key of requiredKeys) {
      if (!config[key]) {
        throw new Error(
          `StorageR2Adapter: missing required config "${key}". ` +
          `Check STORAGE_${key.replace(/([A-Z])/g, '_$1').toUpperCase()} environment variable.`
        );
      }
    }
  }

  /**
   * @param {import('multer').File} file
   * @param {string} key — e.g. "uploads/image.png"
   * @returns {Promise<string>} — the stored key
   */
  async upload(file, key) {
    // Uploads are capped at 5 MB by the API. Sending a bounded buffer with a
    // known length avoids chunked, unknown-length PutObject requests, which are
    // not handled consistently by S3-compatible providers such as R2.
    const body = await fs.promises.readFile(file.path);

    await this.client.send(new PutObjectCommand({
      Bucket:      this.bucket,
      Key:         key,
      Body:        body,
      ContentLength: file.size ?? body.length,
      ContentType: file.mimetype,
      IfNoneMatch: '*',
    }));

    return key;
  }

  /**
   * @param {Buffer} buffer
   * @param {string} key
   * @param {string} mimetype
   * @returns {Promise<string>}
   */
  async uploadBuffer(buffer, key, mimetype) {
    await this.client.send(new PutObjectCommand({
      Bucket:      this.bucket,
      Key:         key,
      Body:        buffer,
      ContentType: mimetype,
    }));

    return key;
  }

  /**
   * @param {string} key
   * @returns {Promise<NodeJS.ReadableStream>}
   */
  async getStream(key) {
    const response = await this.client.send(new GetObjectCommand({
      Bucket: this.bucket,
      Key:    key,
    }));

    return response.Body;
  }

  /**
   * Returns the public URL for the stored object.
   *
   * R2 objects are private by default. If a custom domain or public bucket
   * URL is configured via STORAGE_PUBLIC_URL, it is used. Otherwise the
   * internal R2 endpoint is returned (which requires authenticated requests).
   *
   * @param {string} key — e.g. "uploads/image.png"
   * @returns {string}
   */
  getPublicUrl(key) {
    if (this.publicUrl) {
      return `${this.publicUrl}/${key}`;
    }
    // Fallback: internal endpoint + path (not publicly accessible without auth)
    return `${this.endpoint}/${this.bucket}/${key}`;
  }

  /**
   * Generates a short-lived R2 presigned GET URL. The bucket remains private;
   * authorization is performed by IdentifiKTe before this method is called.
   */
  async getSignedUrl(key, { expiresIn = 300 } = {}) {
    const safeExpiresIn = Math.min(900, Math.max(30, Number(expiresIn) || 300));
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn: safeExpiresIn }
    );
  }

  /**
   * @param {string} key
   * @returns {Promise<void>}
   */
  async delete(key) {
    await this.client.send(new DeleteObjectCommand({
      Bucket: this.bucket,
      Key:    key,
    }));
  }

  /**
   * Health check: verify R2 credentials and bucket access.
   * @returns {Promise<boolean>}
   */
  async healthCheck() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return true;
    } catch {
      return false;
    }
  }
}

module.exports = StorageR2Adapter;
