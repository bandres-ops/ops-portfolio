# IDENTIFIKTE — AUDITORÍA INTEGRAL FINAL DE CODE READINESS

Fecha: 2026-09-14. Base revisada: `main`, commit `1efc7b78`. Repositorio: `C:/Work/ops-portfolio-fresh`. Proyecto: `06_IdentifiKte`.

## VERDICT

**CODE NOT READY**

Hay defectos de código que conviene resolver antes de iniciar la campaña integral de preproducción. Este veredicto NO se debe a la ausencia de PostgreSQL, Redis, Docker, dispositivos ni credenciales externas. Tampoco significa que no se puedan ejecutar pruebas dirigidas para corregir los defectos.

## EXECUTIVE SUMMARY

La base tiene controles valiosos: contexto explícito de base de datos, RLS forzada en numerosas tablas, autorización por evento, refresh sessions, QR firmado, check-in condicional atómico, conciliación de pagos, invalidación de QR ante estados negativos, trabajos persistidos y defensas para archivos y webhooks salientes. Sin embargo, hay inconsistencias entre esos controles y sus consumidores.

Hallazgos prioritarios:

1. Crear un vendedor modifica la contraseña de una identidad existente, incluso aunque tenga un rol superior.
2. Login y validación de tokens de asistentes consultan la base sin el contexto obligatorio: fallan antes de conectarse.
3. El scanner y el listado devuelven `additional_data` completo al staff, pese al comentario de restricción de datos sensibles del controller.
4. Las suscripciones Socket.IO a salas de evento no comprueban permiso de lectura de GPS; la emisión incluye coordenadas completas.
5. Hay errores de sintaxis en el bootstrap del propietario SaaS, rollback defectuoso al fallar la preparación del contexto, rate limiting incorrecto y cola GPS sin identidad/evento.

Se reprodujeron cuatro defectos con dependencias simuladas y sin conexiones externas. Pasaron 516 tests unitarios de API; eso no cubre los recorridos completos anteriores. Las suites de attendee-web y staff-mobile no arrancan por una dependencia ausente. El build de API no verifica los scripts administrativos: dos de ellos no parsean.

**Alcance y límites:** revisión estática dirigida por riesgo, búsqueda transversal de patrones, lectura de rutas/middleware/controladores/servicios críticos, configuraciones y pruebas locales. No es una demostración formal de todas las rutas ni una lectura manual certificada de cada línea. Los apartados PARTIAL/NOT VERIFIED no deben interpretarse como aprobaciones. No se modificó código de producto ni se ejecutaron migraciones, restauraciones, pagos, envíos, despliegues, commit o push. Se añadieron este informe y un script de reproducciones de auditoría.

Leyenda: A = defecto demostrable de código; B = riesgo estático que requiere contraste de ejecución; C = deuda técnica; D = verificación externa pendiente. PASS significa únicamente que pasó la comprobación expresamente identificada.

## SCORECARD

| Área | Estado | Fundamento |
|---|---|---|
| 1. Autenticación | FAIL | A-02; recovery MFA no atómico |
| 2. Autorización | FAIL | A-01, A-03, A-04 |
| 3. Multi-tenancy / RLS | PARTIAL | Controles explícitos; rol SQL efectivo no probado |
| 4. Seguridad transaccional | FAIL | A-05 en rollback de inicialización |
| 5. Pagos / cashless | PARTIAL | Conciliación presente; A-08, sandbox pendiente |
| 6. QR / check-in | PARTIAL | Firma y UPDATE atómico; A-03 y concurrencia pendiente |
| 7. Staff / permisos | FAIL | Gestión de vendedor y privacidad |
| 8. Incidentes | PASS WITH CONDITION | Scoping, validación y transiciones inspeccionados; E2E pendiente |
| 9. Live Operations / GPS / sockets | FAIL | A-04 y A-09 |
| 10. Automatizaciones / entitlements | PARTIAL | Persistencia y gates presentes; ejecuciones reales pendientes |
| 11. Workers / retries | PARTIAL | Claims/leases presentes; B-02 |
| 12. Integraciones externas | PARTIAL | Timeout, secretos cifrados y SSRF defense; proveedores no probados |
| 13. Archivos / storage | PARTIAL | ACL, firma y límites; detección de contenido limitada |
| 14. Headers / CORS / CSRF / límites | PARTIAL | A-06/A-07; sin verificación del proxy desplegado |
| 15. Secretos / dependencias | NOT VERIFIED | Sin candidatos fuertes en escaneo limitado; registro npm inaccesible |
| 16. CI/CD | FAIL | A-11: gates principales fuera de workflows raíz |
| 17. Android / Expo | PARTIAL | Configuración inspeccionada; sin APK firmado ni dispositivo |
| 18. Observabilidad / recuperación | PARTIAL | Readiness y backups definidos; heartbeat no demuestra avance |
| 19. Frontends / marketing | PARTIAL | Builds pasan; suites web bloqueadas; no E2E |
| 20. Calidad / migraciones / rendimiento | PARTIAL | Catálogo PASS; bootstrap FAIL; sin carga ni EXPLAIN |

## P0

Ninguno confirmado. No se demostró ejecución remota, exfiltración global ni acceso administrativo sin autenticación. Esto no prueba ausencia de otros defectos.

## P1

### A-01 — Creación de vendedor puede tomar una identidad existente

