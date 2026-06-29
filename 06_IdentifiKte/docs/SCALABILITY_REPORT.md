# Reporte Técnico de Escalabilidad Arquitectónica

Como Principal Software Architect, he auditado la arquitectura de IdentifiKte (API Node.js, PostgreSQL, Redis, Socket.IO, persistencia de archivos, y background jobs) para predecir su comportamiento bajo diferentes niveles de carga.

---

## 1. Comportamiento por Volumen de Usuarios Concurrentes

### 100 Usuarios
- **Infraestructura:** El setup actual (`docker-compose` con 1 API, 1 DB, 1 Redis) operará de forma trivial.
- **Rendimiento:** Latencias sub-10ms (procesamiento interno).
- **Socket.IO / Redis:** El adaptador de Redis retransmite eventos sin apenas consumir memoria.

### 1,000 Usuarios
- **PostgreSQL:** El *Connection Pool* de la API (típicamente 10-20 conexiones) manejará las peticiones multiplexadas eficientemente.
- **Workers:** Un solo `emailWorker` procesará la cola sin demoras perceptibles, apoyado en el sistema `FOR UPDATE SKIP LOCKED`.
- **Node.js (API):** La CPU del contenedor de la API comenzará a verse ligeramente ocupada por el hashing de contraseñas (`bcrypt`), parsing JSON y generación de QRs en memoria, pero no requerirá escalado.

### 10,000 Usuarios
- **Socket.IO:** Un solo proceso de Node.js empezará a sufrir para mantener 10,000 conexiones WebSocket concurrentes (limitación de *File Descriptors* del OS y memoria del V8). **Requisito:** Escalar la API a 2 o 3 réplicas.
- **PostgreSQL:** Si la API se escala a 3 instancias, tendremos ~30 conexiones activas. Perfectamente tolerable, pero los *locks* por transacciones concurrentes (ej. reservas de cupo, webhooks de MercadoPago) requerirán más tiempo de CPU de la base de datos.
- **Uploads:** 🚨 **FALLA ESTRUCTURAL.** Al escalar la API a más de 1 instancia detrás de un Load Balancer, los archivos subidos (ej. logos de eventos, comprobantes) se guardarán en el disco local (`/uploads`) de una instancia. Si un usuario solicita ver la imagen y el balanceador lo envía a otra instancia, obtendrá un error HTTP 404.

### 50,000 Usuarios
- **PostgreSQL:** El límite de conexiones por defecto (100) se saturará si tenemos 5-10 instancias de la API. Se requerirá un proxy como **PgBouncer** para encolar conexiones.
- **MercadoPago:** Las ráfagas de Webhooks masivas saturarán el *event loop* de Node.js.
- **Redis:** Redis manejará los *rate limits* y la sincronización de WebSockets para 50,000 usuarios sin problema (soporta +50k operaciones/segundo en un solo core).
- **Emails:** El sistema `FOR UPDATE SKIP LOCKED` permitirá encender 10-20 workers que drenarán la cola en paralelo sin colisiones. El límite no será la base de datos, sino la cuota del proveedor SMTP (ej. Sendgrid/Resend).

---

## 2. Diagnóstico del Cuello de Botella Principal

El **Cuello de Botella Arquitectónico Absoluto** que impide el escalado horizontal (pasar de 1,000 a 10,000+ usuarios) es el **Almacenamiento Local de Archivos (Uploads)**.

### Análisis del Componente (Identificado en `upload.js`):
Actualmente, el sistema utiliza `multer.diskStorage` guardando los binarios directamente en el path `/uploads` del contenedor de Docker.

**¿Por qué bloquea el escalado?**
Para soportar +10,000 usuarios, la API debe ser "Stateless" (sin estado) para poder instanciar copias idénticas. Actualmente, la API es "Stateful" (guarda estado en su disco duro local). 
Si levantamos 3 réplicas (API-A, API-B, API-C):
1. El usuario sube una imagen al evento. Cae en API-A.
2. El usuario recarga la página. El balanceador lo manda a API-B.
3. API-B intenta leer `/uploads/imagen.jpg`, no la encuentra en su disco aislado y devuelve un error.

### Solución Arquitectónica (Recomendación):
Para liberar el escalado masivo, se debe reemplazar `multer.diskStorage` por una integración de **Object Storage (S3, MinIO, o Cloudinary)**, o en su defecto, montar un volumen de red NFS compartido entre todos los contenedores Docker. 

Los demás componentes (PostgreSQL, transacciones Concurrentes, Workers y Redis/Socket.IO) fueron excelentemente diseñados para concurrencia masiva desde su concepción.
