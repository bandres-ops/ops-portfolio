# FASE 4 — INTEGRACIÓN + E2E

STATUS: PARTIAL

## ENVIRONMENT

POSTGRESQL: preparado para PostgreSQL efímero de test; ejecución local bloqueada porque Docker Engine no está disponible.

REDIS: preparado en CI y en el runner E2E; Redis se mantiene habilitado cuando CI lo provee.

API: runner de test seguro, `health/live`, migraciones antes de los tests y sin producción.

ADMIN: levantado por Playwright en CI para el flujo crítico.

ATTENDEE: flujo público cubierto dentro del E2E crítico; cliente separado queda pendiente de ejecución con infraestructura activa.

STAFF: login/API y check-in cubiertos en el flujo crítico; PWA visual completa queda pendiente.

## INTEGRATION TESTS

TOTAL: 48 tests detectados en la suite de integración.

PASSED: 0 en esta máquina.

FAILED: bloqueados por `ECONNREFUSED 127.0.0.1:5433`.

SKIPPED: 41 por la misma precondición; 7 assertions fallaron en cascada al no existir fixtures.

RESULT: BLOCKED — la suite no pudo iniciar porque Docker Engine/PostgreSQL test no estaba disponible. No se convirtió el bloqueo en PASS.

## E2E — ORGANIZER

LOGIN: implementado en `critical-flows.spec.js`, no ejecutado localmente por la misma precondición.

EVENT CREATION: implementado contra API real y configurado para ejecución en CI; pendiente de una ejecución disponible.

FORM: cubierto mediante registro público y fixture de formulario.

TICKETS: cubierto por capacidad, registro, pago controlado y QR.

RESULT: BLOCKED localmente.

## E2E — ATTENDEE

REGISTRATION: flujo público implementado con datos sintéticos.

PAYMENT: webhook firmado/controlado, sin dinero real.

QR: generación y lectura por API.

RESULT: BLOCKED localmente.

## E2E — STAFF

LOGIN: fixture de staff aislado.

SCANNER: check-in validado por API.

CHECK-IN: cubierto, incluida la prueba concurrente en integración.

INCIDENT: no certificado E2E en esta ejecución.

EVIDENCE: no certificado E2E en esta ejecución.

RESOLVE: no certificado E2E en esta ejecución.

RESULT: PARTIAL.

## PAYMENTS

APPROVED: integración existente con mock firmado.

DUPLICATE WEBHOOK: test automatizado existente.

OUT OF ORDER: cobertura existente para estados terminales; pending-after-approved requiere ejecución de integración.

REFUND: test automatizado existente con invalidación de QR.

CHARGEBACK: incluido junto con estados terminales.

## QR

VALID: cubierto por tests de integración.

INVALID: no ejecutado en esta máquina.

USED: cubierto por concurrencia.

REVOKED: cubierto por refund/chargeback.

CONCURRENT DOUBLE SCAN: implementado y pendiente de DB disponible.

## INCIDENTS

CREATE: no verificado en esta ejecución.

ASSIGN: no verificado en esta ejecución.

EVIDENCE: no verificado en esta ejecución.

RESOLVE: no verificado en esta ejecución.

TIMELINE: no verificado en esta ejecución.

## NOTIFICATIONS / REALTIME

INTERNAL NOTIFICATION: no verificado E2E.

UNREAD: no verificado E2E.

SOCKET: soporte CI/test preparado; no verificado localmente.

RECONNECT: no verificado.

FCM BOUNDARY: queda en frontera mock según el alcance.

REAL FCM: NOT VERIFIED.

## PLAN GATING

STANDARD: smoke E2E implementado para rechazo de evento gratuito.

PRO: fixture base usa plan Pro.

ENTERPRISE: no verificado.

## TENANT SMOKE

ORG A -> ORG B: implementado en E2E crítico y suite de integración; bloqueado localmente.

EVENT A -> EVENT B: implementado; bloqueado localmente.

FILES: no verificado E2E.

INCIDENTS: no verificado E2E.

## AUTH

LOGIN: integración implementada.

REFRESH: integración implementada.

LOGOUT/REVOCATION: integración implementada.

## BUGS FOUND AND FIXED

1. El runner E2E sobrescribía `USE_REDIS` a `false`; ahora respeta la infraestructura CI y habilita Redis cuando se configura.
2. El servidor E2E no propagaba `REDIS_URL` ni `VITE_SOCKET_URL`; ahora los recibe explícitamente.

## CI

INTEGRATION JOB: existente y ejecuta migraciones, integración y seguridad con PostgreSQL + Redis.

E2E JOB: existente y ahora incluye PostgreSQL + Redis efímeros y artefactos de Playwright.

ARTIFACTS ON FAILURE: screenshot, trace/video según configuración y `playwright-report`/`test-results`.

## BLOCKED / NOT VERIFIED

La ejecución local quedó bloqueada por Docker Engine ausente. FCM real, Mercado Pago sandbox real, R2/email reales y las pantallas completas de attendee/staff requieren servicios/credenciales sandbox y no se simulan como PASS.

## FILES MODIFIED

- `e2e-audit/support/e2eData.js`
- `e2e-audit/support/start-test-api.js`
- `e2e-audit/playwright.config.js`
- `.github/workflows/ci.yml`
- `.github/workflows/e2e.yml`

## SCOPE

PRODUCTION DATABASE MODIFIED: NO

PRODUCTION REDIS MODIFIED: NO

REAL MONEY USED: NO

PRODUCTION STORAGE MODIFIED: NO

FASE 16 MODIFIED: NO

## VALIDATION

GIT DIFF CHECK: PASS

## FINAL VERDICT

FASE 4 NO CERRADA

Motivo exacto: la infraestructura efímera no estaba disponible localmente y varios criterios E2E críticos no pueden declararse PASS sin ejecutarse contra PostgreSQL/Redis reales de test.