- **FILE / FUNCTION:** [cashlessController.js:277](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/controllers/cashlessController.js:277), `createVendor`; [admin.js:214](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/routes/admin.js:214).
- **EVIDENCE:** busca usuario por email y, si existe, ejecuta `UPDATE users SET password_hash ... WHERE id = $3`. No limita el rol de la cuenta objetivo ni exige autenticación de esa identidad. La ruta requiere `event.form.manage`, otorgado por defecto a lead/coordinator, y `OPERATION_GROUPS`. No incrementa `token_version` ni revoca sesiones. Reproducción con base simulada confirma el UPDATE.
- **RISK:** un actor con ese permiso y feature habilitada puede establecer la contraseña de un usuario visible en su tenant, incluido uno de mayor privilegio. MFA puede limitar el posterior login, pero no legitima el cambio ni evita el bloqueo de la víctima. No se afirma acceso entre organizaciones.
- **RECOMMENDATION:** no modificar credenciales al asociar un vendedor existente. Implementar invitación/aceptación y restricción explícita de rol; altas nuevas separadas. Cualquier reset autorizado debe tener permiso específico, auditoría y revocación de sesiones. Test lead→owner y tenant A→B.

### A-02 — Autenticación de asistentes incompatible con el contexto obligatorio

- **FILE / FUNCTION:** [attendeeAuthController.js:50](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/controllers/attendeeAuthController.js:50), `login`; [authAttendee.js:30](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/middleware/authAttendee.js:30), `verifyAttendeeAccessToken`; [database.js:87](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/config/database.js:87).
- **EVIDENCE:** ambos llaman `db.query` sin contexto. `app.js:111-112` monta las rutas sin contexto previo; `attendeeProfile.js` coloca `tenantMiddleware` después de `requireAttendeeAuth`. La reproducción genera `TENANT_CONTEXT_REQUIRED` en ambos casos con cero intentos de conexión. Los tokens de asistentes tampoco suministran el contexto de organización requerido por el middleware tenant convencional.
- **RISK:** login y acceso autenticado de asistentes bloqueados a nivel de código. No es un fallo atribuible a faltar PostgreSQL.
- **RECOMMENDATION:** definir el modelo de identidad global del asistente y su acceso a inscripciones por evento; proporcionar un contexto de autenticación acotado y comprobar la pertenencia de cada recurso. No envolver indiscriminadamente todas las rutas en bypass global. Añadir pruebas de ruta con el guard real, no solo mocks de `db.query`.

### A-03 — Scanner y listado revelan datos adicionales sin filtro de staff

- **FILE / FUNCTION:** [adminController.js:429](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/controllers/adminController.js:429), `scanRegistration`, respuestas en 472, 542 y 577; [admin.js:209](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/routes/admin.js:209).
- **EVIDENCE:** scanner selecciona/devuelve `additional_data` completo. El controller del listado anuncia una restricción específica para staff (`getRegistrations`, línea 113), pero [RegistrationRepository.js:40](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/repositories/RegistrationRepository.js:40) incluye explícitamente `r.additional_data` también en la proyección `isStaffScope`. Por tanto, el comentario no corresponde a una protección efectiva de ese campo en ninguno de los dos recorridos. `auditMedicalReveal` solo responde éxito: no controla la entrega de esos datos.
- **RISK:** un checker con acceso al scanner y lectura de inscripciones recibe información potencialmente médica/sensible sin permiso diferenciado ni obligación real de registrar su revelación. Impacto depende de los campos configurados, no del ocultamiento visual.
- **RECOMMENDATION:** DTO mínimo compartido; endpoint específico para datos sensibles con autorización y auditoría antes de entregarlos. Test de ausencia de campos sensibles en respuestas de válido/ya usado/rechazado.

### A-04 — Salas Socket.IO demasiado amplias para datos GPS

- **FILE / FUNCTION:** [index.js:221](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/index.js:221), conexión/suscripción y emisiones `staff:locations-update`; [auth.js:42](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/middleware/auth.js:42), permisos de checker.
- **EVIDENCE:** `resolveEventAccess(...).allowed` basta para unir al usuario a `event:<id>`. No se exige `location.read`. El mismo room recibe staffId, coordenadas, precisión y timestamp. Checker tiene `location.update` pero no `location.read`. La validación por mensaje de `socketLocationAuthorization` protege escrituras; no protege la recepción. Tampoco se observa una expulsión de salas al revocar sesión/membresía o vencer el token de una conexión existente.
- **RISK:** lectura de ubicaciones por usuarios del evento sin ese permiso y continuidad potencial de recepción tras revocación. No se demostró suscripción cross-tenant.
- **RECOMMENDATION:** salas por capacidad/permiso; gate de feature y lectura antes de suscribir, DTO por audiencia y desconexión/revalidación ante expiración y revocación. Prueba real multiusuario obligatoria.

## P2

### A-05 — Error preparando contexto impide ROLLBACK

- **FILE / FUNCTION:** [database.js:45](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/config/database.js:45), `wrapClient` / `withTransaction`.
- **EVIDENCE:** ejecuta BEGIN; si `applyContext` falla, `__contextApplied` sigue false y rechaza el ROLLBACK del catch por no ser BEGIN. Se libera el cliente. Reproducido con fallo simulado de `set_config`: no llega ROLLBACK al cliente subyacente y se sustituye el error original.
- **RISK:** conexión devuelta con transacción abierta/abortada, bloqueo y contaminación del estado transaccional. No se demostró fuga de tenant.
- **RECOMMENDATION:** rollback con operación subyacente segura tras BEGIN fallido, destrucción del cliente si no puede limpiarse y preservación del error original. Probar reutilización del pool tras fallo.

