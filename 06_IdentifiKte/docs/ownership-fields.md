# Ownership y tenancy en IdentifiKTe

## Regla vigente

`organization_id` es la referencia tenant principal para recursos que pertenecen a una organización. Billing, suscripciones, límites, entitlements, RLS y consultas multi-organización deben resolverse mediante este campo.

## Campos actuales

| Campo | Significado actual | Uso permitido | Estado |
|---|---|---|---|
| `organization_id` | Organización tenant propietaria del recurso | Aislamiento, billing, límites, reportes y ownership de recursos | Canónico |
| `events.admin_id` | Usuario histórico asociado al evento, normalmente creador/admin operativo | Presentación, auditoría, compatibilidad y asociación personal | Legacy compatible |
| `events.superadmin_id` | Usuario superadmin que creó o administró históricamente el evento | Auditoría/historial administrativo | Legacy compatible |
| `users.organization_id` | Organización a la que pertenece el usuario | Autorización tenant y membresía principal | Canónico para el tenant del usuario |
| `organizations.owner_id` | No existe en el esquema de migraciones actual | No debe usarse | Referencia inválida detectada y eliminada de la lógica de billing |

## Decisión de compatibilidad

No se eliminaron columnas, foreign keys ni registros. `admin_id` y `superadmin_id` permanecen porque representan personas y porque existen datos, respuestas API, índices y tests históricos que todavía los utilizan.

La regla importante es que esos IDs personales no pueden decidir el plan, la comisión, la capacidad, los entitlements ni el aislamiento de una organización.

## Corrección realizada

`planResolutionService` ahora une:

```sql
events_base.organization_id = organizations.id
```

La resolución de suscripción, plan base y overrides continúa usando `subscriptions.organization_id` y `organizations.active_plan_id`.

## Campos que no se pueden eliminar todavía

- `events.admin_id`: usado por respuestas del panel superadmin, creación histórica, filtros/tests y asociación con el usuario administrador.
- `events.superadmin_id`: foreign key histórica del esquema inicial.
- Los nombres `admin_id` en payloads de compatibilidad: no deben reinterpretarse como tenant.

Una eliminación futura requeriría primero backfill/verificación de datos, migración de consumidores y una versión de API compatible. Esta tarea no realiza esa migración destructiva.
