# Production readiness — Fase 1

Esta fase establece el gate reproducible de CI para el repositorio. No despliega, no usa servicios productivos y no modifica secretos, billing ni lógica comercial.

## Checks locales

Desde cada carpeta de aplicación:

```bash
cd identifikte-events-api && npm ci && npm run lint && npm run build && npm run test:unit
cd ../identifikte-admin && npm ci && npm run lint && npm run build
cd staff-mobile && npm ci && npm run lint && npm run build
cd ../../identifikte-attendee-web && npm ci && npm run lint && npm run build
cd ../identifikte-marketing && npm ci && npm run build
```

La integridad de migraciones se valida sin conectarse a una base:

```bash
cd identifikte-events-api
npm run db:migrate:validate
npx vitest run tests/unit/migrationCatalog.unit.test.js tests/unit/migrationState.unit.test.js
```

## Integración local

`docker compose up --build` levanta PostgreSQL, Redis, la API y el admin con credenciales exclusivamente locales. La API aplica migraciones al iniciar. Para apagarlo: `docker compose down`.

La suite de integración usa PostgreSQL efímero en el CI y Redis local como service; no depende de Neon, Upstash ni otros servicios externos.

## Política de migraciones

- Cada carpeta moderna debe tener un ID único (`0001`, `0026b`, `0091a`, etc.). IDs repetidos hacen fallar la validación antes de conectar a la base.
- `up.sql` siempre es obligatorio.
- `down.sql` es obligatorio salvo que exista `metadata.json` con `reversible: false` y un `reason` no vacío.
- Una migración irreversible está permitida para aplicar, pero el rollback se detiene de forma segura antes de ejecutarla.
- La colisión histórica `0091` se resolvió renombrando la migración de automatizaciones a `0091a_organization_scoped_automations_v1`. Si una base externa ya registró el nombre antiguo, debe hacerse una reconciliación explícita antes de ejecutar migraciones.

## Staff mobile

`identifikte-admin/staff-mobile` continúa siendo una PWA mantenida y no una segunda APK. Tiene sus propias dependencias, lockfile, lint y build. La APK oficial sigue perteneciendo a `identifikte-admin` y su workflow no se modifica en esta fase.

## CI

`.github/workflows/ci.yml` corre en pull requests y pushes a `main`, con jobs de API, migraciones, admin, attendee web, staff/attendee mobile, E2E crítico y auditoría de dependencias. `deploy-prep.yml` solo prepara artefactos manualmente; no representa un deploy automático.
