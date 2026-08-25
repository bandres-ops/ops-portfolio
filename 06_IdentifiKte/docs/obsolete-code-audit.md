# Auditoría de código, configuración y dependencias obsoletas

Fecha de revisión: 2026-08-24.

## Criterio

Un elemento solo se considera `SAFE_TO_DELETE` cuando no tiene imports, referencias dinámicas, uso en rutas/builds, compatibilidad histórica requerida ni dependencia de infraestructura externa. Las migraciones históricas no se eliminan.

## Hallazgos

| Elemento | Clasificación | Evidencia | Decisión |
|---|---|---|---|
| `identifikte-admin` / `@zxing/browser` | SAFE_TO_DELETE | Solo estaba declarado en `package.json`; no existe import ni referencia dinámica. El scanner usa `@zxing/library`. | Eliminado en este checkpoint. |
| `identifikte-admin` / `@zxing/library` | STILL_USED | Importado por `src/pages/StaffScannerPage.jsx`. | Mantener. |
| `identifikte-admin` / `@capacitor/android` | STILL_USED | Referenciado por `android/capacitor.settings.gradle` y el proyecto Android. | Mantener. |
| `identifikte-admin` / `@capacitor-community/background-geolocation` | STILL_USED | Referenciado por Gradle y documentado en `docs/android-gps-background.md`. | Mantener. |
| `identifikte-events-api/src/services/billing/stripeAdapter.js` | FUTURE_STUB | Consumido por `billingService.js` como adapter futuro; no es el proveedor actual. | Mantener; no activar Stripe. |
| `src/services/storage/*Provider.js` | LIKELY_LEGACY | `BaseStorageProvider`, `LocalStorageProvider` y `S3StorageProvider` son aliases deprecated; la factory usa adapters. | Mantener temporalmente por compatibilidad de imports. |
| `src/migrations/*` y `db/migrations/*` | STILL_USED / HISTORICAL | Migraciones forman parte del historial y del bootstrap de DB. | No eliminar. |
| `.github/workflows/deploy.yml` | LEGACY CONFIRMADO | El workflow SSH/VPS ya fue retirado; Render es el deployment declarado y no existe `docker-compose.prod.yml`. | Ya eliminado en cambios previos; no recrear. |
| `docs/DISASTER_RECOVERY.md`, `docs/OBSERVABILITY_SETUP.md`, `docs/ROLLBACK_PROCEDURE.md` | LIKELY_LEGACY | Contienen procedimientos VPS/Compose que contradicen Render/Neon/Upstash/R2. | Mantener hasta revisión documental separada; no son código ejecutado. |
| `scripts/setup-firewall.sh` y `infra/pgbouncer/*` | UNKNOWN | Son infraestructura potencialmente útil fuera del deployment actual; no hay prueba de consumidor desde el repositorio. | Mantener y confirmar desde dashboards/operación. |
| Referencias `Starter`/`Business` | STILL_USED / LEGACY | Aparecen en migraciones históricas y validación explícita de compatibilidad; no aparecen como oferta nueva en el flujo comercial actual. | Mantener backend legacy; no reintroducir en UI nueva. |
| `check_legacy_passwords.js` | STILL_USED | Herramienta de auditoría de usuarios legacy, no mecanismo de autenticación. | Mantener. |
| `checkEmailExists`, `ticketTransferController`, `cashlessController`, uploads y OAuth | STILL_USED | Referenciados desde rutas backend, incluyendo clientes públicos/mobile. | No eliminar por búsqueda parcial. |
| TODO/FIXME y comentarios de implementación | UNKNOWN | Requieren revisión individual; algunos documentan deuda o compatibilidad y no prueban código muerto. | No eliminar automáticamente. |
| `prev_org_billing.jsx`, `_archive_scripts/*`, scripts de parche del root | UNKNOWN | Parecen snapshots/herramientas históricas, pero no se pudo demostrar que sean completamente prescindibles ni que no formen parte de un procedimiento local. | Mantener fuera del runtime; revisar en una limpieza separada. |

## Duplicaciones observadas

- Storage: aliases deprecated hacia adapters modernos; no hay evidencia suficiente para borrarlos sin romper imports externos.
- Billing: Mercado Pago es el flujo activo; Stripe permanece como abstracción futura explícita.
- Analytics, retención y ledger tienen servicios separados y no se identificó un duplicado seguro de eliminar en esta pasada.

## Dependencias sin uso textual

La única dependencia confirmada sin referencias de código/build fue `@zxing/browser`. Las referencias ausentes en `src` de Capacitor no son evidencia de desuso porque Android/Gradle las consume.

## Checkpoint

La eliminación de `@zxing/browser` debe validarse con build del admin, build del backend, unit tests, integration tests y E2E crítico. La integración requiere PostgreSQL de test en `127.0.0.1:5433`; si Docker Desktop no está disponible, el resultado debe clasificarse como bloqueo de entorno y no como suite verde.