### A-06 — Clave incorrecta del rate limiter

- **FILE / FUNCTION:** [rateLimiters.js:66](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/middleware/rateLimiters.js:66), fallback de `createIdentityLimiter` y otros generadores.
- **EVIDENCE:** `ipKeyGenerator(req,res)` recibe objetos; la función instalada espera IP string/subnet. Reproducción devuelve el objeto request, no una IP. Los endpoints MFA reutilizan un extractor de email aunque reciben challenge/code. En test se deshabilitan los limitadores.
- **RISK:** buckets inconsistentes, protección de identidad ausente o errores según store. No se afirma eliminación de todos los límites: persiste el límite general por IP.
- **RECOMMENDATION:** `ipKeyGenerator(req.ip)`; identidad MFA derivada de un challenge validado, nunca del secreto/código crudo. Tests con MemoryStore y Redis reales fuera del bypass de test.

### A-07 — Límite general comparte 100 solicitudes/minuto entre el staff del recinto

- **FILE / FUNCTION:** [app.js:109](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/app.js:109), orden de middleware; `rateLimiters.js`, `apiRateLimiter` / `adminApiRateLimiter`.
- **EVIDENCE:** el límite `/api` por IP precede al de 300 por usuario de las rutas autenticadas.
- **RISK:** muchas personas compartiendo Wi-Fi/NAT agotan juntas 100/min pese al bucket individual superior; scanner, GPS y refrescos compiten. La carga exacta requiere prueba.
- **RECOMMENDATION:** separar tráfico público/autenticado/webhooks, conservar protección de borde y establecer presupuestos por identidad y operación.

### A-08 — Wallet usa una identidad que el middleware no establece

- **FILE / FUNCTION:** [cashlessController.js:11](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/controllers/cashlessController.js:11), balance/transacciones/topup; `authAttendee.js:74`, `attendeeProfile.js`.
- **EVIDENCE:** controllers leen `req.attendee.id`; middleware establece únicamente `req.user`. No hay adaptador en esas rutas.
- **RISK:** error al operar cashless incluso después de resolver A-02.
- **RECOMMENDATION:** identidad única y tipada en los handlers, junto a autorización explícita asistente-evento; test de los tres endpoints.

### A-09 — Cola GPS sin separación por usuario/evento

- **FILE / FUNCTION:** [useStaffLocation.js:49](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-admin/src/hooks/useStaffLocation.js:49), `savePingOffline` / `syncOfflinePings`; `context/AuthContext.jsx:121`.
- **EVIDENCE:** una clave `offline_pings`, payload sin usuario/evento y envío al `eventId` del hook actual. Logout borra localStorage/sessionStorage pero no Preferences nativo. La cola limita 500 y deduplica, lo cual no resuelve la identidad.
- **RISK:** al cambiar evento o cuenta se pueden atribuir ubicaciones previas al contexto nuevo; persisten datos GPS en dispositivo compartido.
- **RECOMMENDATION:** namespace tenant/usuario/evento, envelope validado y caducidad; política explícita de borrado en logout y exclusión de backup nativo. Test offline A→logout→B.

### A-10 — Bootstrap SaaS no parsea

- **FILE / FUNCTION:** [create-saas-owner.js:9](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/scripts/create-saas-owner.js:9) y [saas-owner-bootstrap.js:26](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/scripts/saas-owner-bootstrap.js:26).
- **EVIDENCE:** identificadores con espacio (`createFirstSaaS Owner`, `loadSaaS OwnerState`). `node --check` falla en ambos. Además, el primero referencia `./saas_owner-bootstrap`, distinto del nombre del archivo inspeccionado.
- **RISK:** `npm run create-saas-owner` no puede crear el propietario inicial. Bloquea ese procedimiento de aprovisionamiento, no demuestra caída de una instancia ya provisionada.
- **RECOMMENDATION:** reparar nombres/export/import y agregar cobertura de sintaxis de scripts al gate; después probar bootstrap único bajo concurrencia en una base aislada.

### A-11 — CI de calidad no está conectada al repositorio raíz

- **FILE / FUNCTION:** [deploy-identifikte.yml](C:/Work/ops-portfolio-fresh/.github/workflows/deploy-identifikte.yml), [staging-validation.yml](C:/Work/ops-portfolio-fresh/.github/workflows/staging-validation.yml), [ci.yml anidado](C:/Work/ops-portfolio-fresh/06_IdentifiKte/.github/workflows/ci.yml).
- **EVIDENCE:** el workflow raíz de push solo imprime que Render despliega. El raíz de PR valida catálogo/staging y builds, no la suite API ni lint completo. CI, E2E, k6, backup y restore completos están en `06_IdentifiKte/.github/workflows`, fuera de `.github/workflows` del repo. El CI anidado además usa Node 20 aunque admin declara 22 y su paso de sintaxis mezcla paths de raíz con working-directory de API.
- **RISK:** cambios pueden mostrar checks verdes sin pasar los controles esperados. No se consultó configuración de branch protection ni ejecución de Render.
- **RECOMMENDATION:** workflows efectivos en raíz, rutas y Node coherentes, checks requeridos y gates de scripts/tests. No basta trasladar los YAML sin probarlos.

### A-12 — Suites frontend bloqueadas por dependencia declarativa

