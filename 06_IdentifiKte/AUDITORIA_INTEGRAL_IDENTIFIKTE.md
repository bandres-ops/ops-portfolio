# AUDITORÍA INTEGRAL DE IDENTIFIKTE

## 1. Resumen ejecutivo

IdentifiKTe es una plataforma SaaS multi-organización para crear eventos, recibir registros, vender entradas, procesar pagos con Mercado Pago, emitir QR, validar accesos, gestionar staff, formularios, reportes, branding, emails y operaciones geolocalizadas.

La base funcional es considerable y contiene buenas decisiones técnicas: JWT con sesiones revocables, MFA, HMAC para QR, check-in atómico, firma de webhooks de Mercado Pago, PostgreSQL con RLS, cola de emails persistida en DB y health checks para DB y Redis.

No considero el sistema listo para producción seria sin trabajo adicional. Los principales motivos son:

- Fallback de contraseñas en texto plano y hashes débiles.
- Uso inconsistente de `db.query()` y `db.pool.query()` para multitenancy/RLS.
- CI incompleto: no ejecuta obligatoriamente backend tests, lint, integración ni E2E.
- Deployment que referencia `docker-compose.prod.yml`, ausente del repositorio auditado.
- Suites de tests no ejecutables en el entorno porque faltan dependencias de Vitest.
- Features comerciales parcialmente implementadas o conectadas mediante proxies incorrectos.

Conclusión general:

```text
SÍ, CON LIMITACIONES
```

Está suficientemente avanzado para pilotos controlados, pero no para afirmar que soporta producción seria, dinero real y eventos masivos sin resolver primero los riesgos críticos.

## 2. Arquitectura

```text
Organizador / Staff / Asistente
            │
            ▼
Frontend Admin React/Vite
Staff Mobile PWA
Attendee Web React/Vite
Attendee Mobile Expo
Marketing Astro
            │
            ▼
API Express 5
            │
     ┌──────┼────────┐
     ▼      ▼        ▼
Controllers Services Middleware
            │
            ▼
PostgreSQL
            │
     ┌──────┼─────────────┐
     ▼      ▼             ▼
 Redis   Storage       Mercado Pago
         local/S3/R2
            │
            ▼
     Email jobs / Workers
```

El backend utiliza rutas, middleware de autenticación/permisos/validación, controllers, services y SQL directo. La separación existe, pero varios controllers superan 700-1.000 líneas y concentran SQL, reglas de negocio, transacciones, cálculos y serialización.

## 3. Stack

| Área | Tecnología |
|---|---|
| Backend | Node.js, Express 5 |
| Frontend admin | React 19, Vite 8 |
| Attendee web | React 19, Vite 8 |
| Attendee mobile | Expo 57, React Native 0.86 |
| Staff mobile | React/Vite PWA |
| Marketing | Astro 7 |
| Base de datos | PostgreSQL |
| Cache | Redis 6 |
| Realtime | Socket.IO 4 |
| Validación | Zod |
| Auth | JWT, bcryptjs, cookies HTTP-only |
| MFA | otplib/TOTP |
| Pagos | Mercado Pago; adapters Stripe presentes |
| Email | SMTP, Resend, Mailgun/Postmark adapters |
| Storage | Local, S3, Cloudflare R2 |
| QR | `qrcode`, HMAC SHA-256 |
| Mapas | Leaflet |
| Observabilidad | Pino, Sentry, métricas Prometheus-style |
| Tests | Vitest, Supertest, Testing Library, Playwright |
| Performance | k6 |
| Deploy | Docker, GitHub Actions, VPS/Docker Compose |

## 4. Mapa del repositorio

```text
06_IdentifiKte/
├── identifikte-events-api/  # API, DB, auth, pagos, jobs y realtime
├── identifikte-admin/       # Panel organizador/superadmin/scanner
│   └── staff-mobile/        # PWA de staff y GPS
├── identifikte-attendee-web/ # Portal web de asistentes
├── identifikte-attendee/     # App móvil Expo
├── identifikte-marketing/    # Sitio Astro
├── e2e-audit/                # Playwright
├── docs/                     # Documentación
├── infra/                    # Observabilidad
├── performance/              # Escenarios k6
├── .github/workflows/        # CI, deploy y backups
├── docker-compose.yml
└── full_schema_temp.sql
```

