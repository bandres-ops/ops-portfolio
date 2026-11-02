# IdentifiKte V1 — release operations runbook

Estado de referencia: HEAD `77b88a3425af2ee52752828a9163eca827101ff6`.
Este runbook define la preparación del primer release. No confirma la
configuración activa de Render, Neon, Upstash, R2 o Resend.

## Alcance del release

V1 contiene Events API, Admin web, Staff scanner/PWA, Attendee web/PWA,
PostgreSQL y almacenamiento persistente. Redis/Socket.IO se usan cuando se
habilitan; para el primer despliegue se recomienda Redis TLS habilitado. Email
es una integración opcional al arranque, pero se necesita un proveedor para
completar los flujos que envían correo. OSRM y card printing son opcionales y
deben permanecer deshabilitados hasta configurar su dependencia. Mercado Pago
no es requisito del RC: configurar `PAYMENTS_ENABLED=false` mientras no haya
una cuenta operativa propia.

No forma parte de V1: public signup, QR digital permanente, self-service de
profile claim, asociación automática attendee↔identity, imposición A4/Letter,
assets custom de carnet, NFC/Wallet y asientos numerados. El QR permanente P1
es distinto: se emite/valida en los flujos autorizados de scanner y requiere
validación online; no se presenta como QR de evento offline.

## Matriz de configuración

`required` significa requerido por el código o por el servicio indicado.
`NO safe default` significa que el operador debe decidirlo explícitamente.
Todos los valores sensibles se generan fuera del repositorio y viven en el
gestor de secretos del entorno (Render para la aplicación; GitHub Actions para
workflows).

