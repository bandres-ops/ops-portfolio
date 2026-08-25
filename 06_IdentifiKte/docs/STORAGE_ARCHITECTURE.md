# Storage Architecture — IdentifiKte SaaS

IdentifiKte SaaS utiliza una arquitectura de almacenamiento basada en adaptadores (Adapter Pattern) para abstraer completamente a la aplicación de los proveedores de almacenamiento subyacentes.

Esto permite que el mismo código funcione tanto en entornos de desarrollo locales como en clústeres de producción globales sin ninguna modificación, cambiando únicamente una variable de entorno.

---

## 1. Patrón de Diseño: Adaptador (Adapter Pattern)

Todos los proveedores de almacenamiento heredan de `BaseStorageAdapter`, que define un contrato estricto:

* `upload(file, key) -> Promise<string>`: Sube el archivo y devuelve la clave (key) canónica.
* `getStream(key) -> Promise<ReadableStream>`: Retorna un stream de lectura para descargas o proxy.
* `getPublicUrl(key) -> string`: Retorna la URL pública (relativa o absoluta, según si hay CDN configurado).
* `delete(key) -> Promise<void>`: Elimina el archivo.
* `healthCheck() -> Promise<boolean>`: Valida la conectividad o permisos.

El middleware de subida (`src/middleware/upload.js`) se comunica exclusivamente con la fábrica `StorageFactory`. Nunca instancia directamente los adaptadores.

---

## 2. Adaptadores Disponibles

La selección del proveedor se realiza mediante la variable de entorno `STORAGE_PROVIDER`.

Los archivos privados se autorizan primero en la API mediante tenant/RBAC. Con
R2/S3 se entrega una presigned GET URL corta (configurable con
`PRIVATE_FILE_URL_TTL_SECONDS`, acotada a 30–900 segundos); con storage local se
usa la firma interna de la API. Las URLs firmadas no se almacenan en la base de
datos ni se registran completas.

### 2.1. `StorageLocalAdapter` (`STORAGE_PROVIDER=local`)

* **Uso:** Desarrollo local, despliegues de un solo nodo (no recomendado para alta disponibilidad o multi-réplicas).
* **Funcionamiento:** Guarda los archivos en el disco del servidor, por defecto en la carpeta `/uploads`.
* **URLs:** Genera rutas relativas (`/uploads/archivo.png`) a menos que `PUBLIC_API_URL` esté configurada.

### 2.2. `StorageS3Adapter` (`STORAGE_PROVIDER=s3`)

* **Uso:** Producción en AWS o proveedores con API compatible estándar.
* **Funcionamiento:** Sube directamente al bucket usando AWS SDK v3.
* **Características:**
  * Soporte opcional para dominio personalizado / CDN mediante `STORAGE_PUBLIC_URL`.
  * URL pública generada automáticamente si no hay CDN: `https://<bucket>.s3.<region>.amazonaws.com/<key>`.

### 2.3. `StorageR2Adapter` (`STORAGE_PROVIDER=r2`)

* **Uso:** Producción con Cloudflare R2 (recomendado para ahorrar costos de *egress*).
* **Funcionamiento:** Configurado específicamente con `forcePathStyle: true` y región `auto`, requerimientos propios de la API de Cloudflare R2.
* **Características:**
  * Evita problemas de configuración comunes de R2 frente a S3 estándar.
  * Requiere `STORAGE_ENDPOINT` que es específico de cada cuenta en Cloudflare.
  * Para URLs públicas, se recomienda encarecidamente utilizar `STORAGE_PUBLIC_URL` apuntando al dominio del bucket configurado en Cloudflare.

---

## 3. Flujo de Subida de Archivos

El flujo es gestionado por la combinación de `multer` y el `uploadMiddleware` junto con `uploadToCloud`:

1. **Recepción (Multer):** `multer` recibe el archivo multipart y lo guarda temporalmente en disco.
2. **Validación Inicial:** Verifica tamaño máximo y extensión.
3. **Validación de Bytes (Magic Bytes):** El middleware lee la cabecera real del archivo (`Buffer`) para evitar falsificaciones de extensión.
4. **Subida al Adaptador (`uploadToCloud`):**
   * Pide la instancia de almacenamiento a `StorageFactory`.
   * Llama a `adapter.upload()`.
   * El adaptador devuelve el `key` de almacenamiento.
5. **Enriquecimiento del Objeto:**
   * Llama a `adapter.getPublicUrl(key)` y adjunta `req.file.storageKey` y `req.file.publicUrl`.
6. **Limpieza:** El archivo temporal local escrito por `multer` se elimina inmediatamente, liberando espacio en el servidor.
7. **Controlador:** El controlador final (`adminController`, `publicController`) simplemente guarda en la base de datos la URL pública disponible en `req.file.publicUrl`.

---

## 4. Configuración (Variables de Entorno)

Ejemplos de configuración para cada adaptador (ver `.env.example`).

### Local
```env
STORAGE_PROVIDER=local
STORAGE_LOCAL_DIR=./uploads
```

### Amazon S3
```env
STORAGE_PROVIDER=s3
STORAGE_BUCKET=mi-bucket-identifikte
STORAGE_REGION=us-east-1
STORAGE_ACCESS_KEY=AKIA...
STORAGE_SECRET_KEY=ABC...
STORAGE_PUBLIC_URL=https://archivos.mi-dominio.com  # Opcional (CDN/Cloudfront)
```

### Cloudflare R2
```env
STORAGE_PROVIDER=r2
STORAGE_BUCKET=identifikte-uploads
STORAGE_ENDPOINT=https://<TU_ACCOUNT_ID>.r2.cloudflarestorage.com
STORAGE_ACCESS_KEY=...
STORAGE_SECRET_KEY=...
STORAGE_PUBLIC_URL=https://archivos.mi-dominio.com  # Recomendado
# STORAGE_REGION no es necesario, siempre es 'auto' en R2
```

---

## 5. Backward Compatibility (Compatibilidad hacia atrás)

Para evitar romper el código existente:
* Los controladores que antes construían a mano `/uploads/archivo.ext` ahora usan `req.file.publicUrl` e incorporan un fallback hacia la ruta anterior.
* La clase `StorageFactory` exporta como *alias* (`StorageFactory.LocalStorageProvider`, etc.) a los adaptadores antiguos en caso de que alguna parte del sistema aún importe las referencias viejas directamente.
* Las rutas estáticas `/uploads/:filename` siguen siendo manejadas por el backend y delegan en `StorageFactory.getInstance().getStream()`, por lo que URLs guardadas en la base de datos de forma relativa (`/uploads/foto.png`) seguirán funcionando correctamente obteniendo los datos desde S3 o R2 y haciéndoles proxy hacia el usuario, o en su defecto enviarán un redirect (depende de la implementación futura si el proxy resulta costoso).