- **FILE / FUNCTION:** [package.json attendee-web](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-attendee-web/package.json), [package.json staff-mobile](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-admin/staff-mobile/package.json) y `.npmrc` respectivos.
- **EVIDENCE:** ambas suites fallan al importar `@testing-library/react`: falta `@testing-library/dom`. Usan `legacy-peer-deps=true` y no declaran explícitamente ese peer. Tres suites y cinco suites, respectivamente, ejecutaron cero tests.
- **RISK:** no hay validación ejecutada de esos componentes aunque build/lint pasen. No es evidencia de ocho fallos de funcionalidad.
- **RECOMMENDATION:** declarar dependencia de test compatible, regenerar lock con el runtime soportado, instalación limpia y repetir suites.

### B-01 — Recovery MFA consumido en dos operaciones no atómicas

- **FILE / FUNCTION:** [authController.js:401](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/controllers/authController.js:401), `verifyMfaRecovery`.
- **EVIDENCE:** SELECT `used=FALSE` y UPDATE `used=TRUE WHERE id` en transacciones distintas; no condiciona el UPDATE a seguir sin usar.
- **RISK:** dos solicitudes paralelas pueden consumir el mismo código. RUNTIME TEST REQUIRED; no se simuló una base concurrente.
- **RECOMMENDATION:** consumo mediante UPDATE condicional RETURNING en una transacción, y creación de sesión solo tras consumo exitoso.

### B-02 — Heartbeat del proceso puede ocultar workers sin progreso

- **FILE / FUNCTION:** [index.js:409](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/index.js:409), timer de heartbeat; `observability/workerHealth.js`; `workers/connectorExecutionWorker.js:36`.
- **EVIDENCE:** el timer actualiza heartbeat si existe handle; el loop captura errores de polling y continúa sin fallar `done`. Una promesa colgada tampoco impide al timer latir.
- **RISK:** readiness puede parecer sana mientras una cola no avanza. El chequeo de DB/Redis ayuda, pero no demuestra progreso de cada job.
- **RECOMMENDATION:** latido ligado a poll completado, edad del último éxito, backlog/leases, timeouts de operación y alertas; shutdown con deadline, cierre Socket.IO/Redis y drenaje acotado. Test de worker bloqueado/fallando repetidamente.

### B-03 — JWT exige presencia, no fortaleza del secreto

- **FILE / FUNCTION:** [env.js:117](C:/Work/ops-portfolio-fresh/06_IdentifiKte/identifikte-events-api/src/config/env.js:117), schema de secretos.
- **EVIDENCE:** `requiredText` solo verifica string no vacío para access y refresh.
- **RISK:** una configuración débil se acepta. No se inspeccionaron ni se calificaron las claves reales desplegadas.
- **RECOMMENDATION:** validación de secretos de alta entropía, rechazo de placeholders y separación de claves en staging/production, con rotación documentada.

## P3

### C-01 — Deuda de lint, controllers y adaptadores paralelos

- **FILE / EVIDENCE:** `adminController.js` tiene 1.319 líneas; mezcla scanner, inscripciones, pagos, exportes/configuración y auditoría. Lint: API 105 warnings; admin 169; staff-mobile 17; attendee-web 32. Existen dos familias storage (`*Provider` y `*Adapter`) y múltiples resolutores de billing.
- **RISK:** divergencia y controles inconsistentes, ejemplificados por A-03/A-08. Una abstracción o adapter inactivo no es automáticamente código muerto.
- **RECOMMENDATION:** extraer DTO/autorización compartida y casos de uso, limpiar warnings por prioridad, documentar entrypoints activos antes de borrar piezas.

### C-02 — Artefactos y configuración de entrega necesitan endurecimiento

- **FILE / EVIDENCE:** Dockerfile de API copia node_modules del builder sin omitir devDependencies; Android permite backup; staff PWA tiene manifest sin iconos y warning de orden CSS. Runtime local fue Node 24.19.0, admin declara `>=22 <23`, workflows usan versiones distintas.
- **RISK:** superficie/tamaño innecesario, persistencia local sensible y diferencias entre comprobaciones locales y CI. No es fallo del build actual.
- **RECOMMENDATION:** imagen mínima reproducible, política de backup de datos móviles, corrección PWA/CSS y repetir gates en Node 22.

## AUTHENTICATION

FAIL por A-02. Admin verifica JWT, status/token_version y sesiones; se observan cookies refresh HttpOnly y recuperación de contraseña con revocación. Access tokens en memoria en las webs revisadas. MFA añade TOTP/recovery, pero B-01 requiere consumo atómico. Las pruebas unitarias con mocks no demuestran que login→refresh→logout funcione con las políticas SQL reales. Revisar también que cambios de rol invaliden tokens: el middleware recupera usuario actual, pero conserva el role del payload al devolver `...decoded`.

## AUTHORIZATION

FAIL por A-01/A-03/A-04. Hay guards de evento y permisos en backend, no solo UI, pero algunas operaciones usan permisos demasiado generales o DTOs demasiado amplios. Probar matriz owner/admin/lead/coordinator/checker/kiosk, retirada de permisos y usuarios suspendidos. No afirmar ausencia de IDOR por presencia de RLS.

## MULTI-TENANCY / RLS

PARTIAL. AsyncLocalStorage exige contexto; `set_config(..., true)` acota settings a transacción. Bypass global exige actor autorizado y razón. Migración 0048 fuerza RLS en tablas nucleares; otras migraciones lo hacen en tablas nuevas. Debe verificarse el usuario SQL real: FORCE RLS no protege contra superuser/BYPASSRLS. Compose local usa credenciales de desarrollo; no debe tomarse como prueba del rol de producción. El catálogo y código no prueban los grants, ownership, vistas ni datos ya existentes. No se demostró un recorrido cross-tenant explotable.