| Variable | LOCAL/TEST | STAGING | PRODUCTION | Default seguro / clase |
|---|---|---|---|---|
| `NODE_ENV` | `development` / `test` | `production` | `production` | Requerido; Node `production` siempre activa política productiva. |
| `APP_ENV` | `development` / `test` | `staging` | `production` | Recomendado explícito; no dejar autoridad ambiental implícita. |
| `PORT` | requerido | requerido | requerido | No safe default en proceso API. |
| `DATABASE_URL` | DB local aislada | DB dedicada | DB productiva dedicada | Requerido; secreto externo, nunca compartir entre entornos. |
| `JWT_SECRET` | requerido, test-only | generado, fuerte | generado, fuerte | Requerido; secreto distinto del refresh. |
| `JWT_REFRESH_SECRET` | requerido, test-only | generado, fuerte | generado, fuerte | Requerido y distinto de `JWT_SECRET`. |
| `FRONTEND_URL` | URL local | URL HTTPS de attendee | URL HTTPS de attendee | Requerido; URL pública. |
| `ADMIN_FRONTEND_URL` | opcional | URL HTTPS admin | URL HTTPS admin | Default: `FRONTEND_URL`; definir si son orígenes separados. |
| `CORS_ALLOWED_ORIGINS` | opcional | requerido explícito | requerido según dominios | Lista de orígenes HTTPS; NO usar `*`. |
| `PAYMENTS_ENABLED` | `false` recomendado | `false` para QA | `false` para V1 inicial | Default `false`; sólo `true` con aprobación de pagos. |
| `MERCADOPAGO_ACCESS_TOKEN` | feature-gated | feature-gated | feature-gated | Sin default; requerido sólo con pagos activos. |
| `MERCADOPAGO_WEBHOOK_URL` | feature-gated | feature-gated | feature-gated | URL pública HTTPS; sólo con pagos activos. |
| `MERCADOPAGO_WEBHOOK_SECRET` | feature-gated | feature-gated | feature-gated | Secreto requerido con pagos activos en staging/prod. |
| `MERCADOPAGO_CLIENT_ID/SECRET` | opcional | feature-gated OAuth | feature-gated OAuth | Sin default seguro; sólo si se habilita OAuth MP. |
| `USE_REDIS` | `false` si proceso único | `true` | `true` recomendado | Test/dev default efectivo `true`; fijar explícitamente. |
| `REDIS_URL` | local opcional | requerida si Redis activo | requerida si Redis activo | URL TCP `rediss://` en staging/prod; secreto externo. No REST URL. |
| `RESEND_API_KEY` | opcional/mock | requerido para smoke de email | requerido para flujos de correo | Feature/config-gated; secreto externo. SMTP completo es alternativa. |
| `SMTP_HOST/PORT/USER/PASS/FROM` | opcional | sink/sandbox | opcional si Resend | Sin default seguro; no combinar credenciales de entornos. |
| `EMAIL_ENABLED` | default `false` | sólo permite validar provider al encenderlo | no es switch global de entrega | No asumir que desactiva todos los flujos. Provider ausente devuelve error al enviar. |
| `STORAGE_PROVIDER` | `local` permitido | `r2`/`s3` explícito | `r2`/`s3` explícito | Staging/prod rechaza ausente o `local`; NO safe default. |
| `STORAGE_BUCKET` | MinIO/local opcional | bucket dedicado | bucket dedicado | Requerido para adapter remoto; privado por defecto. |
| `STORAGE_ENDPOINT/REGION` | según proveedor | endpoint staging | endpoint prod | R2 requiere endpoint y región `auto`; S3 región real. |
| `STORAGE_ACCESS_KEY/SECRET_KEY` | sólo local fake | secret del bucket staging | secret del bucket prod | Generados por Cloudflare/AWS; nunca reutilizar. |
| `STORAGE_PUBLIC_URL` | opcional | opcional | opcional | URL pública sólo si la exposición está diseñada; sin default. |
| `MFA_ENCRYPTION_KEY` | opcional si MFA apagado | requerida si MFA se activa | requerida si MFA se activa | Generar 32+ bytes; al faltar, operaciones MFA fallan explícitamente. |
| `CARD_PRINT_VAULT_KEY` | test-only opcional | requerida si impresión se activa | requerida si impresión se activa | Clave aleatoria de 32 bytes Base64; sin default; pérdida invalida jobs temporales. |
| `CONNECTOR_CREDENTIALS_ENCRYPTION_KEY` | opcional en dev/test | requerida | requerida | Clave de 32 bytes; actualmente exigida en startup no-dev/test. |
| `CONNECTOR_CREDENTIALS_KEY_VERSION` | default `v1` | fijar `v1` | fijar `v1` | Metadato; no habilita por sí mismo rotación dual-key. |
| `OAUTH_CONNECTOR_CALLBACK_URL` | opcional | HTTPS si OAuth activo | HTTPS si OAuth activo | Feature-gated; URL callback pública registrada con el proveedor. |
| `SENTRY_DSN` | opcional | opcional | recomendado | URL externa de telemetría; ausente deshabilita Sentry. |
| `ROUTING_PROVIDER/URL/TIMEOUT_MS` | OSRM opcional | opcional | opcional | Timeout default 10 s; provider ausente da 503 sólo al calcular ruta. |
| `TRUST_PROXY_HOPS` | default 1 | confirmar topología | confirmar topología | Default 1, no asumir correcto detrás de Cloudflare+Render. NO adivinar. |
| `METRICS_BEARER_TOKEN` | opcional local | opcional | opcional, recomendado si acceso remoto | Generado si se expone; `/metrics` también restringe IP privada. |
| `PUBLIC_API_URL` | opcional | URL API staging | URL API prod | URL pública usada para links/archivos. |
| `RETENTION_*` | defaults conservadores | fijar tras política | fijar tras política | No habilitar workers de borrado sin aprobar períodos y dry-run. |

Secrets de workflows, separados de Render:

| Variable | Uso | Regla |
|---|---|---|
| `BACKUP_DATABASE_URL` | `pg_dump` programado | Secret GitHub Actions; acceso de lectura dedicado; versión PostgreSQL cliente compatible con servidor. |
| `R2_ACCOUNT_ID`, `R2_BUCKET_NAME` | endpoint/bucket backup privado | Configuración GitHub Actions por entorno; sin wildcard público. |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | upload/download workflows | Secrets de Actions con permisos mínimos al bucket de backup; no reutilizar keys runtime de uploads. |
| `RESTORE_DATABASE_URL` | restore test workflow | La acción actual fija un endpoint efímero de service local; no necesita secret de destino. |

## Validaciones clasificadas

### Validable localmente ahora

- Configuración sin MP, checkout gratuito, rechazo de checkout pago/webhook y
  readiness con pagos deshabilitados.
- Migración fresca de 128 versiones, preflight read-only y restore drill local
  con datos sintéticos.
- Tenant/RLS, ownership/transfer, publicaciones públicas, scanner, P1 online,
  offline wallet y card printing mediante suites unitarias/integración.
- Builds web/API, auditorías npm runtime, sanitización de logs, y degradación
  de OSRM/Redis/email mediante mocks o servicios locales efímeros.

