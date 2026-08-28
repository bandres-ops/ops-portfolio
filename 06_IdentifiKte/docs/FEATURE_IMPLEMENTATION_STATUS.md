# IDENTIFIKTE
# REAL FEATURE ACTIVATION STATUS AUDIT

Auditoría del repositorio actual al 28 de agosto de 2026. Este documento
clasifica implementación real; no activa planes, no modifica pricing,
entitlements, migraciones históricas ni producción. La matriz comercial de
planes permanece en [FINAL_COMMERCIAL_PLAN_MATRIX.md](./FINAL_COMMERCIAL_PLAN_MATRIX.md).

## SUMMARY

- **TOTAL PRODUCT FEATURES AUDITED:** 56 filas funcionales y de capacidad en la matriz maestra; 3 capacidades adicionales quedaron fuera de la matriz como `PLANNED`.
- **ACTIVE:** 34.
- **PARTIAL:** 6.
- **IMPLEMENTED_UNVERIFIED:** 15.
- **PLANNED:** 3 capacidades fuera de la matriz.
- **INTERNAL:** 1 fila comercial/contractual; además se documentan controles internos.
- **DEPRECATED:** 0.
- **SELLABLE NOW:** 34, sujeto a su entitlement comercial y permisos.
- **LIMITED:** 20.
- **NOT SELLABLE:** 4, incluyendo Connectors sin provider adapter y 3 capacidades planned.

`ACTIVE` significa que existe un flujo de código integrado, enforcement cuando
corresponde, cobertura de tests relevante y build del consumer disponible.
`IMPLEMENTED_UNVERIFIED` se usa cuando el código es sustancial pero falta
validación runtime, proveedor externo o integración PostgreSQL. `PARTIAL`
indica una carencia funcional conocida, no solo una prueba pendiente.

## MASTER IMPLEMENTATION MATRIX