El repositorio contiene dos experiencias de asistentes y la app de staff está anidada dentro del proyecto admin. El compose principal no levanta PostgreSQL aunque la documentación lo menciona. El deploy referencia `docker-compose.prod.yml`, que no existe en el repositorio auditado.

## 5. Base de datos

Dominios principales:

- Auth: `users`, `auth_refresh_sessions`, `password_reset_tokens`, MFA y magic links.
- Tenancy: `organizations`, `events_base`, `staff`, `staff_locations`, `scans`, `audit_logs`.
- Asistentes: `registrations_base`, `attendees`, `ticket_transfers`, `event_coupons`.
- Billing: `plans`, `subscriptions`, `invoices`, `billing_details`, `payments`, `usage`.
- Jobs: `email_jobs`, `email_logs`, `export_jobs`.
- Cashless: `wallets`, `wallet_transactions`, `vendors`, `vendor_sales`.

Existen aproximadamente 47 migraciones. El modelo utiliza simultáneamente `events/events_base` y `registrations/registrations_base` mediante vistas y rediseños sucesivos. Esto aumenta el riesgo de que una query omita soft deletes o utilice una relación distinta.

Se habilita RLS en varias tablas mediante `db/migrations/0014_multi_tenant_architecture/up.sql`. El contexto se aplica desde `src/config/database.js`, pero `db.query()` y `db.pool.query()` no tienen el mismo comportamiento. Esto es un riesgo importante de consistencia del aislamiento tenant.

Hay índices para `organization_id`, `event_id`, emails, QR, timestamps, pagos, check-in y auditoría. No se pudo ejecutar `EXPLAIN ANALYZE` sobre una DB real.

## 6. Autenticación y seguridad

El login administrativo usa rate limiting, validación, password verification, MFA opcional, access JWT, refresh session persistida y cookie HTTP-only.

Puntos positivos:

- JWT verifica algoritmo, issuer y audience.
- Se controla `token_version`.
- Las sesiones refresh pueden revocarse.
- Existe MFA TOTP y recovery codes.
- Hay rate limiting para login y reset.

### Hallazgo crítico

`src/controllers/authController.js:212-246` acepta bcrypt, HMAC-SHA256, SHA-256, MD5 y texto plano:

```javascript
if (password === stored) {
  return { valid: true, needsRehash: true };
}
```

Severidad: `CRITICAL`.

El middleware CSRF valida `Origin` cuando existe, pero permite requests sin `Origin`. La seguridad final depende del uso de cookies y `SameSite`.

Helmet configura CSP, HSTS, `nosniff`, Referrer Policy y Permissions Policy. En desarrollo el error handler puede devolver stack traces y detalles internos.

## 7. Organizaciones y permisos

Roles identificados:

- `superadmin`
- `saas_owner`
- `owner`
- `admin`
- `staff`
- `attendee`

Roles operativos de staff:

- `kiosk`
- `checker`
- `lead`
- `coordinator`

Los permisos se centralizan parcialmente en `src/middleware/auth.js`, con permisos como `registrations.read`, `staff.create`, `location.update`, `scanner.access` y otros.

Existe `resolveEventAccess`, validación por organización y permisos por evento. Sin embargo, el aislamiento depende de múltiples capas: middleware, filtros SQL y RLS. La mezcla de `db.query` y `db.pool.query` debe considerarse riesgo alto.

## 8. Eventos

Flujo observado:

```text
Crear evento → Configurar → Publicar → Registrar/vender → Operar → Finalizar/archivar
```

Se almacenan nombre, slug, fechas, ubicación, estado, organización, configuración JSONB, capacidad, precio, formulario, checkpoints y branding.

El sistema utiliza simultáneamente `admin_id` y `organization_id` en distintas partes. La resolución comercial contiene una relación histórica mediante `admin_id/owner_id` que debería consolidarse con `organization_id`.

## 9. Formularios

Implementado:

- builder;
- campos requeridos;
- opciones y límites;
- validación Zod;
- cálculo de precios dinámicos;
- secciones;
- preview;
- datos adicionales JSONB;
- exportación.

El endpoint público de archivos es:

```text
POST /api/public/events/:slug/upload
```

Pero `src/controllers/publicController.js:122-127` usa `allowsFreeEvents` como proxy para permitir archivos. Esto es incorrecto:

```text
FILE_UPLOADS ≠ FREE_EVENTS
```

La lógica condicional avanzada y el almacenamiento ampliado deben clasificarse como `PARTIAL`.