## DATABASE SAFETY

FAIL por A-05. Consultas examinadas usan parámetros; sorting del listado utiliza allowlist y límites normalizados. Check-in y scan log comparten transacción. La migración usa pool raw deliberadamente, distinto del acceso de aplicación; ese uso no es por sí mismo bypass inseguro. Quedan pendientes constraints/FKs efectivos, vistas, aislamiento, timeouts SQL, saturación del pool y EXPLAIN con cardinalidad real. No se ha demostrado ausencia universal de SQLi.

## PAYMENTS

PARTIAL. Checkout calcula precios desde esquema validado, precio persistido, extras/cupón y fee; FREE_EVENTS se verifica en backend. Webhook consulta al proveedor y reconcilia monto/moneda/evento, usa recibos y bloqueo de inscripción, y evita revivir estados terminales. Refund utiliza identificador estable y preparación transaccional. Stripe falla explícitamente como no activo: no debe venderse como integrado. Cashless tiene A-08; además debe probarse duplicación de cargos, amount no finito/negativo, conciliación de topup y reversión con saldo consumido. No hubo ningún pago real/sandbox ni movimiento monetario.

## QR / CHECK-IN

PARTIAL. Se exigen formatos firmados v1/v2, secreto de evento y correspondencia con QR persistido. UPDATE exige evento, inscripción, código, pago y `checked_in=FALSE`; devuelve resultado y registra scan en la misma transacción. Estados negativos invalidan QR. A-03 afecta privacidad. Verificar dos scanners simultáneos, reemisión/transferencia, QR viejo, pago revocado y resultado incierto por corte de red; nunca confirmar ingreso offline sin resolución del servidor.

## STAFF

FAIL por A-01/A-03. Guards resuelven membresía activa por evento y permisos, pero la gestión de identidades debe separarse de `event.form.manage`. Revisar kiosk/lead heredados, permiso desconocido, cambio de rol, desactivación, sesiones y datos visibles. No asumir que reset de contraseña sustituye revocación.

## INCIDENTS

PASS WITH CONDITION para los controles estáticos examinados: enums, longitud, coordenadas, organización/evento, visibilidad propia/asignada y transiciones terminales en `incidentService`. Evidencia/archivos tienen controles específicos. Pendiente E2E de asignación, evidencia privada, resolución concurrente, auditoría y recepción real de notificaciones; una transición válida no prueba entrega de FCM.

## LIVE OPERATIONS / GPS

FAIL por A-04/A-09. Ingesta valida coordenadas, membresía, permiso y feature; socketLocationAuthorization comprueba de nuevo membresía para cada escritura y no acepta eventId arbitrario del payload. No protege las lecturas broadcast. Cola offline tiene límite/deduplicación, pero no identidad ni evento. Pendiente orden temporal, ubicaciones viejas, permisos nativos y background real.

## AUTOMATIONS

PARTIAL. Hay catálogo de triggers/acciones, condiciones, límites por plan, reglas por evento/organización, ejecuciones persistidas, deduplicación y control de reentradas. 0091a introduce scope organizacional sin eliminar FORCE RLS. Revisar configuración desconocida, suspensión, downgrade, cancelación y doble worker con DB real. No se ejecutaron acciones externas. La existencia de idempotency keys internas no garantiza exactly-once en proveedores.

## WORKERS / JOBS / RETRIES

PARTIAL. Email outbox tiene estado, max attempts, backoff y visibility timeout; connector/webhook usan claims y SKIP LOCKED/leases. Integraciones liberan la transacción antes del request externo en el recorrido inspeccionado. B-02 limita el valor de readiness. Shutdown espera workers y cierre HTTP sin un deadline integral; probar SIGTERM con sockets abiertos, requests colgadas y recuperación de leases, no confiar en el mero handle.

## EXTERNAL INTEGRATIONS

PARTIAL. Webhooks salientes restringen HTTPS, direcciones privadas y DNS mediante lookup filtrado, deshabilitan redirects y configuran timeout. Credenciales de conectores usan AES-256-GCM, nonce aleatorio y AAD organización/instalación/authType; estados OAuth tienen consumo Redis. Revisar DNS real, proxies de salida, credencial revocada, timeout, 429 y retry-after. Mercado Pago, SMTP/Resend, Firebase, R2 y conectores no se invocaron. FCM conserva notificación durable al fallar y elimina tokens inválidos; entrega efectiva pendiente.

## FILES / STORAGE

PARTIAL. Multer limita 5 MB, valida MIME/extensiones y firmas; excluye SVG. El objeto se sirve por la API y no por URL pública general. `uploadAccessService` normaliza keys, verifica pertenencia, clasificación y permisos staff, y genera URLs firmadas de TTL acotado. La firma RIFF por sí sola no demuestra WEBP y magic bytes no equivale a escaneo de malware/recodificación. La limpieza de temporales, bucket realmente privado, expiración, revocación y contenidos maliciosos requieren pruebas. No se realizó lectura de documentos privados de usuarios ni operaciones R2.

## SOCKETS

FAIL por A-04. Autenticación inicial correcta no sustituye autorización de cada suscripción ni revocación durante conexiones largas. Escrituras GPS se revalidan; la lectura broad room no. Probar además reconexión, fan-out multiinstancia, Redis adapter, expiración y revocación con sesión ya conectada.

## SECURITY HEADERS / CORS / CSRF / RATE LIMITS