| FEATURE | CATEGORY | ENTITLEMENT | PLAN | BACKEND | FRONTEND | DATA/WORKER | TESTS | BUILD | RUNTIME EVIDENCE | REAL STATUS | SELLABLE NOW | MISSING / NOTES |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Events | Event Management | N/A | ALL | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | CRUD y rutas base presentes. |
| Registrations | Event Management | N/A | ALL | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Flujo público/admin integrado. |
| Basic Forms | Event Management | BASIC_FORMS/FORMS | ALL | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Claves técnicas separadas, producto core. |
| Advanced Forms | Event Management | ADVANCED_FORMS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Gate backend/frontend. |
| File Uploads | Event Management | FILE_UPLOADS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | EXTERNAL NOT VERIFIED | ACTIVE | YES | Storage provider runtime no fue probado. |
| Ticket Sales | Event Management | TICKET_SALES | ALL | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | EXTERNAL NOT VERIFIED | IMPLEMENTED_UNVERIFIED | LIMITED | Mercado Pago live no verificado en esta auditoría. |
| Free Events | Event Management | FREE_EVENTS | PRO+ | COMPLETE | COMPLETE | COMPLETE | PARTIAL | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Cobertura directa menor que ticket sales. |
| Staff Management | Event Management | N/A | ALL | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Staff base; GPS tiene gate separado. |
| Ticket Transfers | Event Management | TICKET_TRANSFERS | ALL | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Initiate/accept/ownership/QR/UI presentes. |
| QR Generation | Access | QR | ALL | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | QR criptográfico y superficies attendee/admin. |
| QR Activation | Access | QR | ALL | COMPLETE | COMPLETE | COMPLETE | PARTIAL | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Cubierto por flujo de ticket/check-in. |
| Scanner / Check-in | Access | SCANNER | ALL | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Staff scanner y prevención de doble scan. |
| Ticket Invalidation | Access | QR | ALL | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Integrado con lifecycle de ticket. |
| Transactional Emails | Communication | N/A | ALL | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | EXTERNAL NOT VERIFIED | IMPLEMENTED_UNVERIFIED | LIMITED | Provider live no verificado. |
| System Automations | Communication | N/A | ALL | COMPLETE | NO UI REQUIRED | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Payment/refund/chargeback/ticket lifecycle. |
| Configurable Automations | Communication | AUTOMATIONS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Rules, actions, worker, retries y enforcement. |
| Advanced Automations | Communication | ADVANCED_AUTOMATIONS | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Conditions, delays, actions y snapshots. |
| Organization Automations | Communication | AUTOMATIONS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Scope organización y recipients presentes. |
| Post-Event Report Delivery | Communication | ADVANCED_ANALYTICS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | EXTERNAL NOT VERIFIED | IMPLEMENTED_UNVERIFIED | LIMITED | Provider de correo live pendiente de verificación. |
| Live Operations Shell | Live Operations | LIVE_OPERATIONS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Command Center y child gates. |
| Live Operations Overview | Live Operations | LIVE_OPERATIONS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Endpoint overview registrado y protegido. |
| Live Map | Live Operations | LIVE_MAP | PRO+ | COMPLETE | COMPLETE | N/A | PARTIAL | PASS | EXTERNAL NOT VERIFIED | IMPLEMENTED_UNVERIFIED | LIMITED | Tiles Carto/OSM no fueron verificados contra proveedor live. |
| Staff GPS Tracking | Live Operations | GPS_TRACKING | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Ingest, permisos y realtime presentes. |
| Checkpoints | Live Operations | CHECKPOINTS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | CRUD y tracking de visitas. |
| Routes | Live Operations | LIVE_OPERATIONS/CHECKPOINTS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Lectura/mutación con gates correctos. |
| Incidents | Live Operations | LIVE_OPERATIONS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | CRUD, evidencia y lifecycle. |
| Alert Center | Live Operations | LIVE_OPERATIONS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Alert lifecycle y UI. |
| Operational Timeline / Activity | Live Operations | LIVE_OPERATIONS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Serialización operacional sin position spam. |
| Vehicle Core / CRUD | Live Operations | VEHICLE_TRACKING | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | No se certificó runtime PostgreSQL/browser. |
| Vehicle Position Tracking | Live Operations | VEHICLE_TRACKING/GPS_TRACKING | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | Derivación staff-phone real; runtime externo pendiente. |
| Vehicle History / Trail | Live Operations | VEHICLE_TRACKING/GPS_TRACKING | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | Retention/runtime histórico no verificado en DB. |
| Vehicle Stops | Live Operations | VEHICLE_TRACKING/GPS_TRACKING | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | Worker/reconciliation real; falta validación integrada. |
| Vehicle Offline State | Live Operations | VEHICLE_TRACKING/GPS_TRACKING | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | Estado durable presente; no live event validation. |
| Vehicle Route Association | Live Operations | VEHICLE_TRACKING | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Validación same-event. |
| Vehicle Checkpoint Events | Live Operations | VEHICLE_TRACKING/CHECKPOINTS | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | Detector, visitas, deduplicación, Timeline, Alert Center y facts canónicos presentes; runtime integrado pendiente. |
| Vehicle Destination Reached | Live Operations | VEHICLE_TRACKING | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | Destino final derivado del último checkpoint de la ruta, idempotente por vehículo/ruta; runtime integrado pendiente. |
| Vehicle Alerts: Offline | Live Operations | VEHICLE_TRACKING | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Rule, occurrence y Alert Center presentes. |
| Vehicle Alerts: Stopped | Live Operations | VEHICLE_TRACKING | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | Regla, occurrence idempotente, reconciliación y recuperación presentes; runtime integrado pendiente. |
| Vehicle Alerts: Route Deviation | Live Operations | VEHICLE_TRACKING | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | Geometría, hysteresis, occurrence, recovery y Alert Center presentes; runtime integrado pendiente. |
| Vehicle Alerts: Checkpoint/Destination | Live Operations | VEHICLE_TRACKING | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | Alertas de eventos puntuales, deduplicación y consumo downstream presentes; runtime integrado pendiente. |
| Basic / Essential Analytics | Intelligence | ESSENTIAL_ANALYTICS | ALL | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Métricas core. |
| Advanced Analytics | Intelligence | ADVANCED_ANALYTICS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | UI/event/org gates. |
| Operational Analytics | Intelligence | OPERATIONAL_ANALYTICS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Fuentes y endpoints por dominio. |
| Operational Summary | Intelligence | OPERATIONAL_ANALYTICS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Finalization, snapshots, recompute y export. |
| Post-Event Report | Intelligence | ADVANCED_ANALYTICS | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Artifact, renderer, preview/download y workflow. |
| Advanced Exports | Intelligence | ADVANCED_EXPORTS | PRO+ | COMPLETE | COMPLETE | COMPLETE | PARTIAL | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | No validación integrada/formatos externos completa. |
| Event Branding | Branding | N/A | ALL | COMPLETE | COMPLETE | COMPLETE | PARTIAL | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Branding base. |
| Advanced Branding | Branding | ADVANCED_BRANDING | PRO+ | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Tokens/configuración con gate. |
| White Label | Branding | WHITE_LABEL | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | EXTERNAL NOT VERIFIED | IMPLEMENTED_UNVERIFIED | LIMITED | Serving público live no verificado. |
| Custom Domain | Branding | WHITE_LABEL | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | EXTERNAL NOT VERIFIED | IMPLEMENTED_UNVERIFIED | LIMITED | DNS/host real no verificado. |
| Custom Email Sender | Branding | CUSTOM_EMAIL_SENDER | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | EXTERNAL NOT VERIFIED | IMPLEMENTED_UNVERIFIED | LIMITED | Verificación/provider live no verificados. |
| Outbound Webhooks | Integrations | OUTBOUND_WEBHOOKS | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | EXTERNAL NOT VERIFIED | IMPLEMENTED_UNVERIFIED | LIMITED | Delivery/HMAC/retry reales; endpoint externo no probado. |
| API Keys | Integrations | CUSTOM_INTEGRATIONS | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | ACTIVE | YES | Secret-once, hash, scopes, revoke y `/api/v1`. |
| Connectors / Custom Integrations | Integrations | CUSTOM_INTEGRATIONS | ENTERPRISE | COMPLETE | COMPLETE | COMPLETE | STRONG | PASS | CODE-LEVEL ONLY | IMPLEMENTED_UNVERIFIED | LIMITED | Slack adapter v1 registrado y ejecutable; proveedor externo aún no verificado live. |
| Custom Limits | Enterprise | N/A | ENTERPRISE | PARTIAL | PARTIAL | COMPLETE | PARTIAL | PASS | CODE-LEVEL ONLY | PARTIAL | LIMITED | Soporte técnico; valores siguen siendo contractuales. |
| SLA / Custom Support | Enterprise | N/A | ENTERPRISE | N/A | NO UI REQUIRED | N/A | NONE | N/A | NONE | INTERNAL | NO | Capacidad contractual, no feature runtime vendible autónoma. |

