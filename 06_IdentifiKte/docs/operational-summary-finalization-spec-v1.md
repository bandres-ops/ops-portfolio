# Operational Summary Finalization v1

## Eligibility and settlement

Un resumen final solo se puede consolidar cuando el evento está en un estado terminal (`finished`, `completed`, `cancelled` o `archived`) y terminó el período de asentamiento. El período por defecto es de 600 segundos y se configura en el servidor mediante `OPERATIONAL_ANALYTICS_FINALIZATION_DELAY_SECONDS`. El reloj por sí solo no finaliza un evento.

## Lifecycle

La tabla `operational_analytics_snapshots` persiste las generaciones `FINALIZING`, `FINALIZED` y `FINALIZATION_FAILED`. La solicitud de finalización es idempotente. Un registro `FINALIZING` reciente se devuelve como trabajo en curso; uno abandonado puede ser retomado por una nueva solicitud sin depender de un timer en memoria. La identidad `(event_id, snapshot_version)` y el índice único de snapshot actual evitan generaciones competidoras.

## Snapshot

El servicio de resumen orquesta los calculadores canónicos de Staff, GPS, Checkpoints, Rutas, Vehículos e Incidentes. No contiene fórmulas alternativas. Cada snapshot conserva `metric_spec_version`, ventana UTC, zona horaria del evento cuando está configurada, `source_cutoff_at`, calidad y resultados derivados. El payload no contiene telemetría GPS cruda, teléfonos, emails ni secretos.

Los detalles guardan únicamente metadata necesaria para interpretar el resultado histórico: nombres de staff/checkpoints/rutas/vehículos, estados, tiempos y métricas derivadas. Editar la configuración posterior no modifica un snapshot finalizado.

## Late data y recompute

Una llegada tardía no muta un snapshot final. Las correcciones controladas usan `POST /api/events/:eventId/operational-summary/recompute` con uno de estos motivos auditables: `LATE_DATA`, `DATA_CORRECTION`, `ADMIN_RECOMPUTE` o `METRIC_FIX`. Se crea una nueva versión y la anterior permanece disponible para auditoría.

La calidad parcial es un resultado válido; una excepción técnica produce `FINALIZATION_FAILED`. La ausencia de vehículos es `NOT_APPLICABLE`, no un fallo.

## APIs y export

- `GET /operational-summary`: snapshot actual, estado de finalización o métricas live cuando el evento sigue activo.
- `GET /operational-summary/status`: estado y elegibilidad.
- `GET /operational-summary/snapshots`: historial autorizado.
- `GET /operational-summary/snapshots/:snapshotId`: snapshot específico del mismo evento y tenant.
- `POST /operational-summary/finalize`: consolidación idempotente para owner/admin.
- `POST /operational-summary/recompute`: recomputación controlada para owner/admin.
- `GET /operational-summary/export`: CSV humano-readable generado únicamente desde el snapshot final actual.

La exportación no se habilita durante `FINALIZING`, no usa cálculos live, no incluye GPS crudo y no envía emails. PDF/branded delivery queda para la Fase 17 si se decide incorporar infraestructura dedicada.

## Seguridad y retención

Todas las consultas son event-scoped, tenant-scoped y pasan por `OPERATIONAL_ANALYTICS` y `EVENT_STATS_READ`; mutaciones requieren owner/admin. La información histórica sobrevive a la retención de telemetría porque el snapshot contiene resultados derivados y metadata segura. El downgrade no elimina snapshots.

## Contrato para Fase 17

Fase 17 puede consultar `GET /operational-summary/status` y usar el snapshot con `status=FINALIZED` y `isCurrent=true` sin recalcular métricas. No se implementa distribución automática en esta fase.
