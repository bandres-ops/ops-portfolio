# Checklist de Producción Exhaustivo (Go-Live)

**Rol:** Principal DevOps Engineer  
**Objetivo:** Asegurar que cada componente de infraestructura, red, código y seguridad esté estrictamente validado antes de exponer la plataforma al tráfico público real.

**Leyenda de Estado:**
* ✅ **Correcto:** Implementado, auditado y listo.
* ⚠ **Falta:** Incompleto o requiere atención, pero no bloquea el Go-Live.
* ❌ **Crítico:** Bloqueante. Debe resolverse antes de recibir el primer cliente.

---

## 1. Infraestructura y Servidores
* ✅ **Docker:** Imágenes inmutables (`node:22-alpine` usado como base segura), sin correr como root.
* ✅ **Docker Compose:** Orquestación con políticas de reinicio (`restart: always`), limitación de logs.
* ⚠ **Firewall (UFW):** Documentado en manuales, pero falta un script de IaC (Infra as Code) que bloquee todo por defecto excepto puertos 80/443/22.
* ❌ **Alertas de Infraestructura:** No hay monitoreo de CPU/RAM configurado (ej. UptimeRobot, Datadog o Grafana). Si el servidor se queda sin disco, la plataforma caerá en silencio.

## 2. Red y Tráfico Externo
* ⚠ **DNS:** Los dominios están en el registrador, pero falta configurar los registros `A` y `CNAME` apuntando a la IP fija del servidor productivo.
* ⚠ **SSL (Certificados):** Documentado el uso de Let's Encrypt (Certbot), pero no está automatizado dentro del Docker Compose (se requiere reverse proxy Nginx o Traefik aprovisionado).
* ⚠ **Cloudflare (CDN / WAF):** Recomendado pasarlo por proxy naranja ☁️ para ocultar la IP original del servidor, pero actualmente el backend asume tráfico directo.
* ✅ **Dominios Dinámicos (Tenants):** Middleware `domainTenantResolver` listo para aceptar dominios CNAME personalizados de organizadores.

## 3. Seguridad de Capa de Aplicación
* ✅ **CSP (Content Security Policy):** Helmet configurado estrictamente (`default-src 'self'`). Previene ataques de Cross-Site Scripting (XSS).
* ✅ **Headers HTTP:** HSTS forzado a un año, `referrerPolicy` estricta, ocultamiento de `X-Powered-By`.
* ✅ **Cookies:** Tokens almacenados de forma segura con los atributos `HttpOnly`, `Secure` y `SameSite=Lax/Strict`.
* ✅ **Rate Limits:** Middleware enrutado a Redis con protección agresiva en rutas críticas (login, webhooks).
* ✅ **JWT (JSON Web Tokens):** Esquema de Access/Refresh Token funcional. El `token_version` en base de datos permite revocar sesiones globales tras cambios de contraseña.
* ✅ **RLS (Row-Level Security):** Aislamiento de tenants garantizado a nivel base de datos usando `SET SESSION app.current_org_id`. Imposible fugar datos cruzados.

## 4. Base de Datos (PostgreSQL)
* ✅ **PostgreSQL Engine:** Configurado en versión 16 Alpine.
* ✅ **PgBouncer (Connection Pooler):** Configurado en modo `session` (mandatorio por el RLS). Mitiga caídas por agotamiento de conexiones concurrentes.
* ✅ **Índices de Rendimiento:** Tablas masivas (users, events) tienen índices B-Tree y compuestos implementados para paginación eficiente.
* ✅ **Backups:** Cron job interno en Docker exporta `pg_dump` diariamente a la ruta `/backups`.
* ⚠ **Restore Automático:** El manual de recuperación de desastres detalla los comandos manuales, pero no existe un script automatizado "One-Click" para pruebas de restauración rápida.

## 5. Caché, WebSockets y Background Jobs
* ✅ **Redis:** Configurado con `--maxmemory 256mb` y política `allkeys-lru`. Inmune a Out Of Memory.
* ✅ **Socket.IO Adapter:** Redis Pub/Sub configurado, permitiendo WebSockets multi-nodo (geofencing del Staff en tiempo real).
* ⚠ **Workers (Asincronía):** El `emailWorker.js` extrae tareas haciendo *polling* a PostgreSQL. A escalas millonarias, esto genera carga inútil en la BD. Requerirá migración a BullMQ/Redis.

## 6. Proveedores y Dependencias Externas
* ✅ **Resend (Mailing):** Integración API funcional para emisión de entradas y validación de cuentas.
* ⚠ **MercadoPago (Cobros):** El código está auditado y el webhook es tolerante a fallos, pero **falta generar las Credenciales de Producción** y cargarlas al servidor en el `.env`.
* ✅ **Storage (Archivos):** Refactorizado al patrón *Adapter*. Soporta Amazon S3 y Cloudflare R2 listos para el escalamiento de imágenes.

## 7. Despliegue y Mantenimiento
* ✅ **GitHub Actions (CI):** Pipelines en `.github/workflows` que prueban lint, unidad, migraciones y load testing (k6).
* ✅ **Variables de Entorno:** `.env.example` sincronizado correctamente. Uso de secretos documentado y seguro.
* ✅ **Health Checks:** Endpoint `/api/public/health` disponible sin autenticación para balanceadores de carga.
* ✅ **Sentry (APM/Errores):** SDK inicializado. Captura de trazas y excepciones no manejadas activada.
* ✅ **Logs:** Framework `pino` escupiendo en formato JSON hacia Docker Logging driver (`max-file`, `max-size` configurado para evitar llenar el disco).