## 10. Ticketing

El sistema distingue parcialmente entre `registration`, `ticket`, `purchase`, `attendee` y `ticket_transfer`, pero la entidad central es `registration`.

Precio, pago, QR y check-in viven principalmente en la inscripción. No existe una entidad `orders` claramente dominante, lo que complica compras múltiples, refunds parciales, conciliación y chargebacks por orden.

## 11. QR y scanner

El QR usa:

```text
idk:v1:{eventId}:{registrationId}:{signature}
```

La firma es HMAC-SHA256 con secreto por evento. Se valida formato, evento, registro y estado de pago.

El check-in realiza un update atómico:

```text
UPDATE registrations
SET checked_in = TRUE
WHERE event_id = $1
  AND id = $2
  AND payment_status = 'paid'
  AND checked_in = FALSE
```

Esto evita doble check-in concurrente. El log de scan se inserta después y fuera de una transacción conjunta; si falla, el check-in permanece válido pero se pierde trazabilidad.

## 12. Pagos y Mercado Pago

El checkout realiza validación de capacidad, formulario, precio, cupones, billing, comisión y monto cero antes de crear la preference.

El webhook valida:

- `x-signature`;
- `x-request-id`;
- `data.id`;
- timestamp;
- HMAC;
- monto;
- moneda;
- metadata/evento;
- transiciones de estado.

También usa locks y protege estados terminales.

Riesgos:

- No se observa una tabla durable de recepción de webhooks.
- La idempotencia depende principalmente del estado de la inscripción.
- La conciliación financiera completa no está centralizada en un ledger.
- En desarrollo puede saltarse la validación si falta el webhook secret.

## 13. Planes y suscripciones

Planes observados:

- Starter legacy;
- Standard;
- Pro;
- Business legacy;
- Enterprise.

El working tree contiene una migración no comprometida:

```text
db/migrations/0047_commercial_plan_limits/
```

Modelo esperado en los cambios locales:

| Plan | Precio fijo | Fee | Asistentes/evento | Eventos | Free events |
|---|---:|---:|---:|---|---|
| Standard | 0 | 8% | 1.000 | Ilimitados pagos | No |
| Pro | DB | 5% | 10.000 | Ilimitados | Sí |
| Enterprise | Custom | Custom | Custom | Custom | Custom |

Entitlements observados:

```text
FORMS, FILE_UPLOADS, ADVANCED_FORMS, LIVE_MAP, GPS_TRACKING,
OPERATION_GROUPS, VEHICLE_TRACKING, CHECKPOINTS, LIVE_OPERATIONS,
ADVANCED_ANALYTICS, ADVANCED_EXPORTS, ADVANCED_BRANDING,
AUTOMATIONS, WHITE_LABEL, CUSTOM_INTEGRATIONS, FREE_EVENTS
```

El frontend todavía contiene referencias a Business en `identifikte-admin/src/utils/access.js`. La configuración nueva no estaba en `HEAD` al momento de la auditoría.

## 14. Staff y asistentes

Staff soporta altas, invitaciones, roles, permisos, asignación a eventos, reset de contraseña, desactivación, scanner, ubicación y exportación.

Los asistentes tienen datos personales, registros, sesiones, transferencias, pagos, QR y check-in. También pueden existir datos médicos o de salud. Hay endpoint específico para revelar información médica con auditoría.

El sistema debe reforzar minimización, retención y borrado de PII/GPS.

## 15. Emails, jobs y Redis

Existe cola persistida en `email_jobs`, worker, reintentos, visibility timeout, batch limitado y scheduler de recordatorios.

Tipos de email:

- QR;
- reset password;
- bienvenida;
- pago pendiente;
- password changed;
- recordatorios;
- transferencias;
- magic links.

Redis se usa para cache, rate limiting y adapter Socket.IO. Si Redis cae, el sistema queda degradado en cache, rate limiting y realtime multi-instancia.

`financeWorker.js` funciona de forma provisional y contiene adaptación mediante response mock para reutilizar código orientado a HTTP.

## 16. Archivos

Providers:

- local;
- S3;
- R2.

Se validan MIME, extensión, magic bytes y tamaño de 5 MB. SVG está excluido y los nombres son criptográficamente aleatorios.

Riesgos:

- uploads públicos;
- URLs públicas para documentos potencialmente privados;
- tokens aceptados por query string en `/uploads`;
- ausencia de antivirus;
- ausencia de limpieza clara de archivos abandonados.