PARTIAL. Helmet, CSP, HSTS, allowlist de origins y validación CSRF para cookies están presentes. La ruta móvil usa headers explícitos, no solo cookies. A-06/A-07 requieren corrección. Validar headers del frontend/CDN por separado de la API, trust proxy y Origin/Referer tras balanceador; no afirmar que headers definidos estén activos en todos los hosts desplegados.

## SECRETS

NOT VERIFIED en sentido exhaustivo. Escaneo de 1.550 archivos de texto versionados del proyecto/workflows, excluyendo binarios/archivos grandes, sin candidatos de cinco patrones fuertes: private keys, tokens GitHub, AKIA, Google API key y token APP_USR. No se imprimieron valores secretos. No cubre todos los formatos, credenciales genéricas, historial Git, archivos ignorados, CI secrets ni entorno desplegado. Valores de desarrollo/test identificados no se califican como claves productivas. B-03 sigue aplicando aunque no aparezca ningún token en el escaneo. Auditoría de dependencias contra npm: NOT VERIFIED por fallo de acceso al registro en seis paquetes.

## CI/CD

FAIL por A-11. Hay intención documentada de CI fuerte, pero el árbol real no la conecta. APK debug manual no es release de producción. Release Android sí contempla secretos, build, firma/verificación y retención breve, pero no se ejecutó. Branch protection, Render, permisos efectivos y logs de ejecución no verificados. Docker no se construyó; su configuración se revisó estáticamente.

## ANDROID

PARTIAL. Capacitor usa `com.identifikte.scanner`, assets locales `dist`, sin server.url permanente en config principal. Cleartext depende de placeholder Gradle y los workflows fijan false; comprobar manifest final. Android `allowBackup=true` merece política específica por A-09. Expo tiene SecureStore, pero no hubo build nativo ni suite equivalente; falta certificar cámara, permisos, segundo plano, push, deep links y logout real. No se generó ni firmó APK/AAB.

## OBSERVABILITY

PARTIAL. Liveness/readiness separadas, readiness puede responder 503 según DB/Redis/workers; metrics restringidas por red/token; errores tienen request logger y redacción de campos; producción oculta mensajes internos no AppError. B-02: latido no equivale a progreso. Verificar trust proxy para no exponer metrics por IP privada del proxy, redacción anidada/errores de proveedor, cardinalidad y alertas reales. No se inspeccionó telemetría de producción.

## BACKUP / RESTORE

PARTIAL. Scripts de backup no productivo requieren confirmación/entorno, generan dump/checksum/metadatos; restore verifica archivo y exige destino test/confirmación. Aun así, comparación de URLs protegidas por igualdad de texto no sustituye allowlist del servidor/base: dos URLs distintas pueden identificar la misma DB. No usar el script sin revisar destino resuelto. Workflows de backup/restore anidados tienen A-11. No hay evidencia de un restore ejecutado, cifrado remoto, RPO/RTO ni retención efectiva. No se creó ni restauró ninguna base.

## PERFORMANCE — STATIC REVIEW

PARTIAL. Listados examinados tienen límites, hay índices por organización/evento y claims SKIP LOCKED. Riesgos observados: límite compartido A-07, varios accesos SQL por ping GPS, fan-out amplo y búsquedas ILIKE sobre JSON serializado que pueden requerir índices específicos. No afirmar N+1 general sin medición. Build no mide latencia, heap, event-loop lag ni escalabilidad. Se localizaron escenarios `performance/` y `e2e-audit/`, sin ejecutarlos contra un servicio. Sin k6/Lighthouse/Core Web Vitals/EXPLAIN.

## FRONTENDS

PARTIAL. Admin, staff-mobile, attendee-web y marketing compilan. Las vistas de formularios inspeccionadas usan DOMPurify antes de HTML enriquecido. Access tokens web en memoria; el cache de perfil de attendee no es token, pero contiene datos personales y debe purgarse apropiadamente. Expo usa SecureStore nativo. A-09 afecta persistencia GPS. Las suites de staff/attendee no arrancaron; no se hizo aceptación visual ni navegación E2E, pagos ni scanner real. Los dashboards de marketing no demuestran datos reales del backend.

## CODE QUALITY

### DEAD CODE

No se ha probado código muerto importante con certeza. Hay familias legacy/paralelas de storage y adaptadores deshabilitados deliberadamente. No eliminar automáticamente. El grafo de `require` literal de 266 fuentes API no detectó ciclos; no cubre imports dinámicos, side effects ni código frontend.

### SPAGHETTI / ARCHITECTURAL DEBT

Hay deuda significativa, no una demostración de arquitectura totalmente inviable: controller administrativo grande, mezcla de auth con cashless y contracts `req.user`/`req.attendee` inconsistentes. El problema prioritario son invariantes de seguridad no compartidas, no solo tamaño de archivos.

### DUPLICATED LOGIC

Hay proyecciones separadas de listado/scanner que mantienen el mismo defecto de exposición de PII; divergencia entre identidad middleware y controllers; y entre intención de buckets global/individual. Revisar planResolution y featureEntitlement para mantener una fuente canónica. No se midió un porcentaje de duplicación con herramienta de clones.

### TODO / FIXME

El barrido limitado de marcadores no produjo una lista de TODO/FIXME en las fuentes versionadas que filtró. Eso no prueba completitud: hay placeholders funcionales, adapters no activos y configuración PWA incompleta sin depender de esos marcadores. No se marca implementación terminada por ausencia de TODO.

