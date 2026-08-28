# IDENTIFIKTE
# FINAL COMMERCIAL PLAN MATRIX CERTIFICATION

Estado certificado contra el código runtime actual, el catálogo canónico de
entitlements y la matriz automatizada. Este documento no modifica planes,
pricing, entitlements ni datos de producción.

## CANONICAL SOURCES

- **BACKEND ENTITLEMENT SERVICE:** `identifikte-events-api/src/services/billing/featureEntitlementService.js`
- **PLAN SOURCE:** tabla `plans`, resuelta por `planResolutionService.js` y `featureEntitlementService.js`; precedencia: override explícito de evento, suscripción activa, plan base y override de organización.
- **AUTOMATED MATRIX:** `identifikte-events-api/tests/unit/entitlementMatrix.unit.test.js`
- **FRONTEND REGISTRY:** `identifikte-admin/src/services/featureEntitlementService.js`
- **FRONTEND GATE:** `useFeatureEntitlement`, `useOrganizationFeatureEntitlement` y `FeatureGate`.
- **BACKEND ENFORCEMENT:** `checkPlanFeature`/`requireFeature`, middleware de permisos y guards específicos por endpoint.

Los valores de migraciones históricas que fueron reemplazados por migraciones
posteriores no son una segunda matriz runtime. La resolución actual y la suite
automatizada son la referencia para esta certificación.

## MASTER FEATURE MATRIX