## EVENT MANAGEMENT

Events, registrations, forms, uploads, staff y ticket transfers tienen rutas,
controllers/services y superficies Admin/attendee correspondientes. Ticket
Sales queda `IMPLEMENTED_UNVERIFIED` solo por no ejecutar proveedor Mercado Pago
live; su código y tests locales están presentes.

## ACCESS

QR generation/activation, scanner/check-in e invalidation están conectados al
lifecycle de tickets. Ticket Transfers tiene controller, history, ownership
semantics, invalidación/aceptación y UI attendee; no se detectó un flujo
placeholder.

## COMMUNICATION

Email transaccional y report delivery tienen workers y tests, pero el proveedor
externo no fue contactado. Automations configurables, avanzadas y de
organización tienen persistence, validation, scheduling, worker, retries y UI.

## LIVE OPERATIONS

El shell `/event/:eventId/operations/*`, overview, mapa, GPS, checkpoints,
routes, incidents, alerts y timeline están registrados. Los endpoints base
usan `LIVE_OPERATIONS`; GPS, checkpoints, vehicles y location permission se
mantienen como gates independientes. Vehicle Tracking tiene implementación real
de CRUD, posición staff-phone, historial, stops y estados, pero se mantiene
`IMPLEMENTED_UNVERIFIED` hasta disponer de validación integrada/runtime.

## INTELLIGENCE

Analytics esencial, avanzado y operacional cuentan con servicios, endpoints,
UI y tests. Operational Summary tiene snapshots/finalization/recompute. Post-
Event Report tiene artifact persistido, renderer, preview/download, workflow y
delivery. Advanced Exports queda limitado por cobertura integrada insuficiente.

## BRANDING

Branding base/avanzado está implementado. White Label, Custom Domain y Custom
Email Sender tienen resolver, servicios, UI y tests; su serving DNS/provider no
se verificó contra sistemas externos, por lo que no se certifican plenamente
como `ACTIVE`.

## INTEGRATIONS

API Keys es una capacidad ejecutable con auth runtime y management UI. Webhooks
tiene CRUD, selección de eventos, HMAC, SSRF protection, delivery worker,
retries, history, test y retry manual; falta únicamente verificación contra un
endpoint externo real. Connectors tiene framework seguro, credenciales cifradas,
OAuth/ejecución/worker/UI y ahora un adapter real de Slack Incoming Webhook,
con validación estricta, operación `messages.send` y UI de instalación. La
entrega externa todavía no fue certificada contra Slack live.