### Requiere configuración o infraestructura real

- Estado y versión real de PostgreSQL/Neon; backup schedule, PITR/retención y
  restore de un backup reciente aislado.
- Render start/pre-deploy/health/instances/proxy hops; Redis TLS/HA; bucket,
  permisos, lifecycle y cuotas R2; Resend domain/deliverability; Sentry.
- Verificar que el workflow `postgres-backup-r2.yml` use un `pg_dump` compatible
  con la versión real del servidor y que la ejecución diaria finalice bien.
- RPO/RTO reales, alertas a responsables, observabilidad y smoke de correo.

### Requiere autorización posterior de staging/deploy

- Configurar secretos reales o conectar servicios remotos; desplegar, migrar,
  enviar email, configurar DNS/CORS/WAF, validar callbacks o realizar smoke
  contra staging/prod. Nada de esto se ejecutó en esta fase.

### Deferred; no bloquea V1 si permanece deshabilitado

- Mercado Pago, signup público, QR permanente digital/self-service claim,
  asociación automática identity, A4/Letter/imposición, assets custom,
  NFC/Wallet y asientos numerados.

## Storage persistente

El adapter se usa para uploads de organización/evento (logos, imágenes y
adjuntos), archivos/evidencia privada de incidentes, QR/adjuntos de registro,
artefactos privados de informes y otros objetos gestionados por `/uploads`.
El filesystem local no es durable entre instancias. `NODE_ENV=production`
fuerza política productiva aunque `APP_ENV=development`; en staging/prod la
configuración falla si `STORAGE_PROVIDER` falta o vale `local`.

Checklist R2/S3 antes de producción:

1. Crear bucket separado por entorno, privado, sin ACL pública; limitar keys y
   permisos al bucket/prefijos necesarios.
2. Guardar credentials en el secret store, distintas para staging/prod, con
   permisos mínimos de listar/leer/escribir/borrar sólo cuando se requiera.
3. Confirmar endpoint/region, ownership y comportamiento de URLs públicas. Los
   archivos privados deben pasar por proxy autenticado o URL firmada de vida
   limitada; nunca habilitar lectura pública del bucket completo.
4. CORS no es necesario para el flujo proxied actual; si se habilita upload
   directo desde navegador, permitir sólo orígenes y métodos concretos.
5. Probar upload, lectura, autorización cross-tenant y borrado en staging con
   objetos sintéticos. Aprobar lifecycle/cleanup antes de configurarlo.
6. Backup de PostgreSQL no incluye los objetos R2. Definir backup/versionado y
   retención de objetos junto con la base; no aplicar lifecycle al prefijo de
   uploads activos.

## Backup, retención y recuperación

El workflow `postgres-backup-r2.yml` está programado a las 02:00 UTC y puede
ejecutarse manualmente. Usa `BACKUP_DATABASE_URL`, crea dump custom sin
owners/privileges, valida el archivo local, calcula SHA-256, sube dump y
sidecar a R2 privado y comprueba existencia/tamaño remoto. Un job fallido debe
ser tratado como backup fallido; revisar notificación de GitHub Actions y
escalar al responsable. El workflow no define alerta externa ni comprueba el
contenido remoto descargándolo tras la subida.

No existe en repo una regla de lifecycle R2 ni retención Neon verificable. La
retención efectiva queda pendiente de dashboard y política aprobada. Objetivo
de RPO derivado de frecuencia: hasta aproximadamente 24 h sólo si el backup
diario y la recuperación nativa de Neon están configurados y saludables; el
RPO productivo observado sigue UNKNOWN. El RTO productivo sigue UNKNOWN.

Se completó un restore drill LOCAL: DB fuente y destino PostgreSQL 16
independientes dentro de un contenedor efímero, migraciones completas, una fila
synthetic-only, `pg_dump`, checksum y restore tras validar el guard 9B. Schema
requerido, 128 records y fixture coincidieron. **LOCAL RESTORE DRILL TIME: 3.2
segundos.** No es un RTO productivo. El primer intento con cliente 17/servidor
15 falló por incompatibilidad de `transaction_timeout`; se repitió con
herramientas y servidor 16.

Gate de recuperación productiva: antes de declarar recuperabilidad operativa,
restaurar un backup real reciente en un destino aislado, expresamente
autorizado, medir duración y validar aplicación/datos. Esa prueba no se hizo.