| FEATURE | CATEGORY | SCOPE | ENTITLEMENT | STANDARD | PRO | ENTERPRISE | FRONTEND | BACKEND | ESTADO | NOTAS |
|---|---|---|---|---:|---:|---:|---|---|---|---|
| Events | Event Management | EVENT | N/A | SYSTEM | SYSTEM | SYSTEM | MATCH | CORE | ACTIVE | Gestión base de eventos. |
| Registrations | Event Management | EVENT / PUBLIC / ATTENDEE | N/A | SYSTEM | SYSTEM | SYSTEM | MATCH | CORE | ACTIVE | Registro público y gestión de inscriptos. |
| Basic Forms | Event Management | EVENT / PUBLIC | BASIC_FORMS / FORMS | YES | YES | YES | MATCH | CORE | ACTIVE | `BASIC_FORMS` y `FORMS` son claves persistidas separadas; la superficie básica es core. |
| Advanced Forms | Event Management | EVENT / PUBLIC | ADVANCED_FORMS | NO | YES | YES | MATCH | GATED | ACTIVE | La UI y el backend separan capacidades avanzadas. |
| File Uploads | Event Management | EVENT / PUBLIC | FILE_UPLOADS | NO | YES | YES | MATCH | GATED | ACTIVE | Requiere gate adicional en superficies de carga. |
| Ticket Sales | Event Management | EVENT / PUBLIC / ATTENDEE | TICKET_SALES | YES | YES | YES | MATCH | GATED | ACTIVE | Venta y pago de entradas. |
| Free Events | Event Management | EVENT / PUBLIC | FREE_EVENTS | NO | YES | YES | MATCH | GATED | ACTIVE | Validación comercial independiente. |
| Staff | Event Management | EVENT / STAFF | N/A | SYSTEM | SYSTEM | SYSTEM | MATCH | CORE | ACTIVE | Staff base; la presencia/GPS tiene gates propios. |
| Ticket Transfers | Event Management | EVENT / ATTENDEE | TICKET_TRANSFERS | YES | YES | YES | MATCH | GATED | ACTIVE | Disponible en los tres planes. |
| QR | Access | EVENT / ATTENDEE | QR | YES | YES | YES | MATCH | GATED | ACTIVE | QR de entradas. |
| Scanner / Check-in | Access | EVENT / STAFF | SCANNER | YES | YES | YES | MATCH | GATED | ACTIVE | Scanner y check-in operacional. |
| Transactional Emails | Communication | EVENT / ATTENDEE / SYSTEM | N/A | SYSTEM | SYSTEM | SYSTEM | SYSTEM | SYSTEM | ACTIVE | Comportamiento transaccional del producto; no implica `AUTOMATIONS`. |
| System Automations | Communication | SYSTEM / EVENT | N/A | SYSTEM | SYSTEM | SYSTEM | SYSTEM | SYSTEM | ACTIVE | Pagos, refunds, chargebacks y activación/invalidez de tickets. No requiere `AUTOMATIONS`. |
| Configurable Automations | Communication | EVENT | AUTOMATIONS | NO | YES | YES | MATCH | GATED | ACTIVE | Ejecución revalida entitlement. |
| Advanced Automations | Communication | EVENT | ADVANCED_AUTOMATIONS | NO | NO | YES | MATCH | GATED | ACTIVE | Capacidades avanzadas y condiciones/acciones adicionales. |
| Organization Automations | Communication | ORGANIZATION | AUTOMATIONS | NO | YES | YES | MATCH | GATED | ACTIVE | Usa el entitlement de automations actualmente aplicado en las rutas de organización. |
| Post-Event Delivery | Communication | EVENT / ORGANIZATION | ADVANCED_ANALYTICS | NO | YES | YES | MATCH | MULTI-GATED | ACTIVE | Reporte y delivery dependen de analytics avanzado y de requisitos de ejecución. |
| Live Operations | Live Operations | EVENT | LIVE_OPERATIONS | NO | YES | YES | MATCH | GATED | ACTIVE | Shell Command Center; no requiere `VEHICLE_TRACKING`. |
| Live Map | Live Operations | EVENT | LIVE_MAP | NO | YES | YES | MATCH | GATED | ACTIVE | El mapa vive dentro de Live Operations; no es un módulo comercial separado. |
| GPS Tracking | Live Operations | EVENT / STAFF | GPS_TRACKING | NO | YES | YES | MATCH | GATED | ACTIVE | Permiso de localización requerido además del entitlement. |
| Checkpoints | Live Operations | EVENT | CHECKPOINTS | NO | YES | YES | MATCH | GATED | ACTIVE | Gate independiente; no bloquea todo el Command Center. |
| Routes | Live Operations | EVENT | LIVE_OPERATIONS + CHECKPOINTS (mutaciones) | NO | YES | YES | MATCH | MULTI-GATED | ACTIVE | Lectura usa Live Operations; crear/editar usa también Checkpoints. |
| Incidents | Live Operations | EVENT | LIVE_OPERATIONS | NO | YES | YES | MATCH | GATED | ACTIVE | Evidencia puede requerir `FILE_UPLOADS`. |
| Alerts | Live Operations | EVENT | LIVE_OPERATIONS | NO | YES | YES | MATCH | GATED | ACTIVE | Alert Center base; reglas de vehículos agregan `VEHICLE_TRACKING`. |
| Timeline | Live Operations | EVENT | LIVE_OPERATIONS | NO | YES | YES | MATCH | GATED | ACTIVE | Operational Timeline sin convertir cada posición en ruido. |
| Vehicle Tracking | Live Operations | EVENT | VEHICLE_TRACKING | NO | NO | YES | MATCH | MULTI-GATED | ACTIVE | Endpoints operativos requieren Live Operations + Vehicle Tracking; posición/historial agregan GPS y location permission. |
| Vehicle Analytics | Intelligence | EVENT | OPERATIONAL_ANALYTICS + VEHICLE_TRACKING | NO | NO | YES | MATCH | MULTI-GATED | ACTIVE | No existe `VEHICLE_TRACKING_ADVANCED`. |
| Basic / Essential Analytics | Intelligence | EVENT | ESSENTIAL_ANALYTICS | YES | YES | YES | MATCH | GATED | ACTIVE | Métricas esenciales y reportes básicos. |
| Advanced Analytics | Intelligence | EVENT / ORGANIZATION | ADVANCED_ANALYTICS | NO | YES | YES | MATCH | GATED | ACTIVE | Incluye analytics avanzados y reportes post-evento. |
| Operational Analytics | Intelligence | EVENT | OPERATIONAL_ANALYTICS | NO | YES | YES | MATCH | GATED | ACTIVE | Resumen, métricas operativas y detalle por dominio. |
| Operational Summary | Intelligence | EVENT | OPERATIONAL_ANALYTICS | NO | YES | YES | MATCH | GATED | ACTIVE | Usa la misma capacidad operacional; no crea entitlement nuevo. |
| Post-Event Report | Intelligence | EVENT | ADVANCED_ANALYTICS | NO | YES | YES | MATCH | GATED | ACTIVE | Snapshots y lectura protegidos por analytics avanzado. |
| Advanced Exports | Intelligence | EVENT | ADVANCED_EXPORTS | NO | YES | YES | MATCH | GATED | ACTIVE | Gate aplicado al formato avanzado/XLSX. |
| Advanced Branding | Branding / Enterprise | ORGANIZATION / EVENT | ADVANCED_BRANDING | NO | YES | YES | MATCH | GATED | ACTIVE | No equivale a White Label. |
| White Label | Branding / Enterprise | ORGANIZATION / PUBLIC | WHITE_LABEL | NO | NO | YES | MATCH | GATED | ACTIVE | Marca y dominio white-label. |
| Custom Domain | Branding / Enterprise | ORGANIZATION / PUBLIC | WHITE_LABEL | NO | NO | YES | MATCH | GATED | ACTIVE | Requiere además configuración/verificación de dominio. |
| Custom Email Sender | Branding / Enterprise | ORGANIZATION | CUSTOM_EMAIL_SENDER | NO | NO | YES | MATCH | GATED | ACTIVE | Requiere sender/domain verificado; verificación no sustituye entitlement. |
| Outbound Webhooks | Integrations | ORGANIZATION / EVENT | OUTBOUND_WEBHOOKS | NO | NO | YES | MATCH | GATED | ACTIVE | Delivery revalida entitlement en ejecución. |
| API Keys | Integrations | ORGANIZATION | CUSTOM_INTEGRATIONS | NO | NO | YES | MATCH | GATED | ACTIVE | No existe entitlement `API_KEYS`. |
| Connectors / Custom Integrations | Integrations | ORGANIZATION | CUSTOM_INTEGRATIONS | NO | NO | YES | MATCH | GATED | ACTIVE | Credentials y ejecución bajo el mismo entitlement Enterprise. |
| Custom Limits | Enterprise / Platform | ORGANIZATION | N/A | N/A | N/A | CUSTOM | PARTIAL | PARTIAL | PARTIAL | Existe soporte de límites custom, pero el valor es contractual y no “unlimited”. |
| SLA / Custom Support | Enterprise / Platform | ORGANIZATION | N/A | N/A | N/A | CUSTOM | NO UI SURFACE | INTERNAL | PARTIAL | Comercial/contractual; no entitlement técnico independiente en runtime. |

