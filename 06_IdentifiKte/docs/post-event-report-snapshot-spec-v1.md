# Post-Event Report Snapshot Specification v1

La Parte 2 separa los hechos del evento del documento que se presenta al organizador:

```text
fuentes de dominio → PostEventReportDataContractV1 → snapshot inmutable → renderer
```

## Snapshot

`post_event_report_snapshots` pertenece a una organización y a un evento. Guarda el contrato completo ya compilado, `schema_version`, `snapshot_version`, `source_cutoff_at`, la referencia al Operational Summary de Fase 16, la calidad por sección y una copia segura del branding resuelto. No guarda asistentes, respuestas de formularios, payloads de pago, coordenadas GPS ni descripciones privadas de incidentes.

El snapshot se crea solo cuando readiness devuelve `READY`. La primera generación crea la versión 1. Una generación explícita posterior crea una nueva versión, marca la anterior como superseded y conserva ambas para auditoría. Un lock transaccional por organización/evento y la restricción de versión protegen la generación concurrente.

El renderer no ejecuta consultas de dominio ni recalcula métricas. Si cambian las registraciones, las finanzas, el resumen operacional o el branding, un snapshot finalizado no cambia.

## Seguridad

Las APIs son autenticadas, event-scoped y protegidas por rol owner/admin, permiso de estadísticas y `ADVANCED_ANALYTICS`. RLS exige el contexto de organización. Un snapshot de otro evento u organización se responde como no encontrado. Downgrade no elimina snapshots.

## API manual V1

- `GET /api/events/:eventId/post-event-report/readiness`
- `GET /api/events/:eventId/post-event-report/snapshots`
- `POST /api/events/:eventId/post-event-report/snapshots`
- `GET /api/events/:eventId/post-event-report/snapshots/:snapshotId`
- `GET /api/events/:eventId/post-event-report/snapshots/:snapshotId/preview`
- `GET /api/events/:eventId/post-event-report/snapshots/:snapshotId/download`

La generación automática al finalizar el evento, email, reintentos de entrega y links públicos quedan fuera de esta parte.