## ENTERPRISE

Enterprise-only real o condicionado: Vehicle Tracking, Advanced Automations,
White Label, Custom Integrations, Outbound Webhooks y Custom Email Sender.
Custom Limits y SLA no deben comunicarse como “ilimitado” ni como feature
runtime autónoma.

## ACTIVE

Events; Registrations; Basic Forms; Advanced Forms; File Uploads; Free Events;
Staff Management; Ticket Transfers; QR Generation; QR Activation; Scanner /
Check-in; Ticket Invalidation; System Automations; Configurable Automations;
Advanced Automations; Organization Automations; Live Operations Shell; Live
Operations Overview; Staff GPS Tracking; Checkpoints; Routes; Incidents; Alert
Center; Operational Timeline / Activity; Vehicle Route Association; Vehicle
Alerts Offline; Basic Analytics; Advanced Analytics; Operational Analytics;
Operational Summary; Post-Event Report; Event Branding; Advanced Branding; API
Keys.

## PARTIAL

### Connectors / Custom Integrations

**WHAT EXISTS:** registry contract, encrypted credentials, OAuth, executions,
worker, management UI y adapter Slack v1 para `messages.send`.

**WHAT IS MISSING:** validación contra Slack live y adapters adicionales si se
requieren otros proveedores.

**SEVERITY:** P2. **SELLABLE:** LIMITED. **NEXT FIX:** probar Slack en un
workspace sandbox y mantener revalidación/secret redaction.

### Custom Limits

**WHAT EXISTS:** resolución y persistencia de límites custom.

**WHAT IS MISSING:** no es un catálogo técnico “unlimited” ni tiene UI
contractual completa.

**SEVERITY:** P3. **SELLABLE:** LIMITED. **NEXT FIX:** mantener contractual y
documentar límites efectivos por organización.

## IMPLEMENTED BUT UNVERIFIED

- Ticket Sales — código/tests Mercado Pago presentes; proveedor live no probado.
- Transactional Emails — worker/provider path presente; envío live no probado.
- Post-Event Report Delivery — workflow/retries/snapshots presentes; provider live no probado.
- Live Map — Leaflet + Carto/OSM presente; tiles live no verificados.
- Vehicle Core / CRUD, Position, History, Stops y Offline State — código,
  migraciones, workers y tests presentes; PostgreSQL/runtime final pendiente.
- Advanced Exports — endpoints/UI presentes; validación integrada de formatos pendiente.
- White Label — resolver/UI/serving code presente; host público live pendiente.
- Custom Domain — registration/verification/serving code presente; DNS live pendiente.
- Custom Email Sender — validation/storage/provider path presente; provider live pendiente.
- Outbound Webhooks — delivery/HMAC/queue/retry/UI presentes; endpoint externo no probado.

## PLANNED

- **Otros Connectors de proveedores concretos**, además de Slack v1: no hay
  definiciones/adapters adicionales; implementación encontrada: NO.
- **Fleet Management global / hardware GPS / CAN-OBD:** no hay modelo global ni
  pipeline dedicado; implementación encontrada: NO.
- **Features fuera de la matriz actual** (badge printing, kiosks, agendas,
  sponsors, networking, lead retrieval, certificates): docs/inventario externo,
  implementación actual suficiente: NO.

## SYSTEM / INTERNAL

- Internal entitlement resolution (`featureEntitlementService` y
  `planResolutionService`).
- Workers/event bus/reconciliation, RLS, RBAC, tenant context y permisos de
  ubicación.
- SLA / Custom Support y System Automations como capacidades de plataforma;
  no deben contarse como feature comercial configurable.

## DEPRECATED / LEGACY

No se encontró una feature comercial implementada y marcada explícitamente
`DEPRECATED`. Se detectaron aliases históricos de planes (`starter`,
`professional`, `legacy_pro`) y la clave histórica `allows_operational_tools`;
siguen siendo compatibilidad, no una segunda matriz runtime.

## PROMPT-DESIGNED FEATURE CHECK

