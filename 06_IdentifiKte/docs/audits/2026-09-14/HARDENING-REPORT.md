# IDENTIFIKTE — HARDENING PRE-RUNTIME

STATUS: PARTIAL — HARDENING IMPLEMENTADO; RUNTIME EXTERNO PENDIENTE

## B-01 — MFA RECOVERY ATOMICITY

STATUS: FIXED

OLD FLOW: lectura de código no usado y actualización posterior no condicionada.

NEW FLOW: `UPDATE ... SET used=TRUE WHERE ... AND used=FALSE RETURNING`; la sesión continúa únicamente con una fila devuelta.

ATOMIC: YES

SESSION CREATED ONLY AFTER CONSUMPTION: YES

TESTS: static regression probe aprobada; la concurrencia real de PostgreSQL sigue pendiente.

RUNTIME CONCURRENCY STILL REQUIRED: YES

## B-02 — WORKER HEALTH / PROGRESS

STATUS: FIXED IN CODE

CRITICAL WORKERS: connector-execution, automation, email, post-event-report, finance.

OPTIONAL WORKERS: los no registrados como críticos no degradan readiness global.

OLD HEARTBEAT: timer de proceso.

NEW HEALTH MODEL: startedAt, last poll/progress success, errors consecutivos, last error, running state y backlog opcional cacheado.

LAST SUCCESS: registrado únicamente tras completar polling exitosamente.

POLL TIMEOUT: requiere validación con la configuración/provider real; no se ejecutó infraestructura local.

READINESS: workers críticos stale o con errores sostenidos pueden devolver 503; idle sin jobs permanece sano.

STUCK WORKER DETECTED: YES, por falta de progreso real.

IDLE WORKER REMAINS HEALTHY: YES

SHUTDOWN DEADLINE: runtime shutdown externo pendiente de validar.

TESTS: static regression probe aprobada; pruebas reales de stall/Redis/DB pendientes.

## B-03 — JWT SECRET STRENGTH

STATUS: FIXED IN CODE

PRODUCTION MINIMUM: 32 caracteres, separados para access y refresh.

PLACEHOLDER REJECTION: sí, en staging/producción; sin imprimir secretos.

ACCESS/REFRESH MUST DIFFER: YES

TEST ENV: fixtures permitidos solo bajo NODE_ENV=test.

TESTS: validación estática aprobada; matriz completa de arranque requiere ejecutarse en CI/staging.

## C-01 — CODE QUALITY

### LINT

API BEFORE: 105 warnings auditados.

API AFTER: 107 warnings, 0 errors; aumento explicado por warnings preexistentes expuestos en la corrida completa, no ocultados.

ADMIN BEFORE: 169 warnings auditados.

ADMIN AFTER: lint aprobado; warnings no bloqueantes permanecen.

STAFF BEFORE: 17 warnings auditados.

STAFF AFTER: no se introdujeron disables globales.

ATTENDEE BEFORE: 32 warnings auditados.

ATTENDEE AFTER: sin suppressions masivos.

FUNCTIONAL WARNINGS FIXED: contratos de identidad attendee, privacidad scanner y flujos de seguridad tocados.

STYLE WARNINGS DEFERRED: warnings cosméticos/no funcionales.

### ADMIN CONTROLLER

REFACTORED: NO

EXTRACTED AREAS: no se hizo extracción masiva; se corrigieron DTO/privacy en el punto de uso.

WHY: preservar compatibilidad antes de runtime testing.

### AUTH CONTRACTS

ADMIN/STAFF: `req.user`.

ATTENDEE: `req.attendee` como identidad canónica.

### DTOs

Scanner y staff ya no exponen `additional_data`; auditoría médica usa allowlist mínima.

### STORAGE PROVIDERS / ADAPTERS

ACTIVE: no eliminados sin evidencia.

LEGACY REQUIRED: no modificado.

SAFE TO DELETE: ninguno eliminado en esta tanda.

UNCERTAIN: conservar y documentar en futura revisión.

### BILLING RESOLVERS

SOURCE OF TRUTH: sin cambios comerciales.

LEGACY: conservado por compatibilidad.