## Runbook de migración para DB existente

1. Identificar target por host/puerto/database/usuario desde el secret store;
   comparar con el entorno de servicio. Nunca imprimir password.
2. Coordinar ventana y tomar backup PostgreSQL. Confirmar checksum y legibilidad
   (`db:backup:verify`) y preservar el artefacto.
3. Ejecutar `npm run db:upgrade:preflight` con `DATABASE_URL` apuntando al
   target. Es read-only; revisar target sanitizado, aplicadas, pendientes,
   checksum y estado de 0044.
4. Si historial vacío, desconocido, no contiguo, checksum divergente o duda
   alrededor de 0044: detenerse y escalar. No reparar el historial a mano.
5. Revisar el SQL pendiente y aprobar plan/backup explícitamente. No ejecutar
   cadena desde 0001 para reconciliar una DB existente.
6. Ejecutar `npm run db:migrate` como paso explícito y monitorear salida.
   `npm run start` sólo inicia API; no migra durante boot.
7. Iniciar API y comprobar `/health/live`, `/health/ready`; luego login,
   tenant, evento/registro gratuito, scanner y flujos habilitados.
8. Si falla después de aplicar migración, detener rollout si corresponde y
   preferir forward-fix compatible. No editar `schema_migrations`, falsificar
   checksums ni marcar 0044 aplicada artificialmente.

0044 es una migración histórica con comportamiento destructivo. Sólo la cadena
completa sobre DB fresca y desechable está cubierta por la prueba local. Un
preflight coherente no autoriza por sí mismo ejecutar 0044 sobre historial
existente; requiere revisión específica y plan aprobado.

## Rollback

- **Aplicación:** conservar el commit/tag desplegado anterior y artefactos de
  Admin/Attendee/Staff. Volver atrás sólo si esa versión es compatible con el
  esquema ya aplicado; confirmar compatibilidad antes del primer release.
- **Base:** una migración aplicada no se deshace automáticamente. `down`
  migrations pueden perder datos y no restauran por sí solas estado externo.
  Preferir forward-fix. Restaurar backup sólo como recuperación coordinada,
  con target aislado/autorizado y decisión explícita sobre cambios posteriores.

## Secretos y rotación

Render guarda secretos de ejecución; GitHub Actions guarda secretos de backup/
restore. Acceso sólo para operadores responsables; nunca en repo, logs, build
args o artefactos públicos. Mantener secrets separados por entorno.

- `JWT_SECRET` firma access JWT y su rotación invalida sesiones, pero ya no se
  usa para escrituras cifradas. `PERSISTED_CREDENTIALS_ENCRYPTION_KEY` protege
  credenciales SMTP/Mercado Pago/webhooks y tokens temporales de email.
- Para el cutover desde el formato heredado, conservar temporalmente el JWT
  anterior en `PERSISTED_CREDENTIALS_LEGACY_JWT_SECRET`, ejecutar primero
  `npm run credentials:migrate:dry-run` y luego `npm run credentials:migrate`.
  Retirar el secreto legacy tras una migración exitosa y recién entonces rotar
  `JWT_SECRET`. Sin el JWT anterior, esos ciphertexts no pueden recuperarse.
- La clave de credenciales se rota por separado incrementando
  `PERSISTED_CREDENTIALS_KEY_VERSION` y declarando la versión anterior en
  `PERSISTED_CREDENTIALS_PREVIOUS_KEYS` hasta completar el recifrado.
- `JWT_REFRESH_SECRET` firma refresh tokens; distinto del anterior. Rotación
  invalida sesiones refresh, pero no es la clave de cifrado heredada.
- `MFA_ENCRYPTION_KEY` cifra TOTP persistente. Falta de clave bloquea funciones
  MFA cuando se usan; rotación requiere re-encriptar ciphertext existente.
- `CARD_PRINT_VAULT_KEY` protege material P1 efímero de impresión. Jobs duran
  una hora; rotar sólo con jobs expirados/limpios o implementar previamente un
  plan dual-key. No perder ni rotar en esta fase.
- `CONNECTOR_CREDENTIALS_ENCRYPTION_KEY` protege credenciales de conectores;
  producción la exige. `KEY_VERSION` se guarda como metadato pero el reader
  actual no ofrece un keyring/dual-key completo: rotación requiere plan de
  re-encriptación o reconexión de instalaciones.
