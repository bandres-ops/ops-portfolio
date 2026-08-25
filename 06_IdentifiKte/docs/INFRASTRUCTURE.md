# Infraestructura real de IdentifiKTe

## Arquitectura productiva

```text
Cloudflare (DNS/proxy y R2)
            |
            v
Render (servicios de aplicación)
   |        |        |        |
   v        v        v        v
 Neon    Upstash   Resend  Mercado Pago
Postgres  Redis     email     pagos
```

La topología productiva declarada es Render + Neon + Upstash + Resend +
Cloudflare/R2 + Mercado Pago. El repositorio no contiene la configuración
externa completa de Render, Cloudflare, Neon ni Upstash; nombres de servicios,
escalado, cron, health checks del dashboard, reglas DNS, lifecycle de R2 y
retención de Neon son `NOT DETERMINABLE FROM REPOSITORY`.

## Render

- `identifikte-attendee/.env.example` usa el endpoint
  `https://identifikte-events-api.onrender.com`.
- No existe un workflow versionado de deploy a Render. El auto-deploy y la
  configuración del servicio viven fuera del repositorio.
- No existe `render.yaml`. No puede determinarse desde el repositorio si la
  API, frontends, workers o cron corren como servicios separados, ni si Render
  usa Dockerfile o build nativo. Verificarlo en el dashboard de Render.

## PostgreSQL / Neon

La aplicación consume PostgreSQL mediante `DATABASE_URL`; no hay una conexión
de Neon hardcodeada. Producción debe proporcionar la URL de Neon externamente.
Tests y desarrollo local deben usar una base separada. El workflow
`postgres-backup-r2.yml` mantiene `pg_dump` independiente hacia R2.

## Redis / Upstash

El backend crea Redis desde `REDIS_URL`. Esa frontera se usa para rate limiting,
cache y realtime cuando está habilitado. El hostname, TLS, límites y escalado
de Upstash son `NOT DETERMINABLE FROM REPOSITORY`.

El Redis de `docker-compose.yml` es solo desarrollo local y no representa un
Redis productivo alternativo.

## Email / Resend

`src/services/email/defaultMailer.js` selecciona Resend cuando existe
`RESEND_API_KEY`, y usa SMTP como fallback. La fábrica también soporta SMTP,
Resend, Mailgun, Postmark y SES; no se eliminaron adaptadores alternativos
porque pueden ser configurados por organización.

| Proveedor | Estado observable |
|---|---|
| Resend | Preferido por configuración global de entorno |
| SMTP | Fallback y proveedor configurable |
| Mailgun | Adaptador soportado; uso productivo no determinable |
| Postmark | Adaptador soportado; uso productivo no determinable |
| SES | Adaptador soportado; uso productivo no determinable |

## Cloudflare y R2

`StorageFactory` selecciona `r2` mediante `STORAGE_PROVIDER=r2` y
`StorageR2Adapter` usa la API compatible con S3 de Cloudflare R2. Credenciales,
endpoint y URL pública se leen de variables de entorno. No puede confirmarse
desde el repositorio la configuración externa de DNS, proxy, CDN, WAF, cache o
lifecycle del bucket.

## Docker

- `docker-compose.yml` y `docker-compose.override.yml` son desarrollo local.
- `identifikte-events-api/Dockerfile` y `identifikte-admin/Dockerfile` son
  imágenes disponibles para un servicio, pero el consumidor remoto exacto no
  puede confirmarse desde el repositorio.
- No existe `docker-compose.prod.yml`; no debe crearse para completar el
  workflow antiguo.

## Health checks y proxy

La API expone `GET /health/live`, `GET /health/ready`, `GET /health` y
`GET /metrics`. El healthcheck local de Docker fue alineado con `/health/live`.
El endpoint, timeouts y retries configurados en Render no pueden confirmarse
sin su dashboard.

Express configura `trust proxy` mediante `TRUST_PROXY_HOPS`, con valor por
defecto de un salto. El número correcto para la combinación Render/Cloudflare
debe verificarse en la topología real antes de cambiarlo.

## Workflows

| Workflow | Estado | Observación |
|---|---|---|
| `ci.yml` | ACTIVE | CI y validaciones; no despliega producción |
| `e2e.yml` | MANUAL | El stage E2E crítico también forma parte de `ci.yml` |
| `k6-load-test.yml` | MANUAL/CONDITIONAL | Pruebas contra entorno de test |
| `postgres-backup-r2.yml` | ACTIVE/CONFIGURABLE | Backup independiente hacia R2 |
| `postgres-restore-test.yml` | MANUAL | Restore controlado a DB temporal |
| `deploy-prep.yml` | UNKNOWN/LEGACY CANDIDATE | Preparación manual; no despliega por sí mismo |
| `deploy.yml` | REMOVED LEGACY | VPS/SSH y compose inexistente |

El workflow VPS retirado construía imágenes en DockerHub y luego intentaba
ejecutar `docker compose -f docker-compose.prod.yml` por SSH. No había ese
compose en el repositorio y el mecanismo contradice el deployment actual en
Render. No se eliminaron secretos remotos: `DOCKERHUB_*`, `SERVER_*` y
`PROJECT_PATH` deben retirarse manualmente solo tras confirmar que no los usa
otro repositorio o sistema.

## Datos

Esta auditoría no ejecuta deploy, migraciones, conexiones productivas ni
operaciones de datos.

```text
Production data modified: NO
Existing events modified: NO
Existing registrations modified: NO
Existing QR modified: NO
```
