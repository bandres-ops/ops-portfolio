# FASE 7 — RESILIENCIA Y JOBS

STATUS: PARTIAL

## ASYNC ARCHITECTURE

JOBS IDENTIFIED: payment webhooks/receipts, email jobs, export/finance jobs, connector executions, automation executions, outbound webhook deliveries, post-event reports, reminder schedulers, operational reconciliation, retention y push best-effort.

DURABLE: payment state/QR, email queue, export jobs, connector executions, automation executions, outbound webhooks, post-event report deliveries, webhook receipts y audit/outbox records.

IN-MEMORY: polling loop state, scheduler timestamps, Socket.IO delivery y proceso actual del worker.

BEST-EFFORT: push FCM y eventos realtime; la notificación interna persistida y el estado de dominio no dependen de ellos.

## WORKERS

CLAIMING: PostgreSQL `FOR UPDATE SKIP LOCKED`, estado, attempt counter, lease/visibility timeout y worker id.

CONCURRENT WORKERS: PASS en pruebas existentes de claims/concurrencia.

STALE JOB RECOVERY: PASS en email, automation, connector y outbound delivery mediante detección de lease/updated_at.

POISON JOB: PASS por límites de intentos y estados finales FAILED/DEAD; requiere ejecución de integración con PostgreSQL para evidencia runtime.

GRACEFUL SHUTDOWN: PASS en lifecycle del email/connector worker: deja de reclamar, despierta el loop y espera el procesamiento en curso.

ROLLING RESTART: PARTIAL; los estados durables sobreviven, pero no se ejecutó un rolling restart con contenedores en este entorno.

## RETRIES

MAX ATTEMPTS: email 5; outbound 6; connector 6; automation usa límite definido por servicio; los estados agotados quedan consultables.

BACKOFF: PASS con backoff exponencial o ventanas crecientes según worker.

JITTER: PASS para connector retries; no agregado globalmente donde los jobs ya usan timestamps durables.

RETRYABLE CLASSIFICATION: timeout, reset/conexión, 429 y 5xx temporales.

NON-RETRYABLE CLASSIFICATION: payload inválido, 401/invalid grant, permisos y 4xx permanentes.

## IDEMPOTENCY

PAYMENTS: PASS por receipts, claves/constraints, transiciones monotónicas y webhooks duplicados/out-of-order cubiertos por tests.

QR/TICKETS: PASS en transiciones y concurrencia de scan existentes.

EMAIL: PASS por `organization_id + idempotency_key`; duplicado ambiguo de proveedor no puede prometer exactly-once.

PUSH: BEST-EFFORT; token inválido se revoca y la notificación interna permanece.

AUTOMATIONS: PASS por `automation_rule_id + idempotency_key`, claims y depth máximo de ejecución.

OUTBOUND WEBHOOKS: PASS por occurrence key, delivery unique, claim lease y attempts.

## DATABASE FAILURE

DB DOWN: PASS en manejo controlado unitario; integración real bloqueada porque Docker/servicio PostgreSQL no está disponible.

READINESS: NOT READY cuando el check de DB falla; liveness sigue disponible.

WORKERS: reintentan el polling con espera configurable y no deben descartar jobs durables.

RECOVERY: PARTIAL; pool/worker recovery no pudo demostrarse sin PostgreSQL ejecutable.

TRANSACTION CONSISTENCY: PASS en pruebas de concurrencia/transiciones existentes; requiere corrida DB para cierre.

## REDIS FAILURE

REDIS DOWN: el perfil staging exige Redis remoto/TLS y no usa fallback silencioso a memoria.

READINESS: NOT READY cuando Redis es obligatorio y no responde.

WORKERS: no se introduce Redis como fuente única de verdad para jobs críticos.

SOCKET.IO: realtime es delivery UX; los estados críticos permanecen en DB.

RECOVERY: PARTIAL; falta ejecutar Redis real/CI service container con stop/start.

## PAYMENTS

WEBHOOK DURABILITY: PASS en receipt/processing durable y pruebas de duplicados; integración de caída durante procesamiento no ejecutada localmente.

DUPLICATE: PASS.

OUT OF ORDER: PASS.

STATE TRANSITIONS: PASS; no se reactivan pagos/QR ante eventos viejos o refund.

RECONCILIATION: PARTIAL; no se demostró consulta real al proveedor en esta fase.

## EMAIL

