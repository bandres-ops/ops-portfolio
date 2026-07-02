# Configuración de Almacenamiento (Storage)

IdentifiKte SaaS soporta de forma nativa los proveedores de almacenamiento en la nube compatibles con la API de Amazon S3. Esto incluye:
- Amazon S3
- Cloudflare R2
- Google Cloud Storage (S3 Interoperability)
- MinIO (Self-hosted)

## Funcionamiento del Proxy de Archivos
Todos los registros en la base de datos conservan la URL `/uploads/archivo.png`. El backend intercepta esta petición a nivel Express y, dependiendo del `STORAGE_PROVIDER` configurado, descargará y transmitirá (Stream) el archivo directamente desde el proveedor Cloud al usuario.

## Variables de Entorno

### 1. Amazon S3
```env
STORAGE_PROVIDER=s3
STORAGE_BUCKET=mi-bucket-s3
STORAGE_REGION=us-east-1
STORAGE_ACCESS_KEY=AKI...
STORAGE_SECRET_KEY=ABC...
# STORAGE_ENDPOINT se omite para S3
```

### 2. Cloudflare R2
```env
STORAGE_PROVIDER=r2
STORAGE_BUCKET=mi-bucket-r2
STORAGE_REGION=auto
STORAGE_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
STORAGE_ACCESS_KEY=...
STORAGE_SECRET_KEY=...
```

### 3. Google Cloud Storage (GCS)
Para utilizar GCS sin instalar SDKs pesados, se debe habilitar **Interoperability** en Google Cloud Console para obtener un Access Key y Secret Key.
```env
STORAGE_PROVIDER=gcs
STORAGE_BUCKET=mi-bucket-gcs
STORAGE_REGION=us-east1
STORAGE_ENDPOINT=https://storage.googleapis.com
STORAGE_ACCESS_KEY=GOOG...
STORAGE_SECRET_KEY=...
```

### 4. MinIO (Local / Self-Hosted)
```env
STORAGE_PROVIDER=minio
STORAGE_BUCKET=identifikte
STORAGE_REGION=us-east-1
STORAGE_ENDPOINT=http://localhost:9000
STORAGE_ACCESS_KEY=minioadmin
STORAGE_SECRET_KEY=minioadmin
```

### 5. Local File System (Desarrollo)
Si deseas que todo se guarde en la carpeta `/uploads` local (como funcionaba originalmente).
```env
STORAGE_PROVIDER=local
```