## PLAN SUMMARY

### STANDARD

Incluye capacidades core: eventos, registros, formularios básicos, venta de
entradas, QR, scanner/check-in, staff base, métricas esenciales y transferencias
de entradas. No incluye uploads, formularios avanzados, eventos gratuitos,
Live Operations, GPS, Checkpoints, analytics avanzados, automations,
integraciones, white label ni Vehicle Tracking.

### PRO

Incluye Standard más uploads, formularios avanzados, eventos gratuitos, mapa,
GPS, Checkpoints, Live Operations, analytics avanzados/operacionales,
exportaciones avanzadas, automations y branding avanzado. No incluye Vehicle
Tracking, Advanced Automations, White Label, Custom Integrations, Webhooks ni
Custom Email Sender.

### ENTERPRISE

Incluye las capacidades Pro más Vehicle Tracking, Advanced Automations, White
Label, Custom Integrations, Outbound Webhooks y Custom Email Sender, además de
límites custom/contractuales.

## CORE FEATURES

Events, Registrations, Basic Forms, Staff base, Transactional Emails, System
Automations, Ticket Sales, Free Events según entitlement, QR, Scanner/Check-in,
Essential Analytics y Ticket Transfers están representados como core o como
entitlements activos en la matriz. System Automations son comportamiento de
producto y no una autorización de automations configurables.

## PRO FEATURES