- MP, Redis, Resend, storage y DB credentials son credenciales de proveedores;
  revocar/rotar inmediatamente ante exposición según procedimiento del
  proveedor, y actualizar sólo el entorno afectado.

## Email

La API no lo necesita para arrancar ni `/health/ready` lo marca obligatorio.
Provider ausente da `EMAIL_NOT_CONFIGURED` al intentar enviar; no se reporta
fake success.

- **Required for V1 operation:** ninguno globalmente. Para cada flujo que
  prometa verificación de email, reset/magic link, entrega de QR/confirmación o
  transferencia por correo, el proveedor sí es requerido para completar ese
  flujo.
- **Optional:** welcome, reportes, alertas y automatizaciones según las
  features activadas.
- **Disabled/deferred:** email real en esta fase y destinatarios reales en
  staging sin allowlist; la cola puede reintentar fallos. Revisar backlog y
  estado final de jobs al habilitar el proveedor.

Smoke de staging, pendiente de autorización: usar destinatario allowlisted
sintético, enviar una sola verificación, confirmar proveedor/message ID,
entrega y redacción en logs; comprobar destinatario no permitido rechazado.
No enviar en esta fase.

## Redis y Socket.IO

Redis soporta adapter Socket.IO entre instancias, rate limit distribuido y
cache compartida. En una sola instancia puede deshabilitarse (`USE_REDIS=false`)
con store de rate limit en memoria y Socket.IO local, aceptando que los límites
no se distribuyen. Para escalado horizontal, Redis TLS es obligatorio; si
`USE_REDIS=true`, `/health/ready` queda down si Redis no responde. El cliente
reintenta con backoff hasta 30 s; readiness debe recuperarse tras reconexión.
No usar Upstash REST URL.

## OSRM y card printing

OSRM es opcional: timeout default 10 s, timeout mapea a 504, proveedor caído a
503, respuesta malformada/no-route se normaliza a error de ruta. Sólo falla la
operación de cálculo; no es dependencia de readiness/API.

Card printing requiere `CARD_PRINT_VAULT_KEY` sólo al preparar jobs; sin clave
la API sigue disponible y devuelve `CARD_PRINT_VAULT_UNAVAILABLE`. El vault
caduca a 1 h, cleanup lo ejecuta el proceso API; máximo 25 tarjetas por job.
PDF se compone en memoria, sin archivo temporal y se descarga `private,
no-store`. Fuentes Manrope y licencia OFL están en `src/assets/card-fonts`.
Confirmar espacio de memoria y proceso de cleanup tras habilitar esta feature.

## PWA y operación offline

- Attendee: wallet offline requiere sesión; IndexedDB guarda namespace del
  attendee, elimina datos al logout/cambio de usuario, filtra entradas pagas,
  vigentes y QR de evento. No habilita profile claim offline ni P1 digital.
- Staff scanner web: puede validar localmente los QR de evento incluidos en el
  cache offline mínimo y sincronizar ingresos pendientes al recuperar red. El
  cache no contiene email, teléfono ni datos médicos. Durante desconexión hay
  duplicados/conflictos posibles hasta sincronizar; operador debe mostrar
  estado pendiente y hacer sync antes de cerrar evento. P1 exige backend online;
  nunca autorizarlo offline.
- Staff Mobile: es PWA; no entregar APK como artefacto V1 salvo que se apruebe
  explícitamente el canal Android. Hay workflows de APK, pero no se firmó ni
  publicó un binario en esta fase.

## Evidencia de validación local

| Área | Resultado |
|---|---|
| Restore guard + callback seguro | PASS; 14 tests 9B y drill local guardado |
| Fresh migration chain | PASS; 128/128; checksums validados |
| Upgrade preflight | PASS coherente; FAIL CLOSED en cuatro escenarios mock |
| Tenant/RLS | PASS en suites dedicadas; rol limitado verificado en 9B |
| Release API E2E local | PASS 81 tests: ownership/transfer, cards/P1, templates/print, public pages, attendance/scanner, auth y pagos off |
| Staff offline scanner | PASS 6 tests de scanner web; P1 offline rechazado |
| Attendee PWA | PASS 44 tests; namespace/logout/aislamiento offline |
| Staff Mobile | PASS 10 tests; scanner online state machine |
| Config, Redis, OSRM, email, vault, logging | PASS 36 + 25 unitarios; timeout OSRM y email ausente probados con mocks |
| Health | PASS DB/Redis healthy, DB/Redis unhealthy, pagos off; readiness sigue deps configuradas |
| Build API/Admin/Attendee/Staff | PASS; avisos no bloqueantes de chunk/CSS/import |
| Android APK | SKIP; no incluido en release Staff PWA y requiere artefacto/canal firmado por separado |

