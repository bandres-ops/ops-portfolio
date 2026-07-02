const BaseStorageProvider = require('./BaseStorageProvider');
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const fs = require('fs');

class S3StorageProvider extends BaseStorageProvider {
  constructor(config) {
    super();
    this.bucket = config.bucket;
    
    const clientConfig = {
      region: config.region || 'us-east-1',
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    };

    if (config.endpoint) {
      clientConfig.endpoint = config.endpoint;
      // Force path style for MinIO or R2 if needed, though usually auto-detected
      clientConfig.forcePathStyle = true; 
    }

    this.s3 = new S3Client(clientConfig);
  }

  async upload(file, destinationPath) {
    // Read file from local disk (where multer temporarily stored it)
    const fileStream = fs.createReadStream(file.path);

    const uploadParams = {
      Bucket: this.bucket,
      Key: destinationPath, // e.g. "uploads/image.png"
      Body: fileStream,
      ContentType: file.mimetype,
    };

    await this.s3.send(new PutObjectCommand(uploadParams));

    return `/${destinationPath}`;
  }

  async getStream(filePath) {
    const params = {
      Bucket: this.bucket,
      Key: filePath, // e.g. "uploads/image.png"
    };

    const response = await this.s3.send(new GetObjectCommand(params));
    return response.Body; // ReadableStream
  }

  async delete(filePath) {
    const params = {
      Bucket: this.bucket,
      Key: filePath,
    };

    await this.s3.send(new DeleteObjectCommand(params));
  }
}

module.exports = S3StorageProvider;
