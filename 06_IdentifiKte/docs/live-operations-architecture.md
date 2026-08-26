# Live Operations V1 — Operations Command Center

## Estado

La Parte 1 incorpora la página `Operación en vivo` en el contexto de evento:

`/event/:eventId/operations`

`LIVE_OPERATIONS` permanece reservado/inactivo comercialmente. La vista reutiliza los
entitlements existentes de `LIVE_MAP`, `GPS_TRACKING` y `CHECKPOINTS`; no concede
capacidades nuevas ni modifica el plan de una organización.

## Fuentes de datos

- Mapa y ubicaciones: `OperationalMapPage`, `staff_locations` y el canal Socket.IO existente.
- Staff y estado de señal: endpoint de ubicaciones existente y `staff_tracking_state`.
- Checkpoints: configuración canónica del evento y `checkpoint_visits`.
- Alertas: `internal_alerts`, con conteo server-side y preview de las últimas cinco.
- Actividad: `operational_events`, ordenada por `occurred_at DESC`.
- Incidentes: `incidents`, con estados `OPEN`, `IN_PROGRESS`, `RESOLVED` y `CANCELLED`.

## Incident Management

Los incidentes son event-scoped y solo owner/admin pueden crearlos o mutarlos. El
catálogo de tipos es cerrado (`MEDICAL`, `SECURITY`, `LOGISTICS`, `LOST_PERSON`,
`VEHICLE`, `INFRASTRUCTURE`, `OTHER`) y la severidad usa `LOW`, `MEDIUM`, `HIGH` y
`CRITICAL`. Las transiciones se validan en `incidentService` con lock de fila; un
incidente cerrado queda de solo lectura.

Cada creación, asignación y cambio de estado escribe un `operational_event`. La alerta
interna inicial usa `source_type = incident`, `source_id = incident.id` y una clave
idempotente por incidente. Al resolver, solo se cierra la alerta enlazada a ese
incidente. No se envían emails ni requests de red dentro de la transacción.

La API event-scoped expone listado paginado, detalle, creación y actualización controlada
por allowlist. La vista integra el listado en el Command Center y dibuja únicamente
incidentes activos que tienen latitud y longitud válidas; los incidentes sin ubicación
siguen siendo completamente válidos y no generan marcadores falsos.

La persistencia se incorpora mediante la migration aditiva
`0067_live_operations_incidents_v1`; las migrations anteriores no se modifican.
La creación acepta `Idempotency-Key`, por lo que un retry del mismo request devuelve
el incidente existente y no crea una segunda alerta.

El endpoint agregado `GET /api/events/:eventId/operations/overview` devuelve únicamente
resúmenes y las últimas actividades del evento. No carga trazas GPS históricas completas
ni registros masivos al frontend.

## Realtime y fallback

La página reutiliza el Socket.IO del mapa para actualizar el overview cuando llegan
ubicaciones o eventos de geofence. Un refresh acotado cada 30 segundos evita que la
superficie quede congelada si el socket se desconecta. El mapa conserva sus propios
marcadores y controles; no se creó un segundo motor cartográfico.

## Semántica visual

Las ubicaciones sin coordenadas no se dibujan. Los estados de señal se derivan de la
misma ventana temporal del mapa: activo hasta 2 minutos, stale hasta 15 minutos y
offline después. Los eventos finalizados o cancelados siguen siendo consultables como
vista histórica, pero no se presentan como seguimiento activo.

## Seguridad

La ruta requiere acceso al evento y `location.read`. El backend valida el `eventId`,
la organización y el soft-delete dentro de una transacción con contexto tenant. Todas
las consultas del overview filtran `organization_id` y `event_id`; no se usa `rawPool`
ni se confía en el `eventId` del navegador como autoridad.

## Extensiones futuras

El layout reserva espacio para Alert Center, Timeline completa, Incidents y Routes,
pero esta parte no implementa esos módulos, vehículos ni gestión de rutas. Los paneles
de preview consumen únicamente entidades que ya existen.