Matriz funcional de release (tests locales distribuidos; no browser E2E de
staging):

| ID | Flujo | Estado | Evidencia local |
|---|---|---|---|
| A | Admin auth | PASS | suites API autenticadas de integración |
| B | Aislamiento de organización | PASS | tenant/RLS dedicada y suites de ownership |
| C | Crear/configurar evento | PASS | páginas públicas, asistencia y fixtures autenticados |
| D | Registro gratuito | PASS | payments-disabled integration |
| E | Generar QR de evento | PASS | flujo de registro gratuito/escáner |
| F | Scanner general | PASS | scan concurrente, 1 test |
| G | Perfil permanente | PASS | attendee ownership y participant cards |
| H | Emitir carnet | PASS | participant cards integration |
| I | Emitir/reemitir P1 | PASS | participant cards integration |
| J | Escanear P1 online | PASS | attendance controls integration |
| K | Control de asistencia | PASS | attendance controls integration |
| L | Página pública | PASS | public event pages integration |
| M | Publicar template de carnet | PASS | card templates integration |
| N | Preparar/descargar/reintentar/expirar impresión | PASS | card print jobs integration |
| O | Ownership canónico attendee | PASS | attendee portal ownership integration |
| P | Visibilidad de eventos del attendee | PASS | attendee portal ownership integration |
| Q | Transferencia A→B | PASS | acceptance/ownership integration |
| R | Transfer deja profile NULL | PASS | transfer transaction y ownership integration |
| S | Link explícito admin↔profile | PASS | registration profile-link integration |
| T | Nuevo dueño ve el registro | PASS | registration profile-link integration |
| U | Dueño anterior queda sin acceso | PASS | attendee ownership/profile-link integration |
| V | A/B tenant isolation | PASS | tenant/RLS dedicada; rol limitado verificado en 9B |
| W | Privacidad attendee offline | PASS | Attendee PWA 44 tests |
| X | QR de evento scanner Staff offline | PASS | Staff scanner web 6 tests; P1 offline rechazado |

Fallos críticos:

| Caso | Estado | Evidencia |
|---|---|---|
| P1 revocado/invalidado | PASS | attendance controls integration |
| Link de profile cross-tenant | PASS | registration profile-link integration |
| Vault de impresión expirado | PASS | card print jobs integration |
| `CARD_PRINT_VAULT_KEY` ausente | PASS | impresión responde unavailable; API permanece operativa |
| Pagos deshabilitados | PASS | 3 integration tests |
| Email provider ausente | PASS | mock devuelve `EMAIL_NOT_CONFIGURED`, no éxito falso |
| OSRM caído/timeout/respuesta inválida | PASS | mocks y route unit tests; no red externa |
| Redis caído con DB sana | PASS | health mock: DB up, Redis down, ready down |
| Datos offline attendee sin sesión autorizada | PASS | offline wallet integration/unit tests |
| Token de transferencia inválido | SKIP | transferencia válida y estado no-pending cubiertos; no se encontró test específico del token inválido en las suites seleccionadas |

No todas las combinaciones se ejercitaron dentro de una sola sesión browser; la
matriz combina integración autenticada, tests de PWA y mocks locales.

## Dependency gate runtime

Última ejecución `npm audit --omit=dev`: cero High/Critical en los cuatro
packages.

| Package | Restantes | Alcance aparente / decisión |
|---|---|---|
| API | 3 Moderate: `uuid` GHSA-w5hq-g745-h8pq vía `exceljs` y `gaxios` | Advisory afecta APIs v3/v5/v6 cuando se proporciona `buf`; código no invoca esas APIs de forma visible. Fix de ExcelJS exige cambio incompatible/downgrade; diferir y revisar upgrade específico. |
| Admin | 2 Moderate React Router GHSA-wrjc-x8rr-h8h6 / GHSA-337j-9hxr-rhxg; 2 Low Quill GHSA-v3m3-f69x-jf25 | React Router open redirect en navegación y constructor injection en SSR hydration; aplicación Vite SPA sin SSR observado, pero rutas/link de frontend sí son alcanzables. Fix sugerido 7.18.4 requiere upgrade mayor declarado por audit. Quill HTML export parece no usado por la aplicación; fix sugerido implica cambio mayor/incompatible. Aceptación temporal acotada; revisión antes de ampliar exposición. |
| Attendee | 1 Low DOMPurify GHSA-p98j-92pf-mc4p y GHSA-6688-9rhm-gjv2 | Dependencia directa; no se identificó llamada a `IN_PLACE` ni hook vulnerable en el código. `npm audit` indica fix disponible en versión posterior compatible; diferido fuera de alcance de hardening. |
| Staff Mobile | 0 | Sin findings runtime. |

