# FASE 6 — INTEGRACIONES EXTERNAS REALES

STATUS: PARTIAL

## ENVIRONMENT

La verificación está diseñada exclusivamente para `APP_ENV=staging` o `APP_ENV=test`. El smoke test exige `EXTERNAL_SMOKE_CONFIRM=YES_STAGING_EXTERNAL_SMOKE` y no acepta URLs locales ni credenciales productivas. No se ejecutó ningún llamado real desde este entorno porque no hay credenciales sandbox/staging verificadas.

## MERCADO PAGO

- PASS: cliente, timeout, manejo de errores, firmas de webhook, idempotencia y estados terminales cubiertos por código y pruebas de integración/borde.
- NOT VERIFIED: llamada sandbox real, preferencia, pago aprobado/pending, webhook real, QR y refund.
- El smoke test realiza únicamente `GET /users/me` cuando existe un token explícitamente declarado como sandbox/test.

## REDIS / UPSTASH

- PASS: configuración exige URL remota y TLS en staging/production; no hay fallback localhost en esos perfiles.
- NOT VERIFIED: conexión real a Upstash, `PING`, `SET/GET`, expiración y reconexión.

## FIREBASE / FCM

- PASS: registro/revocación tenant-aware y fallback durable de notificaciones.
- NOT VERIFIED: aceptación real de FCM ni entrega visible en un dispositivo Android staging. El reporte debe separar ambos resultados.

## R2 / STORAGE

- PASS: adaptadores R2/S3, URLs firmadas con expiración acotada y autorización de descarga privada.
- NOT VERIFIED: bucket staging real. El smoke test usa una clave temporal, verifica PUT/HEAD/GET/signed URL/DELETE y limpia el objeto.

## EMAIL

- PASS: cola durable, idempotencia y backoff existentes.
- PASS: staging ahora usa `APP_ENV` y bloquea todo destinatario no incluido en `STAGING_EMAIL_ALLOWLIST`.
- NOT VERIFIED: entrega real en proveedor/sink staging. El smoke test exige allowlist y `EXTERNAL_EMAIL_SMOKE=true`.

## OUTBOUND WEBHOOKS

- PASS: HTTPS, bloqueo SSRF por DNS, sin redirects, timeout, firma HMAC, leases, reintentos y estado DEAD están implementados y cubiertos por pruebas.
- NOT VERIFIED: endpoint externo controlado real.

## OTHER EXTERNAL CONNECTORS

No se habilitaron conectores externos adicionales en esta fase.

## RETRIES / FAILURES

PASS en las pruebas unitarias y de integración existentes para idempotencia de pagos, concurrencia de tickets/scans, reintentos de webhooks, backoff de emails y errores seguros.

## CI

La suite crítica de backend/E2E queda en CI con PostgreSQL y Redis efímeros. El smoke externo es opt-in y puede ejecutarse con `npm run external:smoke`; con `REQUIRE_EXTERNAL_SMOKE=true` falla si falta cualquier dependencia real.

## BLOCKED / NOT VERIFIED

- No hay credenciales reales de staging/sandbox disponibles en el workspace.
- Docker Engine no está disponible localmente para levantar PostgreSQL/Redis.
- La entrega FCM requiere un dispositivo/token staging y confirmación humana.
- La entrega de email requiere proveedor/sink y buzón allowlisted.

## BUGS FOUND AND FIXED

Se corrigió el fail-safe de email: antes se consultaba `NODE_ENV=staging`, pero el perfil definido usa `NODE_ENV=production` junto con `APP_ENV=staging`, por lo que el bloqueo podía no aplicarse. Ahora `APP_ENV` es la fuente de verdad y la entrega real requiere allowlist explícita.

## FILES MODIFIED

- `identifikte-events-api/src/config/env.js`
- `identifikte-events-api/src/services/emailTransport.js`
- `identifikte-events-api/scripts/external-integration-smoke.js`
- `identifikte-events-api/package.json`
- `identifikte-events-api/.env.staging.example`
- `docs/production-readiness-phase-6.md`

## SCOPE

No se tocaron producción, rutas, autenticación, lógica de negocio ni credenciales. No se enviaron pagos, reembolsos, emails, push ni webhooks reales.

## VALIDATION

- `node --check scripts/external-integration-smoke.js`: PASS.
- `npm run lint`: PASS, con warnings preexistentes de `no-unused-vars` y sin errores.
- Suite unitaria relacionada: 112 archivos / 508 tests PASS.
- Smoke externo: 0 PASS, 5 BLOCKED, 0 FAIL; bloqueado hasta disponer de configuración staging/sandbox.

## FINAL VERDICT

FASE 6 NO CERRADA. El código y los guardrails están preparados, pero la aceptación de integraciones reales requiere ejecutar el smoke test contra servicios sandbox/staging provisionados y conservar la evidencia de cada proveedor.