| FEATURE | REPO RESULT | STATUS |
|---|---|---|
| Automations V2 | Registry, services, worker, UI y tests reales | ACTIVE |
| Vehicle Tracking | Servicios, migraciones, rutas, UI y tests; runtime integrado pendiente | IMPLEMENTED_UNVERIFIED |
| Vehicle Alerts | Reglas, detectores, occurrences, Alert Center, Timeline y facts canónicos | IMPLEMENTED_UNVERIFIED |
| Advanced Automations | Engine, conditions, delays, actions, snapshots, UI/tests | ACTIVE |
| Organization Automations | Scope, recipients, routes, UI/tests | ACTIVE |
| Outbound Webhooks | CRUD, delivery, HMAC, retries, UI/tests | IMPLEMENTED_UNVERIFIED |
| White Label | Resolver, UI, serving y tests; proveedor/host live pendiente | IMPLEMENTED_UNVERIFIED |
| Custom Domain | Service/UI/tests; DNS live pendiente | IMPLEMENTED_UNVERIFIED |
| Custom Email Sender | Storage, verification, provider path/UI/tests | IMPLEMENTED_UNVERIFIED |
| API Keys | CRUD, hashing, scopes, auth runtime, UI/tests | ACTIVE |
| Connectors | Slack v1 registrado con adapter, credenciales y ejecución; live provider pendiente | IMPLEMENTED_UNVERIFIED |
| Ticket Transfers | Backend/attendee/admin/history/tests | ACTIVE |
| Operational Analytics | Services, routes, UI, snapshots/tests | ACTIVE |
| Operational Summary | Finalization, snapshots, recompute/API/UI/tests | ACTIVE |
| Post-Event Report | Artifact, renderer, workflow/API/UI/tests | ACTIVE |
| Post-Event Delivery | Durable workflow/delivery/retries; provider live pendiente | IMPLEMENTED_UNVERIFIED |

## CODE REACHABILITY

- **UNREGISTERED ROUTES:** no se encontró un controller comercial principal sin
  registro en `admin.js`/`organization.js` durante la auditoría de rutas.
- **UNREGISTERED WORKERS:** email, automations, connectors y post-event report
  están importados/iniciados desde `src/index.js`; finance/retention mantienen
  sus entrypoints propios.
- **UNUSED SERVICES:** no se marcó un servicio comercial solo por no tener UI;
  los paths principales tienen consumidores. El registry contiene Slack v1;
  no contiene providers adicionales ocultos.
- **DEAD COMMERCIAL CODE:** `Stripe` devuelve `CHECKOUT_NOT_SUPPORTED` y no es
  provider comercial activo; connectors sin adapter devuelven
  `CONNECTOR_NOT_AVAILABLE`; placeholders “Próximamente” de Configuration no
  se contaron como features activas.

## TEST COVERAGE

- **BACKEND TEST FILES:** suite completa: 112 files collected; 105 unit files
  passed, 470 tests passed, 41 skipped. Las suites de integración se intentaron.
- **BACKEND TESTS:** PASS para unitarios y focused domains: entitlement matrix,
  automations, vehicles, ticket transfers, webhooks, API keys, branding,
  analytics, reports y migraciones.
- **ADMIN TESTS:** PASS — 20 files, 69 tests.
- **ATTENDEE TESTS:** PASS — 2 files, 5 tests.
- **STAFF TESTS:** BLOCKED — Vitest no inicia porque falta `vite-plugin-pwa` en
  el entorno compartido de staff-mobile.
- **INTEGRATION:** BLOCKED BY ENVIRONMENT — las suites que requieren DB no
  pudieron preparar migraciones.
- **POSTGRESQL:** BLOCKED BY ENVIRONMENT — `ECONNREFUSED 127.0.0.1:5433`.
  Además de suites skipped por esa preparación, tenant-isolation no pudo
  completar sus fixtures; no se interpreta como evidencia de bypass de tenant.

## BUILDS

- **BACKEND:** PASS.
- **ADMIN:** PASS.
- **ATTENDEE:** PASS.
- **STAFF:** BLOCKED — `vite-plugin-pwa` no resoluble en la instalación
  compartida.
- **GIT DIFF --CHECK:** PASS; solo warnings de normalización LF/CRLF.

## CANONICAL MATRIX UPDATE

- **FINAL_COMMERCIAL_PLAN_MATRIX.md UPDATED:** NO en esta auditoría.
- **STATUS ROWS CHANGED:** ninguno; la matriz comercial conserva el contrato
  de planes y entitlements. Este documento agrega el estado de implementación
  independiente solicitado.
- **ENTITLEMENTS CHANGED:** NO.
- **PLAN MAPPINGS CHANGED:** NO.

