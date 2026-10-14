# Migraciones PostgreSQL

## Herramienta recomendada

Para este repositorio recomiendo `node-pg-migrate` como herramienta estándar si más adelante queremos crecer hacia migraciones programáticas con `up/down` tipados.

En esta implementación dejé un runner SQL propio sobre `pg` porque ya está instalado, evita sumar dependencias y cubre los requisitos actuales:

- migraciones versionadas
- ejecución reproducible
- rollback documentado
- trazabilidad en una tabla `schema_migrations`

## Estructura

```text
identifikte-events-api/
  db/
    migrations/
      0001_initial_schema/
        up.sql
        down.sql
      0007_email_jobs/
        up.sql
        down.sql
  scripts/
    migrate.js
```

## Flujo

- `up.sql` crea o modifica el esquema.
- `down.sql` revierte la migración. Si una migración no puede revertirse de forma segura, debe incluir un `metadata.json` con `{"reversible":false,"reason":"..."}`.
- `schema_migrations` guarda qué versiones ya se aplicaron y su checksum.
- Si un archivo aplicado cambia después de haber sido ejecutado, el runner se detiene para evitar drift silencioso.

## Scripts npm

- `npm run db:migrate` aplica todas las migraciones pendientes.
- `npm run db:migrate:down` revierte la última migración.
- `npm run db:migrate:down -- 3` revierte las últimas tres migraciones.
- `npm run db:migrate:down -- all` revierte todas las migraciones.
- `npm run db:migrate:status` muestra qué migraciones están pendientes o aplicadas.
- `npm run db:migrate:validate` valida IDs, archivos requeridos y metadatos sin conectarse a PostgreSQL.
- `npm run db:upgrade:preflight` inspecciona historial y checksums de una DB existente sin aplicar migraciones; falla cerrado si el historial no coincide con el catálogo.
- `npm run db:migrate:reset` baja todo y vuelve a subir desde cero.

## Rollback

La primera migración (`0001_initial_schema`) tiene rollback completo:

- `users`
- `events`
- `registrations`
- `staff`
- `staff_locations`
- `scans`
- `audit_logs`
- `email_jobs`

El rollback deja `schema_migrations` disponible para seguir usando el runner, y elimina la extensión `pgcrypto` junto con el resto del esquema de la aplicación.

## Nota operativa

Una base vacía se reconstruye con:

```bash
npm run db:migrate
```

La API se inicia por separado con `npm run start`; nunca migra durante startup.
Para una DB existente, política V1: backup, preflight, revisión del historial,
aprobación del plan, migrate explícito y smoke checks. No ejecutar desde 0001
para corregir un historial incierto. La migración histórica 0044 contiene
comportamiento destructivo; solo se recorre en una DB fresca y desechable
protegida por los guards. No se debe ejecutar ciegamente sobre una DB existente.

Eso es suficiente para levantar desde cero la estructura completa del esquema actual.

El catálogo rechaza IDs duplicados, carpetas sin `up.sql` y migraciones reversibles sin `down.sql`. Las migraciones declaradas irreversibles se aplican normalmente, pero el rollback se detiene antes de ejecutar una operación destructiva.