`FILE_UPLOADS`, `ADVANCED_FORMS`, `FREE_EVENTS`, `LIVE_MAP`, `GPS_TRACKING`,
`CHECKPOINTS`, `LIVE_OPERATIONS`, `ADVANCED_ANALYTICS`,
`OPERATIONAL_ANALYTICS`, `ADVANCED_EXPORTS`, `AUTOMATIONS` y
`ADVANCED_BRANDING`.

## ENTERPRISE FEATURES

`VEHICLE_TRACKING`, `ADVANCED_AUTOMATIONS`, `WHITE_LABEL`,
`CUSTOM_INTEGRATIONS`, `OUTBOUND_WEBHOOKS` y `CUSTOM_EMAIL_SENDER`, además de
los entitlements Pro.

## SYSTEM / INTERNAL

- System Automations: lifecycle payment/refund/chargeback/ticket.
- Transactional Emails: envío de producto, no automations configurables.
- RBAC, permisos de ubicación, tenant context y RLS: controles de seguridad,
  no features comerciales.
- SLA/custom support: contractual, sin entitlement runtime independiente.

## MULTI-ENTITLEMENT FEATURES

- Routes: `LIVE_OPERATIONS` para el módulo; `CHECKPOINTS` para mutaciones.
- Vehicle position/history/stops: `LIVE_OPERATIONS` + `VEHICLE_TRACKING` +
  `GPS_TRACKING` + permiso de localización cuando se devuelven coordenadas.
- Vehicle Analytics: `OPERATIONAL_ANALYTICS` + `VEHICLE_TRACKING`.
- Post-Event Report: `ADVANCED_ANALYTICS`.
- Post-Event Delivery: `ADVANCED_ANALYTICS` más validaciones de ejecución.
- Incident evidence upload: `LIVE_OPERATIONS` + `FILE_UPLOADS`.
- Custom Domain: `WHITE_LABEL` + dominio/configuración verificados.
- Custom Email Sender: `CUSTOM_EMAIL_SENDER` + sender/domain verificado.

## ALIASES

- Planes: `starter` → Standard histórico; `professional` y `legacy_pro` →
  Pro; `enterprise` → Enterprise.
- `GPS_TRACKING` acepta `allows_gps_tracking` y el alias histórico
  `allows_live_map` únicamente para GPS.
- `OPERATIONAL_ANALYTICS` acepta `allows_operational_analytics` y fallback
  controlado a `allows_advanced_analytics`.
- `FORMS` y `BASIC_FORMS` son claves técnicas distintas registradas; no deben
  presentarse como dos productos comerciales.

## LEGACY KEYS

- `allows_operational_tools`: legado histórico; no es fallback runtime genérico.
- Planes históricos `starter` y `business` se conservan para compatibilidad de
  organizaciones existentes y no son planes customer-facing nuevos.
- Valores intermedios de migraciones anteriores no reemplazan la resolución
  actual ni la matriz automatizada posterior.

## ORPHAN ENTITLEMENTS

**0 comerciales.** Las 26 claves de `FEATURE_CODES` backend tienen una fila en
esta matriz y representación correspondiente en el registry frontend o están
clasificadas como `SYSTEM`/`NO UI SURFACE` cuando aplica.

## PARTIAL FEATURES

- Custom Limits: soporte técnico parcial; valores custom son contractuales.
- SLA / Custom Support: comercial/contractual, sin enforcement técnico propio.
- Algunas superficies core no tienen un gate frontend dedicado porque el
  backend las trata como core; eso no constituye una divergencia.

## PLANNED / NOT IN CURRENT MATRIX

Badge printing, kiosks, session check-in, agendas, speakers, sponsors,
networking, lead retrieval y certificates no forman parte de la matriz activa
certificada.

## COMMERCIAL LIMITS

| LIMIT | STANDARD | PRO | ENTERPRISE | SOURCE |
|---|---:|---:|---:|---|
| Eventos activos | `-1` interno | `-1` interno | `CUSTOM` | `plans.limits`, plan migrations |
| Asistentes por evento | 1000 | 10000 | `CUSTOM` | `plans.limits`, `checkLimits` |
| Staff por organización/evento | 5 | 20 | `CUSTOM` | `plans.limits` |
| Marketplace fee | 8% | 5% | `CUSTOM` | `plans.limits` |
| Custom limits | NO | NO | CUSTOM / CONTRACTUAL | `custom_limits` y resolución de planes |