### LINT

| Paquete | Resultado del comando del proyecto |
|---|---|
| API | PASS: 0 errores, 105 warnings |
| Admin | PASS: 0 errores, 169 warnings en 169 archivos de `src` |
| Staff-mobile | PASS: 0 errores, 17 warnings |
| Attendee-web | PASS del lint: 32 warnings |
| Marketing | Build y tests; no certificación de lint adicional |
| Expo attendee | Sin script equivalente ejecutado |

Una comprobación auxiliar de ESLint sobre `.` del admin incluyó assets Android generados y terminó con errores; no se usa como resultado del lint de producto. Se repitió sobre `src`, exactamente como su script, con el resultado anterior. Los errores de sintaxis A-10 sí son propios de scripts fuente API y no deben confundirse con ese intento auxiliar.

## MIGRATIONS

**TOTAL:** 113 migraciones en el catálogo canónico. Hay SQL legacy en `src/migrations`; no se suma automáticamente como migraciones activas adicionales.

**VALIDATION: PASS**, exclusivamente catálogo/estructura mediante `npm run db:migrate:validate` y tests locales. No se ejecutó SQL ni se comparó schema_migrations de un servidor.

**0091 / 0091a:** existe `0091a_organization_scoped_automations_v1`; `migrationCatalog.js` normaliza el nombre histórico `0091_organization_scoped_automations_v1` mediante alias de compatibilidad. No es una colisión pendiente por el solo hecho de contener 0091a. Migraciones históricas 038/039/040 tienen pares permitidos explícitos. Runner incluye checksum, lock y conciliación explícita; comparar historial real antes de cualquier up/down. No renombrar ni editar migraciones aplicadas sin un plan de compatibilidad.

## TESTS EXECUTED

| Comprobación | Resultado |
|---|---|
| API `npm run test:unit` | PASS: 114 archivos, 516 tests |
| Marketing tests | PASS: 5 tests |
| Attendee-web `npm test` | NO TESTS EXECUTED: 3 suites fallan en setup por peer ausente |
| Staff-mobile `npm test` | NO TESTS EXECUTED: 5 suites fallan en setup por peer ausente |
| `readiness-probes.cjs` | 4 reproducciones completadas: confirman A-02/A-06/A-01/A-05 |
| Catálogo de migraciones | PASS: 113, sin conexión DB |
| Scripts API `node --check` | 64 examinados: 62 pasan, 2 fallan (A-10) |
| Grafo estático require API | 266 fuentes, sin ciclos literales detectados |
| Escaneo limitado de secretos | 1.550 textos; sin candidatos de patrones definidos |

Las reproducciones usan valores ficticios y clientes simulados; no son cuatro funcionalidades aprobadas. El script reside junto a este informe y se ejecuta con `node 06_IdentifiKte/docs/audits/2026-09-14/readiness-probes.cjs` desde la raíz. No debe incorporarse como test que espere que las vulnerabilidades sigan existiendo: convertirlo en regresiones de denegación tras corregirlas.

## BUILDS EXECUTED

- API `npm run build`: PASS de sintaxis de 266 fuentes, no empaquetado ni arranque con infraestructura.
- Admin `npm run build`: PASS.
- Staff-mobile `npm run build`: PASS, warnings CSS/PWA descritos.
- Attendee-web `npm run build`: PASS.
- Marketing `npm run build`: PASS.
- Android nativo, Expo nativo, Docker: NOT EXECUTED.
- Runtime local observado Node 24.19.0: repetir con Node 22 soportado antes de certificar reproducibilidad de release.

## NOT EXECUTED DUE TO MISSING INFRASTRUCTURE

PostgreSQL/RLS real, migraciones aplicadas/rollback real, Redis/failover, backend HTTP integrado, sandbox Mercado Pago, OAuth de proveedores, R2, FCM, email, backups/restauración, E2E contra entorno completo, APK firmado/dispositivo, k6 y staging smoke: **NOT EXECUTED / NOT VERIFIED**. No se instalaron Docker/PG/Redis ni se solicitaron secretos.

El acceso a advisories npm falló en API, admin, staff-mobile, attendee-web, Expo attendee y marketing: **NOT VERIFIED**, no «cero vulnerabilidades». Las suites frontend faltantes corresponden a A-12, no a infraestructura externa.

## CODE BLOCKERS BEFORE RUNTIME TESTING

1. A-01: impedir cambios de credenciales por creación de vendedor.
2. A-02/A-08: resolver el contrato de identidad y contexto de asistentes/wallet sin bypass general.
3. A-03/A-04: limitar PII y suscripciones de ubicación según permisos.
4. A-05: garantizar rollback/descartar conexiones tras fallo de inicialización.
5. A-06: reparar generadores del rate limiter; diseñar presupuestos A-07 antes de carga de scanner.
6. A-09: evitar mezcla de cola GPS entre eventos/usuarios.
7. A-10: reparar bootstrap antes de provisionar un entorno nuevo.
8. A-11/A-12: conectar los gates reales y hacer arrancar suites para que la campaña de pruebas sea fiable.

Son defectos de código/configuración de pruebas, no una lista de servicios ausentes.

## CODE IMPROVEMENTS BEFORE PRODUCTION