PROVIDER FAILURE: PASS en cola durable y manejo de error.

RETRY: PASS.

MAX ATTEMPTS: PASS, 5 por defecto.

CORE FLOW PRESERVED: PASS; email no revierte pago ni transacción de dominio.

## PUSH

FCM FAILURE: PASS como degradación; el fallo no impide la operación principal.

INVALID TOKEN: PASS; se revoca el token inválido.

CORE FLOW PRESERVED: PASS.

## STORAGE

UPLOAD FAILURE: adapter propaga el error; no se marca un objeto disponible sin éxito de upload.

DB CONSISTENCY: PARTIAL; requiere test DB + storage double ejecutado.

ORPHAN HANDLING: NOT VERIFIED para la combinación object-created/DB-rollback; debe ejecutarse cleanup/reconciliation controlado.

RETRY: NOT VERIFIED como flujo integrado de upload.

## AUTOMATIONS

ACTION FAILURE: PASS con historial, clasificación y estado final.

RETRY: PASS con límite y timestamps durables.

DUPLICATE TRIGGER: PASS por clave de idempotencia.

RECURSION PROTECTION: PASS por `automation_depth` acotado en base de datos.

## SCHEDULED JOBS

MULTI-INSTANCE DUPLICATION: PASS a nivel de lock transaccional agregado para reminders y automation scheduler.

LOCKING: PostgreSQL `pg_try_advisory_xact_lock`; si otra instancia posee el lock, esa ejecución se saltea sin espera/busy loop.

## READINESS MATRIX

DB DOWN: NOT READY

REDIS DOWN: NOT READY cuando `USE_REDIS=true`

EMAIL DOWN: READY

FCM DOWN: READY

MERCADO PAGO DOWN: READY

R2 DOWN: READY parcial, con la operación de storage afectada

## TESTS

TOTAL: 512 tests unitarios ejecutados en la suite relacionada; la suite completa anterior registró 508 y se agregaron 4 contratos de Fase 7.

PASSED: 512

FAILED: 0

SKIPPED: integración DB/Redis no ejecutada localmente por falta de Docker Engine/servicios.

## BUGS FOUND AND FIXED

1. Se agregó lock advisory transaccional para evitar duplicación de schedulers entre instancias.
2. Se mantuvo la recuperación de jobs stale mediante leases/visibility timeout y límites de intentos.
3. Se agregó una suite dedicada de contratos de backoff, clasificación, jitter y límite de automation attempts.

## CI

RESILIENCE JOB: suite unitaria rápida existente + integration/E2E con PostgreSQL y Redis en CI; la matriz completa de stop/start debe ejecutarse en CI service containers.

RESULT: PASS para contratos unitarios; PARTIAL para fallas reales de dependencias por bloqueo de infraestructura local.

## BLOCKED / NOT VERIFIED

- Docker Engine local no disponible.
- DB/Redis down→recovery real y rolling restart no ejecutados.
- Storage orphan cleanup integrado no verificado.
- Reconciliación real de Mercado Pago no ejecutada.

## FILES MODIFIED

- `identifikte-events-api/src/services/eventReminderScheduler.js`
- `identifikte-events-api/src/services/automationCommunicationScheduler.js`
- `identifikte-events-api/tests/unit/phase7Resilience.unit.test.js`
- `docs/production-readiness-phase-7.md`

## MANUAL ACTION REQUIRED

1. Ejecutar la suite de integración con PostgreSQL/Redis service containers en CI.
2. Repetir cada worker con stop/start y conservar job id, attempt, estado y error sanitizado.
3. Verificar storage cleanup y reconciliación de pagos con doubles/proveedores sandbox, nunca producción.

## SCOPE

PRODUCTION DATABASE MODIFIED: NO

PRODUCTION REDIS MODIFIED: NO

PRODUCTION EXTERNAL SERVICES MODIFIED: NO

REAL MONEY USED: NO

FASE 16 MODIFIED: NO

## VALIDATION

GIT DIFF CHECK: PASS.

## FINAL VERDICT

FASE 7 NO CERRADA

Motivo exacto: los contratos, límites, locks y degradaciones están implementados y la suite unitaria pasa, pero las pruebas exigidas de DB/Redis down→recovery, restart/rolling restart y storage orphan cleanup requieren infraestructura de integración que no está disponible localmente y aún no tienen evidencia CI de esta fase.