La matriz comercial ya distingue `Custom Limits` y `SLA / Custom Support` como
parciales. Las clasificaciones más conservadoras de esta auditoría no cambian
planes ni activan producto; deben revisarse antes de una certificación comercial
posterior.

## FILES

- **FILES MODIFIED:** `docs/FEATURE_IMPLEMENTATION_STATUS.md`.
- **MIGRATIONS:** NONE.
- **PLAN CATALOG:** UNCHANGED.
- **ENTITLEMENTS:** UNCHANGED.
- **PRODUCTION DB:** UNCHANGED.
- **UNRELATED WORKING TREE:** PRESERVED.

## FINAL READINESS

- **PRODUCT IMPLEMENTATION STATUS:** MOSTLY IMPLEMENTED.
- **ACTIVE COMMERCIAL FEATURES:** core event/access, automations, Live
  Operations, GPS, checkpoints, routes, incidents, alerts, timeline, analytics,
  reports, branding base/advanced, API Keys.
- **PARTIAL COMMERCIAL FEATURES:** connector providers y custom limits.
- **UNVERIFIED COMMERCIAL FEATURES:** provider-dependent email/payment/webhook,
  map tiles, White Label/Domain/Email Sender y runtime integrado de Vehicle
  Tracking.
- **PLANNED COMMERCIAL FEATURES:** concrete connectors no registrados, fleet
  global/hardware GPS y capacidades fuera de la matriz.
- **P0 MISSING IMPLEMENTATION GAPS:** ninguno encontrado.
- **P1 MISSING IMPLEMENTATION GAPS:** ninguno para el primer conector.
- **P2 MISSING IMPLEMENTATION GAPS:** ninguno de los gaps de código auditados
  en Vehicle Tracking; queda validación integrada/runtime.
- **P3 MISSING IMPLEMENTATION GAPS:** custom limits UX/observability y cobertura
  menor de algunas features core.

## NEXT IMPLEMENTATION ORDER

1. **FEATURE:** runtime verification for provider-dependent features.
   **CURRENT STATUS:** IMPLEMENTED_UNVERIFIED. **WHY:** evita vender flows sin
   prueba operacional. **EXACT MISSING PIECE:** entorno PostgreSQL y sandbox
   seguro de Mercado Pago, correo, tiles, DNS/webhooks.

## CIERRE 4 — EXTERNAL CORE CODE / CONFIGURATION COMPLETION

- Ticket Sales / Mercado Pago, Transactional Emails, Post-Event Report Delivery
  y Live Map mantienen estado `IMPLEMENTED_UNVERIFIED`: sus flujos de código,
  validaciones, permisos y tests están presentes; no se realizó certificación
  contra proveedores externos.
- Se completó el inventario seguro de variables en
  `identifikte-events-api/.env.production.example`, sin incluir secretos reales.
- El mailer rechaza destinatarios malformados antes de invocar al provider.
- No se modificaron planes, precios, entitlements, providers, migraciones ni
  la base de datos de producción.

## CIERRE 5 — ENTERPRISE EXTERNAL CODE / CONFIGURATION COMPLETION

- Outbound Webhooks, White Label, Custom Domain y Custom Email Sender conservan
  estado `IMPLEMENTED_UNVERIFIED`: el código, wiring, enforcement y fallbacks
  están presentes; la certificación externa queda diferida.
- Se reforzó el bloqueo SSRF para direcciones privadas IPv4 representadas como
  IPv6 mapeado.
- No se modificaron la matriz comercial, precios, entitlements ni secretos de
  producción.

## CIERRE 6 — REMAINING CODE COMPLETION / VERIFICATION PREP

- Advanced Exports conserva `IMPLEMENTED_UNVERIFIED`: CSV/XLSX, paginación,
  permisos, límites de filas, nombres seguros y encoding UTF-8 están presentes;
  los textos controlados por usuario se neutralizan contra formula injection.
- Custom Limits conserva `PARTIAL` únicamente como capacidad contractual/manual:
  la resolución, persistencia, herencia `null` y enforcement técnico existentes
  están activos; no se introduce un panel self-service para límites negociados.
- No se identificaron otros gaps de código dentro del scope de este cierre.

## CERTIFICATION RULE

Una feature solo se marca `ACTIVE` cuando la evidencia del repositorio actual
respalda flujo, enforcement, consumer, tests y build. Entitlement, migración,
documentación o prompt por sí solos no son evidencia de implementación.