1. Consumo atómico de recovery MFA y regresiones de concurrencia.
2. Heartbeat de progreso, deadlines, drenaje Socket.IO/Redis y recuperación de leases.
3. Validación de fortaleza/rotación de secretos y comprobación de grants SQL con rol no superuser.
4. Tests de idempotencia de cashless y demás operaciones monetarias, no solo checkout.
5. Harden de archivos: MIME real, tratamiento de PDF, límites de descarga y política de malware.
6. Política móvil de persistencia/backup, namespaces y caducidad.
7. Gates en Node 22, dependencias verificadas, imagen mínima y warnings de hooks/contratos priorizados.
8. Revisar target de restore por identidad canónica/allowlist y ejecutar ensayo de recuperación.
9. DTOs/autorización compartidos; separar responsabilidades sin un refactor masivo simultáneo al hardening.

## RUNTIME VERIFICATION REQUIRED BEFORE PRODUCTION

1. **PostgreSQL/RLS:** usuarios A/B, owner/admin/staff/attendee, vistas, acceso público, role no superuser/no BYPASSRLS, pool reutilizado tras fallo.
2. **Redis:** caída/recuperación, rate limits distribuidos, refresh/OAuth y Socket.IO multiinstancia.
3. **Concurrent double scan:** un único check-in, un único log, resultado coherente en ambos dispositivos y ante timeout.
4. **Capacity race:** última plaza, altas pagas/gratis/manuales, pending expirado y cupos de opciones/cupones.
5. **Payment sandbox:** importe/moneda/beneficiario/tenant, cálculo server-side, FREE_EVENTS, retorno del checkout sin confiar en UI.
6. **Webhook duplicado/fuera de orden:** firma inválida, timestamps, recibos, timeout del proveedor y estados terminales.
7. **Refund/chargeback/cashless:** doble solicitud, reversión, saldo consumido, QR invalidado y ledger conciliado.
8. **R2:** privado por defecto, acceso cross-tenant denegado, URL vencida, evidencia sensible, temporales y borrado.
9. **FCM:** app abierta/cerrada/background, token inválido, reasignación y logout.
10. **Email:** outbox, reintento, duplicación, proveedor caído, enlaces reset/QR y remitente validado.
11. **Backup/restore:** destino aislado, checksum, schema/datos/RLS completos, cifrado, retención y RPO/RTO medidos.
12. **E2E browser:** roles, alta/login/refresh/logout, formularios/archivo, scanner, incidentes, planes, analytics y cache offline.
13. **Signed Android APK:** firma real, manifest sin cleartext/debug, permisos/cámara/GPS/background, deep links y datos tras cambio de cuenta.
14. **k6/load:** NAT compartido, eventos grandes, ráfagas scanner, GPS, sockets, cola y p95/p99/error rate.
15. **Staging smoke:** migración desde copia anonimizada, rollback de aplicación compatible, headers/CDN/trust proxy, readiness y alertas.
16. **Revocación en tiempo real:** token vencido, membresía retirada y downgrade mientras socket ya está conectado.
17. **MFA paralelo:** un recovery code solo puede producir una autorización exitosa.

## SECURITY CONCLUSION

| Pregunta | Respuesta acotada a la evidencia |
|---|---|
| ¿Vulnerabilidad crítica evidente en código? | **NO P0 confirmado**; sí vulnerabilidades altas P1 |
| ¿Bypasses de autorización evidentes? | **YES**, A-01/A-03/A-04 |
| ¿Secretos reales committeados? | **NO detectados en el barrido limitado; NOT VERIFIED exhaustivamente**, incluido historial |
| ¿Token storage inseguro? | **NO evidenciado en los almacenes activos inspeccionados**; GPS/cache personales tienen riesgos distintos |
| ¿SQL injection evidente? | **NO demostrada** en las rutas revisadas; no garantía universal |
| ¿IDOR evidente? | **YES en autorización de identidad objetivo de A-01**; no se demostró IDOR genérico cross-tenant |
| ¿Cross-tenant path evidente? | **NO demostrado**; RLS efectiva requiere prueba real |
| ¿Webhooks parecen protegidos? | **PARTIAL**, controles presentes, integración real no ejecutada |
| ¿Falla cerrado en configuración crítica? | **PARTIAL**: DB sin contexto rechaza y credenciales conectores validan; JWT débil aceptado y readiness insuficiente |

«No demostrado» no equivale a «inexistente». No se puede responder afirmativamente a seguridad absoluta con una auditoría estática, aunque todos los tests existentes pasaran.

## CODE QUALITY CONCLUSION

- ¿Código muerto importante? **NO confirmado**; hay componentes paralelos que requieren mapa de uso.
- ¿Spaghetti crítico? **NO demostrado como problema sistémico**; sí acoplamiento y contratos incoherentes con impacto real.
- ¿God controllers importantes? **YES**, especialmente adminController.
- ¿Lógica duplicada peligrosa? **YES**, políticas/proyecciones de datos divergentes; centralizar invariantes.

## FINAL QUESTIONS

**¿El código está en condiciones de pasar a pruebas reales de preproducción como una versión candidata integral? NO.** Primero cerrar los bloqueadores demostrados. Sí se pueden ejecutar pruebas aisladas de corrección sin exponer usuarios ni datos reales.

**¿Está completamente seguro? NO.** Ninguna revisión estática garantiza ausencia de vulnerabilidades ni reemplaza integración, pruebas adversariales y operación observada.

**¿Qué falta para producción real?** Corregir y cubrir los hallazgos, repetir checks con instalación limpia/runtime soportado, verificar dependencias y secretos/grants efectivos, ejecutar el checklist de staging y recuperación, y reevaluar el veredicto con evidencias de esas pruebas. Este informe no otorga autorización de despliegue.
