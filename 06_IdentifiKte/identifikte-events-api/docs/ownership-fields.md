# Modelo de ownership y tenant

## Regla vigente

`organization_id` es la referencia canónica del tenant propietario para todo
recurso organizacional y para toda resolución comercial. `admin_id` y
`superadmin_id` identifican personas que crearon, administran o fueron
asignadas históricamente a un evento; no determinan el tenant, el plan, el
fee, los límites ni los entitlements.

## Mapa auditado

| Campo | Tabla/archivo | Significado real | Estado |
|---|---|---|---|
| `organization_id` | `events_base` / `events` | Organización propietaria del evento | Correcto; fuente tenant |
| `admin_id` | `events_base` / `events` | Usuario admin asignado o creador histórico del evento | Correcto solo como relación personal; no comercial |
| `superadmin_id` | `events_base` / `events` | Usuario superadmin que creó/gestionó el evento | Correcto como auditoría histórica |
| `organization_id` | `registrations_base`, `staff`, `staff_locations`, `scans` | Tenant del recurso derivado del evento | Correcto |
| `organization_id` | `subscriptions`, `billing_details`, `invoices`, `payments`, `subscription_history`, `usage` | Organización facturada | Correcto; nunca depende de `admin_id` |
| `organization_id` | `event_entitlements` | Organización autorizada para el entitlement del evento | Correcto; debe coincidir con `events.organization_id` |
| `organization_id` | `stored_files`, `export_jobs`, `financial_ledger_entries` | Tenant propietario del archivo/export/registro financiero | Correcto |
| `organization_id` | `users` | Organización principal del usuario organizacional | Correcto; no aplica a identidades globales como asistentes |
| `owner_id` | Esquema/código actual | No existe como relación activa identificada | Legacy ausente; no reintroducir |
| `admin_id` | `authController` | Busca el evento personal asignado para compatibilidad de sesión | Correcto como acceso histórico, limitado por tenant del usuario |
| `admin_id` | `superadminController` | Presentación/asignación de admin del evento | Correcto como persona; la organización se obtiene del evento |
| `admin_id` / `owner_id` | `planResolutionService`, entitlements, límites | No deben resolver plan o límites | Corregido/no utilizado |

## Compatibilidad

No se eliminan columnas, no se cambian IDs, no se recalculan pagos y no se
modifican QR. Las referencias personales permanecen para UI, auditoría y
compatibilidad histórica. Cualquier migración futura deberá validar que el
usuario asignado pertenece a la organización del evento antes de retirar una
referencia legacy.