`-1` es un sentinel interno existente; Enterprise no debe comunicarse como
“ilimitado” si el valor es contractual/custom.

## CRITICAL INVARIANTS

```text
PRO LIVE_OPERATIONS: true
PRO VEHICLE_TRACKING: false
PRO ADVANCED_BRANDING: true
PRO WHITE_LABEL: false
PRO AUTOMATIONS: true
PRO ADVANCED_AUTOMATIONS: false

API KEYS ENTITLEMENT: CUSTOM_INTEGRATIONS
CUSTOM DOMAIN ENTITLEMENT: WHITE_LABEL
VEHICLE ANALYTICS: OPERATIONAL_ANALYTICS + VEHICLE_TRACKING
SYSTEM AUTOMATIONS REQUIRE AUTOMATIONS: NO
TICKET TRANSFERS: STANDARD / PRO / ENTERPRISE
```

## FRONTEND ↔ BACKEND

- **TOTAL FEATURES:** 48 product/core rows; 26 canonical commercial keys.
- **MATCH:** 38 rows con UI y enforcement alineados.
- **NO UI SURFACE:** 1 contractual feature (`SLA / Custom Support`).
- **PARTIAL:** 1 contractual/technical feature (`Custom Limits`).
- **MISMATCH:** 0 runtime mismatches encontrados.

Los aliases se resuelven en servicios canónicos; no se usan strings de plan en
controllers protegidos. Live Operations no requiere Vehicle Tracking para abrir
el Command Center. Las subfeatures conservan sus gates independientes.

## VALIDATION

- **ENTITLEMENT MATRIX TEST:** PASS — 9 tests en `entitlementMatrix.unit.test.js`.
- **BACKEND FOCUSED TESTS:** PASS — 37 tests en la validación de matriz/entitlement y regresiones enfocadas.
- **FRONTEND FEATURE TESTS:** PASS — 22 tests admin enfocados; registry contiene 26 claves.
- **ATTENDEE-WEB TESTS:** PASS — 2 archivos, 5 tests.
- **BACKEND BUILD:** PASS.
- **ADMIN BUILD:** PASS.
- **ATTENDEE BUILD:** PASS.
- **POSTGRESQL:** NOT REQUIRED for these unit/build validations; external integration remains environment-dependent.
- **GIT DIFF --CHECK:** PASS, con warnings de normalización LF/CRLF de Git únicamente.

## FILES

- **CANONICAL MATRIX DOCUMENT:** `docs/FINAL_COMMERCIAL_PLAN_MATRIX.md`
- **FILES MODIFIED BY THIS CERTIFICATION:** `docs/FINAL_COMMERCIAL_PLAN_MATRIX.md`
- **MIGRATIONS:** NONE
- **PLAN CATALOG MODIFIED:** NO
- **ENTITLEMENT MAPPINGS MODIFIED:** NO
- **PRODUCTION DB MODIFIED:** NO
- **UNRELATED WORKING TREE CHANGES:** PRESERVED

## CERTIFICATION

- **MASTER COMMERCIAL MATRIX:** CERTIFIED
- **STANDARD:** CERTIFIED
- **PRO:** CERTIFIED
- **ENTERPRISE:** CERTIFIED
- **FRONTEND REPRESENTATION:** CERTIFIED
- **BACKEND ENFORCEMENT:** CERTIFIED
- **ACTIVE COMMERCIAL ENTITLEMENTS CLASSIFIED:** YES
- **ORPHAN COMMERCIAL ENTITLEMENTS:** 0
- **PLAN MATRIX DIVERGENCES:** 0 runtime divergences
- **NEXT REQUIRED FIX:** NONE

This certification does not activate or deactivate any plan. Any future
commercial feature change must update, in order: backend canonical mapping,
automated matrix tests, frontend representation when applicable, and this
master matrix.
