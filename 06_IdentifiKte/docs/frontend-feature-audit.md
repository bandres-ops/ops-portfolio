# Auditoría frontend de funciones existentes

Esta matriz se construyó contra las rutas/controladores/services actuales. No modifica datos ni cambia la seguridad del backend.

| Feature | Backend existe | Endpoint/service | Frontend existe | Acceso visible | Estado |
|---|---|---|---|---|---|
| Registros manuales | Sí | `POST /api/events/:eventId/registrations/manual`, `manualRegistrationService`, QR y audit log | CTA + modal en Inscripciones | Sí, con RBAC | VISIBLE_AND_WORKING |
| Origen de entrada | Sí | `registration_source`, `payment_provider`, `payment_method`, `manual_reason`; estadísticas por origen | Breakdown y badge de origen por fila | Sí | VISIBLE_AND_WORKING |
| QR oficial de registro manual | Sí | `ensureRegistrationQrCode`, cola de email | Confirmación del modal muestra QR oficial | Sí | VISIBLE_AND_WORKING |
| Reembolso | Sí | estados de webhook/registration y ledger; no se inventa acción frontend | Badge humano y QR invalidado | Sí | VISIBLE_AND_WORKING |
| Contracargo | Sí | webhook/ledger y estados `charged_back`/`chargeback` | Badge humano y QR invalidado | Sí | VISIBLE_AND_WORKING |
| Controles de emergencia de evento | Sí | `GET/POST /api/events/:eventId/emergency-control`, revoke | Sección en Configuración | Sí para owner/admin autorizado | VISIBLE_AND_WORKING |
| Analytics avanzados | Sí | `GET /api/events/:eventId/advanced-analytics`, `advancedAnalyticsService`; entitlement `ADVANCED_ANALYTICS` | Ruta enlazada desde sidebar + FeatureGate | Sí, bloqueado elegantemente en Standard | VISIBLE_AND_WORKING |
| Export CSV | Sí | `GET .../exports/registrations|payments?format=csv` | Dropdown Exportar | Sí | VISIBLE_AND_WORKING |
| Export XLSX avanzado | Sí | mismas rutas, `ADVANCED_EXPORTS` cuando `format=xlsx` | Dropdown mantiene CSV y deriva XLSX bloqueado a planes | Sí | VISIBLE_AND_WORKING |
| Formularios avanzados | Sí | `eventFormController`, entitlement `ADVANCED_FORMS` | Editor de formularios visible | Sí, bloqueo/error depende de API | PARTIAL_UI |
| Uploads en formularios | Sí | `FILE_UPLOADS` en `eventFormController` y upload público | Renderizado de campos públicos; editor sin gate explícito | Parcial | PARTIAL_UI |
| Mapa en vivo | Sí | locations + `LIVE_MAP`/`GPS_TRACKING`; entitlement endpoint | `LiveMapRoute` + badge PRO en sidebar | Sí, con gate | VISIBLE_AND_WORKING |
| Checkpoints | Sí | endpoints settings/checkpoints + `CHECKPOINTS` | No enlace/página específica visible | No | IMPLEMENTED_BUT_HIDDEN |
| Staff / scanner / check-in | Sí | rutas admin/scanner/staff | Sidebar y páginas | Sí | VISIBLE_AND_WORKING |
| Cashless / operation groups | Sí | rutas cashless + entitlement | Ruta y acceso existente | Condicionado por acceso | PARTIAL_UI |
| Planes comerciales | Sí | billing/subscription y planes Standard/Pro/Enterprise | Billing page | Visible; verificar legado | VISIBLE_AND_WORKING |
| Ledger/reconciliation técnico | Sí | `financialLedgerService`, workers | Sin UI contable | No aplica | BACKEND_ONLY_BY_DESIGN |
| Webhook inbox/receipts | Sí | handlers/webhook persistence | Sin UI producto | No aplica | BACKEND_ONLY_BY_DESIGN |
| RLS/locks/migration state | Sí | infraestructura/backend | Sin UI producto | No aplica | BACKEND_ONLY_BY_DESIGN |

## Analytics avanzados reales

| Analytics | Backend | Datos reales | UI actual | Entitlement |
|---|---|---|---|---|
| Comparación con otros eventos | Sí | `event_comparison` desde `events` + registrations | No | `ADVANCED_ANALYTICS` |
| Ventas por hora | Sí | `sales_by_hour` desde `paid_at/created_at` | No | `ADVANCED_ANALYTICS` |
| Throughput de check-in | Sí | `entry_throughput` desde `scans.scanned_at` | No | `ADVANCED_ANALYTICS` |
| Rendimiento de scanners | Sí | `scanner_performance` desde `scans.staff_id` | No | `ADVANCED_ANALYTICS` |
| GPS operativo | No en analytics avanzados | capabilities declara `gpsOperational: false` | No | `LIVE_MAP`/`GPS_TRACKING` separado |
| Checkpoints/grupos dentro de analytics | No | capabilities declara false | No | separado |

## Rutas/componentes huérfanos detectados

| Componente/ruta | Feature | Problema | Acción |
|---|---|---|---|
| `/event/:eventId/advanced-analytics` | Analytics Pro | No existía ruta enlazada | Exponer desde Reportes con gate |
| `POST .../registrations/manual` | Registro manual | API sin CTA en Inscripciones | Agregar modal y CTA con RBAC |
| `.../emergency-control` | Emergencia | API sin sección en Configuración | Agregar sección para owner/admin |
| XLSX en exports | Export avanzado | Botón no comunica entitlement | Mantener CSV Standard y marcar XLSX Pro |

## Deliberadamente no expuesto

Webhook receipts, RLS, locks, ledger crudo, estados de migración y workers permanecen backend-only: son mecanismos técnicos, no superficies administrativas existentes.