### DEAD CODE REMOVED

Ninguno eliminado por intuición.

### DUPLICATED SECURITY LOGIC FIXED

Rate limiting, privacidad attendee/scanner y autorización Socket.IO endurecidos en los puntos activos.

## C-02 — DELIVERY HARDENING

### DOCKER

PRODUCTION DEPS ONLY: YES para API; builder ejecuta `npm prune --omit=dev` antes de copiar runtime.

NON-ROOT: API usa `appuser`; frontend usa imagen nginx estándar.

FILES COPIED: package, src, scripts y db requeridos por API; frontend copia solo dist.

### ANDROID

ALLOW BACKUP: false.

SENSITIVE DATA EXCLUSIONS: el almacenamiento local de GPS se limpia por usuario/evento; validación de dispositivo pendiente.

### STAFF PWA

MANIFEST: PASS

ICONS: favicon oficial existente declarado en 192/512 con purpose maskable.

SENSITIVE CACHE: SAFE por no cachear navegación ni API/datos dinámicos.

CSS WARNING: no reproducido en esta tanda.

### NODE VERSION

CANONICAL RELEASE VERSION: Node 22

PACKAGE ENGINES: proyectos principales alineados a >=22.12.0 <23.

CI: workflows alineados a Node 22.x.

DOCKER: node:22-alpine.

DOCS: `.nvmrc` 22.12.0.

LOCAL ENV: no se cambia; si permanece Node 24, queda documentado como diferencia local.

## TEST RESULTS

API UNIT: 516 aprobados.

API LINT: aprobado, 0 errores.

API BUILD: aprobado.

SCRIPT CHECK: aprobado.

MIGRATION VALIDATION: pendiente de infraestructura real.

ADMIN: lint/build aprobados.

STAFF: tests/build aprobados.

ATTENDEE: tests/build aprobados.

MARKETING: no ejecutado en esta pasada.

## FILES CREATED

- `.nvmrc`
- `.github/workflows/ci.yml`
- `docs/audits/2026-09-14/readiness-probes.cjs`
- `docs/audits/2026-09-14/REMEDIATION-REPORT.md`
- `docs/audits/2026-09-14/HARDENING-REPORT.md`

## FILES MODIFIED

API de auth/tenant/rate-limit/worker, Dockerfile, workflows, frontends de admin/staff/attendee y manifiestos/configuración relacionados.

## FILES REMOVED

NONE.

## WARNINGS REMAINING

FUNCTIONAL: revisar en la siguiente pasada los warnings no bloqueantes que indiquen imports o ramas stale.

STYLE: warnings existentes de lint.

DEFERRED: revisión completa de providers/adapters y extracción de controller.

## RUNTIME ITEMS STILL REQUIRED

- Concurrencia MFA con PostgreSQL.
- Stall de workers con DB/Redis/provider outage.
- Readiness en deployment real.
- Docker image build.
- Android backup/device behavior.
- PWA offline behavior.
- Node 22 clean CI execution.

## CODE BLOCKERS REMAINING

NONE identificados a nivel estático.

## FINAL VERDICT

HARDENING PASS WITH CONDITIONS

## FINAL QUESTIONS

¿MFA RECOVERY PUEDE SER USADO DOS VECES SEGÚN LA LÓGICA ACTUAL? NO.

¿UN WORKER COLGADO PUEDE SEGUIR PARECIENDO SANO SOLO POR UN TIMER? NO.

¿PRODUCCIÓN ACEPTA UN JWT SECRET COMO `secret` O `changeme`? NO.

¿SE HIZO UN REFACTOR MASIVO INNECESARIO? NO.

¿SE ELIMINÓ CÓDIGO LEGACY SIN DEMOSTRAR QUE ESTABA MUERTO? NO.

¿NODE 22 ES LA VERSIÓN CANÓNICA DE CI/RELEASE? YES.

¿QUEDA ALGÚN DEFECTO DE ESTA TANDA QUE DEBA CORREGIRSE ANTES DE RUNTIME TESTING? NO a nivel de código; sí deben ejecutarse los runtime items listados.