## 17. GPS y mapas

Implementado parcialmente:

- Leaflet;
- mapa operativo;
- ubicación de staff;
- Socket.IO;
- historial de ubicaciones;
- geofencing;
- checkpoints;
- PWA de staff.

No se confirmó como completo el seguimiento de buses, rutas, grupos, asistentes o analítica GPS.

El endpoint HTTP valida `GPS_TRACKING`, pero el handler Socket.IO `staff:update-location` no muestra un control equivalente de entitlement. Esto puede permitir enviar ubicación desde Standard aunque el mapa esté bloqueado.

Estado: `PARTIAL`.

## 18. Analytics

El dashboard básico calcula total, pagos, ventas, pendientes, fallidos, check-ins, pendientes de ingreso, ausentes, ingresos, capacidad, actividad de scanners, cupones y ventas por tipo de ticket.

Esto es suficiente como base Standard.

Analytics avanzado, histórico, comparativo, por scanner, checkpoint, grupo y GPS se encuentra parcial o no confirmado.

Hay riesgo semántico porque `paid` y `sold` se calculan con la misma condición. Deben definirse formalmente ventas, registros, asistentes, tickets y check-ins.

## 19. Frontend/UX

El admin incluye dashboards, configuración, formularios, scanner, staff, superadmin, billing, mapas, finanzas, auditoría y cashless.

Archivos grandes:

- `PublicEventPage.jsx`: aproximadamente 1.033 líneas.
- `StaffScannerPage.jsx`: aproximadamente 835.
- `EventDashboardPage.jsx`: aproximadamente 777.
- `SaaSSuperAdminPage.jsx`: aproximadamente 736.
- `OperationalMapPage.jsx`: aproximadamente 574.

Esto dificulta mantenimiento y pruebas. Existe lógica comercial frontend en `utils/access.js`; la API debe seguir siendo la fuente de seguridad.

Se observaron estados de carga, toasts, empty states y error boundary, pero también inconsistencias de idioma, encoding y componentes demasiado grandes.

## 20. Mobile

La app attendee usa Expo, React Native, Expo Router, Secure Store, AsyncStorage y QR.

Staff mobile es una PWA con GPS, Socket.IO, dashboard y perfil. Su propia UI reconoce que el modo reposo del teléfono puede pausar la sincronización, por lo que no equivale a tracking nativo garantizado.

Admin también posee Capacitor Android con geolocation, background geolocation y preferences. Se observó `cleartext` habilitado en configuración Capacitor, que debe revisarse antes de producción.

## 21. Infraestructura y deploy

Existe Docker para API y admin y compose para desarrollo. El compose principal no incluye PostgreSQL.

GitHub Actions construye imágenes de API, admin y attendee y luego ejecuta por SSH:

