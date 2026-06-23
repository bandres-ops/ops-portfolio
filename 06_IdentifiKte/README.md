# IdentifiKte

Repositorio monorepo con dos aplicaciones:

- `identifikte-events-api`: backend Node.js + Express + PostgreSQL
- `identifikte-admin`: frontend React + Vite

## CI/CD

El pipeline de GitHub Actions ejecuta `npm install`, `lint`, `tests` y `build` por aplicacion.
Los detalles del flujo, el bloqueo de merge y la preparacion del deploy estan en [docs/ci-cd.md](docs/ci-cd.md).

## Requisitos

- Node.js 20 o superior
- PostgreSQL accesible desde `DATABASE_URL`

## Instalacion

1. Instalar dependencias en cada carpeta:
   - `cd identifikte-events-api && npm install`
   - `cd ..\identifikte-admin && npm install`
2. Crear los archivos de entorno desde los ejemplos:
   - `identifikte-events-api/.env.example` -> `identifikte-events-api/.env`
   - `identifikte-admin/.env.example` -> `identifikte-admin/.env`
3. Levantar primero el backend y despues el frontend.

## Backend

Carpeta: `identifikte-events-api`

Comandos:

```bash
npm run dev
npm test
npm run test:integration
npm run create-superadmin
```

Variables de entorno:

| Variable | Requerida | Descripcion |
| --- | --- | --- |
| `PORT` | Si | Puerto del servidor. |
| `DATABASE_URL` | Si | Conexion a PostgreSQL. |
| `TEST_DATABASE_URL` | No | Conexion a la base aislada usada por `npm test` y `npm run test:integration`. |
| `JWT_SECRET` | Si | Secreto para firmar access tokens. |
| `JWT_REFRESH_SECRET` | Si | Secreto para firmar refresh tokens. |
| `FRONTEND_URL` | Si | URL del frontend para links generados desde la API. |
| `PUBLIC_API_URL` | No | URL publica del backend. Se mantiene por compatibilidad para otros enlaces publicos. |
| `MERCADOPAGO_ACCESS_TOKEN` | Si | Access token privado de Mercado Pago. El backend no arranca sin esta variable. |
| `MERCADOPAGO_WEBHOOK_URL` | Si | URL publica exacta donde Mercado Pago enviara las notificaciones. El backend no arranca sin esta variable. |
| `MERCADOPAGO_CURRENCY_ID` | No | Moneda del checkout. Default: `ARS`. |
| `SMTP_HOST` | No | Host SMTP para enviar emails con el QR. |
| `SMTP_PORT` | No | Puerto SMTP, por ejemplo `587` o `465`. |
| `SMTP_USER` | No | Usuario SMTP. |
| `SMTP_PASS` | No | Contrasena SMTP. |
| `SMTP_FROM` | No | Remitente visible del email. |
| `LOG_LEVEL` | No | Nivel de logs de `pino`. Default: `info`. |
| `BACKUP_DATABASE_URL` | No | URL alternativa para correr backups contra una replica o usuario dedicado. Si no se define, se usa `DATABASE_URL`. |
| `RESTORE_DATABASE_URL` | No | URL destino para restaurar backups. Si no se define, se usa `DATABASE_URL`. |
| `BACKUP_DIR` | No | Directorio donde se guardan los `.dump`. Default sugerido por entorno en los ejemplos `.env*.example`. |
| `BACKUP_RETENTION_DAYS` | No | Dias a conservar. Default: `30`. |
| `BACKUP_COMPRESSION_LEVEL` | No | Nivel de compresion de `pg_dump` entre `0` y `9`. Default: `6`. |
| `BACKUP_NAME_PREFIX` | No | Prefijo del archivo de backup. |
| `PG_DUMP_PATH` | No | Binario de `pg_dump`. Default: `pg_dump`. |
| `PG_RESTORE_PATH` | No | Binario de `pg_restore`. Default: `pg_restore`. |
| `SUPERADMIN_EMAIL` | No | Necesaria solo para `npm run seed`. |
| `SUPERADMIN_PASSWORD` | No | Necesaria solo para `npm run seed`. |

Bootstrap inicial del primer SuperAdmin:

```bash
npm run create-superadmin
```

Ese comando solicita `email`, `password` y `full_name`, valida que el email sea unico, exige una password segura y evita crear un segundo `superadmin`.

## Backups PostgreSQL

La estrategia recomendada para cada entorno es:

- backup diario con `npm run db:backup`
- verificacion automatica con checksum y restore de prueba
- retencion de 30 dias
- compresion nativa de `pg_dump`
- restauracion documentada en [docs/disaster-recovery.md](docs/disaster-recovery.md)

Los scripts viven en `identifikte-events-api/scripts/postgres-backup.js` y se pueden programar con cron, systemd timers, Task Scheduler o el workflow programado de GitHub Actions en [`.github/workflows/postgres-backup.yml`](.github/workflows/postgres-backup.yml).

## Frontend

Carpeta: `identifikte-admin`

Comandos:

```bash
npm run dev
```

Variables de entorno:

| Variable | Requerida | Descripcion |
| --- | --- | --- |
| `VITE_API_URL` | No | URL base de la API. Default en codigo: `http://localhost:3000`. |

## Flujo local recomendado

1. Levantar PostgreSQL.
2. Configurar `identifikte-events-api/.env` y `identifikte-admin/.env`.
3. Ejecutar el backend en `identifikte-events-api`.
4. Ejecutar el frontend en `identifikte-admin`.
5. Abrir el frontend y confirmar que consume la API indicada por `VITE_API_URL`.
