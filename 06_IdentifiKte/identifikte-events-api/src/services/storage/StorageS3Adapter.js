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
 * StorageS3Adapter — stores files in Amazon S3.
 *
 * Activated by: STORAGE_PROVIDER=s3
 *
 * Required variables:
 *   STORAGE_BUCKET       — S3 bucket name
 *   STORAGE_REGION       — AWS region (e.g. "us-east-1")
 *   STORAGE_ACCESS_KEY   — AWS Access Key ID
 *   STORAGE_SECRET_KEY   — AWS Secret Access Key
 *
 * Optional variables:
 *   STORAGE_ENDPOINT     — optional S3-compatible endpoint (for Neon/R2).
 *   STORAGE_PUBLIC_URL   — CDN or custom domain for public URLs.
 *                          e.g. "https://files.identifikte.com"
 *                          If omitted, standard S3 URLs are used:
 *                          "https://<bucket>.s3.<region>.amazonaws.com/<key>"
 *
 * Notes:
 *   - The bucket must exist and the IAM user must have s3:PutObject,
 *     s3:GetObject, s3:DeleteObject, and s3:HeadBucket permissions.
 *   - When STORAGE_ENDPOINT is set, requests use path-style addressing so
 *     S3-compatible providers such as Neon Object Storage work correctly.
 *   - Objects are uploaded as private by default. Configure a bucket policy
 *     or CloudFront if you need public access.
 */
class StorageS3Adapter extends BaseStorageAdapter {
  /**
   * @param {Object} config
   * @param {string} config.bucket
   * @param {string} config.region
   * @param {string} config.accessKeyId
   * @param {string} config.secretAccessKey
   * @param {string} [config.endpoint] — optional S3-compatible endpoint
   * @param {string} [config.publicUrl] — optional CDN base URL
   */
  constructor(config) {
    super();

    this._validateConfig(config, ['bucket', 'region', 'accessKeyId', 'secretAccessKey']);

    this.bucket    = config.bucket;
    this.region    = config.region;
    this.publicUrl = (config.publicUrl || '').replace(/\/$/, '');
    this.endpoint = (config.endpoint || '').replace(/\/$/, '');

    this.client = new S3Client({
      region: this.region,
      ...(this.endpoint ? { endpoint: this.endpoint, forcePathStyle: true } : {}),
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
          `StorageS3Adapter: missing required config "${key}". ` +
          `Check STORAGE_${key.toUpperCase()} environment variable.`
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
    // known length avoids chunked, unknown-length PutObject requests.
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
   * Uses custom CDN URL if configured, otherwise standard S3 URL.
   *
   * @param {string} key — e.g. "uploads/image.png"
   * @returns {string}
   */
  getPublicUrl(key) {
    if (this.publicUrl) {
      return `${this.publicUrl}/${key}`;
    }
    if (this.endpoint) {
      return `${this.endpoint}/${this.bucket}/${key}`;
    }
    return `https://${this.bucket}.s3.${this.region}.amazonaws.com/${key}`;
  }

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
   * Health check: verify credentials and bucket access via HeadBucket.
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

module.exports = StorageS3Adapter;