```text
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

Ese archivo no está presente en el repositorio auditado. Esto vuelve el deploy no reproducible desde el código versionado.

Existe workflow diario de `pg_dump` a R2, pero no se evidenció restore periódico, retención, checksum verificado o alerta completa.

## 22. Observabilidad

Implementado:

- Pino;
- Sentry;
- correlation IDs;
- métricas;
- `/health`;
- `/health/live`;
- `/health/ready`;
- dashboards Grafana provisionados.

`/health` verifica DB y Redis, y `/health/ready` devuelve 503 si alguno falla. Esto es una fortaleza.

No se confirmó tracing distribuido, alerting operativo, on-call ni dashboards completos de negocio.

## 23. Tests

Backend contiene tests unitarios e integración para auth, billing, pagos, webhooks, concurrencia, scanner, resilience y aislamiento tenant.

Sin embargo, la suite no pudo ejecutarse porque Vitest no estaba disponible:

```text
vitest no se reconoce como comando
```

El proyecto E2E tiene Playwright, pero su `package.json` contiene un script placeholder que termina con error.

La verificación de sintaxis sí se ejecutó:

```text
128 archivos JavaScript
0 errores de sintaxis
```

CI no ejecuta obligatoriamente backend tests, lint, integración, E2E, migraciones ni builds de todos los frontends.

## 24. Performance y escalabilidad

Fortalezas:

- índices;
- paginación parcial;
- Redis;
- cache público;
- export jobs;
- transacciones;
- check-in atómico;
- batch de emails;
- Socket.IO Redis adapter.

Cuellos potenciales:

- dashboards con subqueries;
- JSONB excesivo;
- exportaciones en memoria;
- polling de workers sobre DB;
- controllers grandes;
- almacenamiento local;
- falta de benchmarks de 10.000 check-ins o 100.000 asistentes.

No es posible afirmar capacidad de 10.000 asistentes únicamente desde el repositorio.

## 25. Internacionalización

El sistema está orientado principalmente a Argentina:

- ARS;
- Mercado Pago;
- español;
- DNI/CUIT;
- provincias;
- teléfonos argentinos;
- textos hardcodeados.

No se observó un sistema i18n central. La internacionalización completa está `NOT IMPLEMENTED`.

## 26. Deuda técnica

### CRITICAL

- passwords legacy débiles;
- aislamiento tenant distribuido;
- deployment no reproducible;
- entitlements realtime no uniformes;
- suite crítica no ejecutable localmente.

### HIGH

- controllers gigantes;
- planes duplicados;
- Business/Starter mezclados;
- falta de ledger financiero;
- backups sin restore probado;
- CI tolera fallos.

### MEDIUM

- JSONB excesivo;
- sin API versioning;
- E2E incompletas;
- PWA GPS dependiente del navegador;
- exports provisionales;
- documentación desactualizada.

### LOW

- encoding mojibake;
- scripts legacy;
- README desactualizado;
- inconsistencias de naming.

## 27. Código muerto / incompleto

Stubs explícitos:

- `src/services/billing/gatewayAdapter.js`.
- `src/services/billing/stripeAdapter.js`.
- métodos abstractos de `BaseStorageAdapter.js`.

Código provisional:

- `src/workers/financeWorker.js`.

Features parciales:

- analytics avanzado;
- automatizaciones;
- white label;
- integraciones custom;
- vehicle tracking;
- grupos y operación avanzada;
- rutas;
- métricas históricas;
- offline real;
- internacionalización.

La UI, dependencias o textos comerciales no prueban por sí mismos que una feature esté implementada.

## 28. Riesgos de seguridad

| Severidad | Riesgo | Archivo/Área | Impacto |
|---|---|---|---|
| CRITICAL | Contraseñas plaintext, MD5 y SHA-256 | `authController.js` | Compromiso de cuentas |
| HIGH | RLS inconsistente | `database.js`, controllers | Riesgo tenant/IDOR |
| HIGH | Upload usa `FREE_EVENTS` como proxy | `publicController.js` | Entitlements incorrectos |
| HIGH | Token en query string | `routes/uploads.js` | Filtración de tokens |
| HIGH | GPS Socket.IO sin entitlement equivalente | `index.js` | Standard podría enviar ubicación |
| HIGH | Compose de producción ausente | `.github/workflows/deploy.yml` | Deploy no reproducible |
| HIGH | CI tolera tests/lint fallidos | `.github/workflows/ci.yml` | Código defectuoso puede llegar a main |
| MEDIUM | Sin tabla durable de webhooks | Mercado Pago | Conciliación/replay difíciles |
| MEDIUM | Sin antivirus | Uploads | Riesgo de archivos maliciosos |
| MEDIUM | CSRF permite requests sin Origin | `csrf.js` | Riesgo residual con cookies |
| LOW | Encoding roto | múltiples archivos | UX y debugging |

## 29. Top 20 problemas

1. Contraseñas legacy inseguras — `CRITICAL`.
2. Modelo tenant/RLS inconsistente — `CRITICAL`.
3. Deploy productivo incompleto — `HIGH`.
4. CI no protege backend — `HIGH`.
5. Entitlement de archivos basado en free events — `HIGH`.
6. GPS realtime sin entitlement uniforme — `HIGH`.
7. Migración comercial no comprometida — `HIGH`.
8. Billing resolution con relaciones históricas mezcladas — `HIGH`.
9. Falta de ledger financiero robusto — `HIGH`.
10. Falta de tabla durable de webhooks — `MEDIUM/HIGH`.
11. Controllers excesivamente grandes — `HIGH`.
12. Suites no ejecutables localmente — `HIGH`.
13. E2E con script placeholder — `MEDIUM`.
14. Backups sin restore probado — `HIGH`.
15. Retención de PII y GPS no definida — `HIGH`.
16. Archivos privados con posibles URLs públicas — `HIGH`.
17. Tokens en query string — `MEDIUM`.
18. Internacionalización inexistente — `MEDIUM`.
19. Dashboard con semántica ambigua — `MEDIUM`.
20. Workflows y documentación divergentes — `MEDIUM`.

## 30. Top 20 fortalezas

1. Check-in atómico.
2. HMAC por evento para QR.
3. Verificación server-side del QR.
4. Firma y validación de Mercado Pago.
5. Refresh sessions revocables.
6. Validación JWT con issuer/audience.
7. MFA TOTP.
8. Rate limiting distribuible.
9. RLS implementado en múltiples dominios.
10. `organization_id` ampliamente utilizado.
11. Soft deletes.
12. Migraciones históricas organizadas.
13. Tests de concurrencia.
14. Tests de tenant isolation.
15. Cola persistida de emails.
16. Reintentos de jobs.
17. Health checks separados live/ready.
18. Validación de magic bytes.
19. Exclusión de SVG.
20. Base Standard funcional para ticketing, formularios, QR, scanner y reportes.

## 31. Matriz de madurez

| Dominio | Estado | Madurez | Riesgo | Tests |
|---|---|---|---|---|
| Auth | Functional but needs work | Media | Alta | Unit |
| MFA | Production ready parcial | Media | Media | Parcial |
| Multitenancy | Functional but needs work | Media | Crítica | Integration |
| Eventos | Functional but needs work | Media | Media | Integration |
| Formularios básicos | Production ready parcial | Media | Media | Unit/frontend |
| Formularios avanzados | Partial | Baja | Media | Limitados |
| Ticketing | Functional but needs work | Media | Alta | Integration |
| QR | Production ready parcial | Media-alta | Media | Unit/integration |
| Scanner | Production ready parcial | Alta | Media | Concurrency |
| Pagos MP | Functional but needs work | Media | Alta | Unit/integration |
| Planes | Partial | Baja-media | Alta | Cambios locales |
| Staff | Functional but needs work | Media | Media | Integration |
| GPS/mapas | Partial | Baja-media | Alta | Limitados |
| Analytics | Partial | Baja-media | Media | Limitados |
| Emails | Functional but needs work | Media | Media | Unit |
| Storage | Functional but needs work | Media | Alta | Limitados |
| CI/CD | Broken/incomplete | Baja | Alta | Insuficientes |
| Backups | Functional but needs work | Baja-media | Alta | Sin restore |
| Internacionalización | Not implemented | Baja | Media | No |

## 32. Roadmap recomendado

### FASE 0 — Bloqueadores críticos

1. Eliminar contraseñas plaintext, MD5 y SHA-256.
2. Unificar todas las consultas bajo contexto tenant seguro.
3. Verificar RLS y `FORCE ROW LEVEL SECURITY` donde corresponda.
4. Separar `FILE_UPLOADS` de `FREE_EVENTS`.
5. Validar entitlements en HTTP y Socket.IO.
6. Hacer reproducible el deployment.
7. Probar Mercado Pago y conciliación.
8. Ejecutar restore real de backup.

### FASE 1 — Estabilidad

1. Hacer obligatorio backend test/lint/build en CI.
2. Reparar E2E.
3. Alinear Node versions.
4. Formalizar estados de evento, pago y subscription.
5. Añadir idempotency table para webhooks.
6. Agregar pruebas Standard/Pro/Enterprise.
7. Revisar workers y exportaciones.
8. Definir retención de PII, archivos y GPS.

### FASE 2 — Arquitectura

1. Extraer controllers grandes.
2. Centralizar plan y entitlements.
3. Separar repositories y reglas.
4. Consolidar vistas/base tables gradualmente.
5. Crear modelo `orders` si el producto lo necesita.
6. Añadir versionado de API.

### FASE 3 — Producto

1. Consolidar Standard, Pro y Enterprise.
2. Completar CTAs de upgrade.
3. Clasificar features como implementadas, preparadas o roadmap.
4. Completar analytics Pro basados en datos reales.
5. Completar grupos, checkpoints y operación.

### FASE 4 — Escalabilidad

1. Pruebas de carga reales.
2. EXPLAIN de queries críticas.
3. Optimización de dashboards.
4. Separación de workers.
5. URLs firmadas para storage privado.
6. Retención/particionado de scans y logs.
7. Validar realtime multi-instancia.

### FASE 5 — Internacionalización

1. Sistema i18n.
2. Monedas y proveedores por país.
3. Timezone por evento.
4. Documentos y teléfonos por región.
5. Fiscalidad y emails traducibles.

No se recomienda un rewrite total. La plataforma puede evolucionar incrementalmente.

## 33. Archivos críticos

| Archivo | Dominio | Función | Riesgo | Prioridad |
|---|---|---|---|---|
| `src/app.js` | API | Middleware y rutas | Alto | P0 |
| `src/index.js` | Realtime | HTTP/Socket.IO | Alto | P0 |
| `src/config/database.js` | DB | Pool/RLS | Crítico | P0 |
| `src/middleware/auth.js` | Auth/RBAC | JWT/permisos | Crítico | P0 |
| `src/controllers/authController.js` | Auth | Login/MFA/passwords | Crítico | P0 |
| `src/controllers/mercadoPagoController.js` | Pagos | Checkout/webhook | Crítico | P0 |
| `src/services/mercadoPagoService.js` | Pagos | MP y firmas | Crítico | P0 |
| `src/services/billing/planResolutionService.js` | Billing | Fee/plan | Alto | P0 |
| `src/services/billing/featureEntitlementService.js` | Billing | Entitlements | Alto | P0 |
| `src/middleware/checkLimits.js` | Límites | Límites de plan | Alto | P0 |
| `src/controllers/adminController.js` | Eventos/scanner | Check-in/métricas | Alto | P1 |
| `src/middleware/upload.js` | Archivos | Upload security | Alto | P1 |
| `src/routes/uploads.js` | Archivos | Acceso a archivos | Alto | P1 |
| `src/controllers/locationController.js` | GPS | Tracking | Alto | P1 |
| `.github/workflows/ci.yml` | CI | Calidad | Alto | P0 |
| `.github/workflows/deploy.yml` | Deploy | Producción | Crítico | P0 |
| `.github/workflows/postgres-backup-r2.yml` | Backup | Backup DB | Alto | P0 |

## 34. Diagramas de flujo

### Login

```text
Login → rate limit → validación → password → MFA opcional
→ refresh session → access JWT → cookie HTTP-only
```

### Crear evento

```text
Auth/role → checkLimits → Zod → organización/plan
→ crear evento → audit log
```

### Registro

```text
Evento público → formulario → capacidad → validación
→ cálculo → cupón → plan → monto cero
→ registration → preference Mercado Pago
```

### Pago

```text
Mercado Pago → webhook → firma → payment API
→ monto/moneda → lock → FSM → estado → QR → email
```

### Scanner

```text
scan → auth staff → permiso → HMAC → update atómico
→ scan log → válido/usado/inválido
```

### GPS

```text
Staff Mobile → coordenadas → Socket.IO → auth/evento
→ persistencia → geofence → mapa operativo
```

El punto pendiente principal es verificar entitlement dentro del path Socket.IO.

## 35. Conclusión

### ¿IdentifiKTe está listo hoy para clientes reales?

```text
SÍ, CON LIMITACIONES
```

### ¿Está listo para manejar dinero real?

```text
SÍ, CON LIMITACIONES
```

Mercado Pago tiene controles importantes, pero faltan garantías operativas suficientes en conciliación, ledger, webhooks persistidos, refunds, monitoring y pruebas end-to-end ejecutables.

### ¿Está listo para un evento de 1.000 asistentes?

```text
PROBABLEMENTE SÍ, CON PRUEBAS OPERATIVAS
```

### ¿Está listo para 10.000 asistentes?

```text
NO DETERMINABLE FROM REPOSITORY
```

### ¿Está listo para producción seria?

```text
NO
```

### Cinco riesgos prioritarios

1. Contraseñas legacy inseguras.
2. Aislamiento tenant/RLS inconsistente.
3. Deployment no reproducible.
4. Conciliación e idempotencia financiera incompletas.
5. CI y tests críticos incompletos.

### Cinco fortalezas a preservar

1. Check-in atómico.
2. HMAC por evento para QR.
3. Refresh sessions revocables.
4. Validación de firmas y montos de Mercado Pago.
5. Cola persistida de emails con reintentos.

## Estado de Git durante la auditoría

La auditoría fue realizada en modo lectura. No se realizaron cambios de código, commits, migraciones, correcciones ni modificaciones de configuración.

El working tree ya contenía cambios locales y archivos no versionados relacionados con el nuevo modelo comercial. Fueron preservados y auditados como estado actual del workspace, diferenciándolos de `HEAD` (`fe26477`).
