const LocalStorageProvider = require('./LocalStorageProvider');
const S3StorageProvider = require('./S3StorageProvider');
const { STORAGE_PROVIDER, STORAGE_BUCKET, STORAGE_ENDPOINT, STORAGE_REGION, STORAGE_ACCESS_KEY, STORAGE_SECRET_KEY } = require('../../config/env');

class StorageFactory {
  static instance = null;

  static getInstance() {
    if (!StorageFactory.instance) {
      if (STORAGE_PROVIDER === 'local') {
        StorageFactory.instance = new LocalStorageProvider();
      } else if (['s3', 'r2', 'gcs', 'minio'].includes(STORAGE_PROVIDER)) {
        StorageFactory.instance = new S3StorageProvider({
          bucket: STORAGE_BUCKET,
          endpoint: STORAGE_ENDPOINT,
          region: STORAGE_REGION,
          accessKeyId: STORAGE_ACCESS_KEY,
          secretAccessKey: STORAGE_SECRET_KEY,
        });
      } else {
        throw new Error(`Proveedor de almacenamiento no soportado: ${STORAGE_PROVIDER}`);
      }
    }

    return StorageFactory.instance;
  }
}

module.exports = StorageFactory;