Reauditar antes de deploy si pasa tiempo o cambia lockfile. No ocultar Moderate
restantes; reevaluar si sus versiones/rutas cambian.

## Checklist del primer deploy (no ejecutado)

### Pre-deploy

- [ ] Seleccionar commit/tag revisado y guardar el hash desplegable.
- [ ] Confirmar versión PostgreSQL real y compatibilidad con `pg_dump` workflow.
- [ ] Comprobar backup reciente, checksum y restore aislado autorizado; acordar
  RPO/RTO/retención y destinatarios de alertas.
- [ ] Validar variables con secretos en el secret store; asegurar NODE/APP_ENV,
  URLs HTTPS, CORS, cookies, `TRUST_PROXY_HOPS` y `PAYMENTS_ENABLED=false`.
- [ ] Configurar bucket privado persistente y probar upload/read/delete con
  datos sintéticos; confirmar lifecycle/versioning/backup de objetos.
- [ ] Elegir Redis TLS; confirmar instancia única si se opta por deshabilitarlo.
- [ ] Configurar Resend/SMTP y dominio de envío si los flujos de email se
  habilitan; acordar destinatario allowlisted para smoke.
- [ ] Generar y custodiar secrets JWT distintos y connector key; añadir MFA y
  card vault sólo al habilitar esas features. No rotar claves existentes.
- [ ] Ejecutar `db:upgrade:preflight`, revisar history/checksum/0044 y aprobar
  plan de migración.

### Deploy DB

- [ ] Con backup confirmado y ventana aprobada, correr explícitamente
  `npm run db:migrate` contra el target. Start no migra.
- [ ] Revisar resultado y checksums; ante divergencia o 0044 incierta, parar.

### Deploy app

- [ ] Desplegar API con `npm run start`, por separado del migrate.
- [ ] Desplegar Admin y Attendee web; confirmar `VITE_API_URL` de release.
- [ ] Publicar Staff PWA y validar instalación/cache offline; si se aprueba
  Android, seguir workflow de APK y signing aprobado por separado.

### Post-deploy

- [ ] `/health/live` y `/health/ready` estables; observar DB, Redis y workers.
- [ ] Login admin, aislamiento tenant A/B y permisos de staff.
- [ ] Crear evento sintético, registro gratuito, QR y scanner; sincronizar
  offline de staff y verificar P1 sólo online.
- [ ] Attendee portal ownership/visibilidad, página pública y transferencia.
- [ ] Confirmar email sólo a destinatario de smoke autorizado.
- [ ] Si card printing está habilitado, preparar/descargar job y confirmar
  headers privados y expiración; verificar logs sin tokens.
- [ ] Revisar errores, backlog email, backup workflow, métricas y alertas.

### Rollback / forward-fix

- [ ] Si el error es de aplicación y esquema compatible, volver al commit/tag
  anterior y comprobar readiness/smoke.
- [ ] Si migración ya se aplicó, no asumir downgrade seguro: preferir
  forward-fix. Restauración de backup requiere decisión explícita y destino
  aislado; documentar cambios posteriores antes de recuperar.
- [ ] Ante pérdida de datos, corrupción, backup fallido o divergencia de 0044,
  detener rollout y escalar al responsable de DB; no continuar automáticamente.

## Gates externos pendientes y veredicto

Pendientes antes de considerar producción: restore de backup real reciente a
destino aislado autorizado, versión/retención/PITR reales, secretos/config
Render, bucket y lifecycle, Redis/HA, email delivery, proxy hops/health check,
alertas y smoke autorizado en staging. No se conectó ni modificó esos sistemas.

**Veredicto: `RC_READY_LOCAL`.** El código y validaciones locales pueden
formar un release candidate sin pagos. Esto no declara el sistema desplegable
ni recuperable en producción hasta cerrar los gates externos anteriores.
