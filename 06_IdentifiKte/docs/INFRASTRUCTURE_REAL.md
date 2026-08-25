# Infraestructura real de IdentifiKTe

Este documento es la referencia operativa del repositorio. Describe lo que el
código y la configuración versionada permiten confirmar; no sustituye la
configuración externa de Render, Neon, Upstash, Cloudflare o Resend.

## Topología productiva declarada

```text
Cloudflare DNS/proxy
        │
        ▼
Render
  ├── aplicación/API
  ├── frontend(s), si están configurados como servicios separados
  └── workers/cron, si están configurados externamente
        │
        ├── Neon PostgreSQL       ← DATABASE_URL
        ├── Upstash Redis          ← REDIS_URL
        ├── Resend                 ← RESEND_API_KEY
        ├── Cloudflare R2          ← STORAGE_* / S3_*
        └── Mercado Pago          ← MERCADOPAGO_* / OAuth
```

La topología productiva anterior proviene del contexto operativo y de las
referencias del código. El repositorio no contiene `render.yaml`, ni puede
confirmar nombres de servicios, comandos, número de instancias, workers, cron,
health checks configurados en Render, reglas DNS/WAF/CDN o lifecycle de R2.

## Componentes confirmables

| Componente | Evidencia | Estado |
|---|---|---|
| PostgreSQL | `DATABASE_URL`, `pg`, migraciones y repositorios | Neon en producción; proveedor exacto no se hardcodea |
| Redis | `REDIS_URL`, rate limiting, cache y adapter realtime | Upstash en producción; configuración externa no determinable |
| Email | `defaultMailer`, `RESEND_API_KEY`, cola `email_jobs` | Resend preferido cuando está configurado; worker separado no confirmable en Render |
| R2 | `StorageR2Adapter`, variables `STORAGE_*`/`S3_*`, backup R2 | R2 para objetos y backups según configuración |
| Mercado Pago | Checkout, OAuth y webhooks | Integración activa en la API; credenciales externas |
| API | `identifikte-events-api/Dockerfile`, `src/index.js` | Imagen disponible; servicio Render exacto no determinable |
| Admin | `identifikte-admin/Dockerfile`, build Vite | Imagen disponible; servicio Render exacto no determinable |
| Workers | `email:worker`, `finance:worker`, `retention:*` | Código presente; dónde se ejecutan en producción no determinable |

## Deployment SSH/VPS

El workflow histórico `.github/workflows/deploy.yml` está eliminado del
working tree. Su contenido histórico, visible en el historial Git, hacía:

1. login en DockerHub;
2. build/push de imágenes;
3. conexión SSH con `SERVER_*`;
4. `docker compose -f docker-compose.prod.yml pull/up`.

No existe `docker-compose.prod.yml` en el repositorio. Con la infraestructura
productiva actual declarada como Render, este camino se clasifica como:

```text
LEGACY CONFIRMADO — SSH/VPS no es el deployment productivo actual.
```

No se eliminaron secretos remotos ni scripts de firewall/VPS: el repositorio no
puede demostrar que otra automatización externa no los utilice. Deben retirarse
manualmente únicamente después de verificar todos los repositorios y sistemas
que puedan consumirlos.

## Docker y Compose

- `docker-compose.yml` y `docker-compose.override.yml`: desarrollo local.
- `identifikte-events-api/docker-compose.test.yml`: PostgreSQL/Redis de test.
- `identifikte-events-api/Dockerfile`: imagen de API disponible para Render u
  otro consumidor externo, pero no prueba por sí sola que Render la use.
- `identifikte-admin/Dockerfile`: imagen de frontend disponible para un
  consumidor externo, sin evidencia versionada del servicio que la consume.
- `docker-compose.prod.yml`: no existe y no debe crearse para completar el
  deployment histórico.

## Health checks

La API expone:

- `/health/live`: proceso vivo; no consulta dependencias.
- `/health/ready`: database y Redis disponibles.
- `/health`: estado general con checks y latencias.
- `/metrics`: protegido según entorno/IP/token.

El endpoint configurado realmente en Render, sus timeouts y retries requieren
verificación en el dashboard. No se modificaron por falta de esa evidencia.

## Proxy, HTTPS y cookies

Express usa `TRUST_PROXY_HOPS`, configurable por entorno y con default `1`.
Esto habilita `req.ip`, `req.protocol` y cookies Secure detrás de un proxy. La
cantidad correcta de saltos Cloudflare/Render no puede determinarse desde el
repositorio; debe confirmarse externamente antes de cambiarla.

CORS, cookies, Helmet/HSTS y detección de origen están configurados en la API.
No se deben aceptar valores de `X-Forwarded-*` arbitrarios: su seguridad
depende de que `TRUST_PROXY_HOPS` refleje la topología real.

## Workflows

| Workflow | Estado | Función |
|---|---|---|
| `ci.yml` | Activo | Validación; no despliega |
| `e2e.yml` | Manual | Ejecución manual; el stage E2E crítico también está en CI |
| `postgres-backup-r2.yml` | Programado/manual | `pg_dump` de Neon a R2 privado |
| `postgres-restore-test.yml` | Manual | Restore aislado de prueba |
| `k6-load-test.yml` | Manual/según trigger | Carga contra entorno de test |
| `deploy-prep.yml` | Manual/indeterminado | Empaquetado; no despliega por sí mismo |
| `deploy.yml` | Eliminado | Legacy SSH/VPS confirmado |

CI y backups son independientes del deployment. Render despliega según su
configuración externa; GitHub Actions no debe ejecutar SSH productivo.

## Datos y seguridad

Esta auditoría no ejecuta deploy, migraciones, conexiones a proveedores
productivos ni operaciones sobre datos.

```text
Production data modified: NO
Existing events modified: NO
Existing registrations modified: NO
Existing payments modified: NO
Existing QR modified: NO
```

