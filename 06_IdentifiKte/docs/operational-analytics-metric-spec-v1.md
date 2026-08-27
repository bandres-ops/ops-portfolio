# Operational Analytics Metric Specification V1

## Alcance

Esta especificación define métricas operacionales de evento a partir de hechos durables y canónicos. Analytics no lee presencia del navegador, timers del frontend, Socket.IO ni mapas en memoria, y no vuelve a detectar GPS perdido, vehículo offline, checkpoints o desvíos.

## Ventana y finalidad

La ventana canónica prioriza una sesión operacional explícita (`operations_started_at` / `operations_ended_at`) cuando exista; en su defecto usa `start_date` / `end_date` del evento y, como último recurso seguro, el momento de creación y `now`. Un evento en curso usa `now` como fin y sus métricas son `PROVISIONAL`; un evento finalizado/cancelado con fin configurado usa una ventana fija y estado `FINAL`. Los cálculos internos usan UTC/timestamptz. La UI debe interpretar horarios en la zona IANA del evento, nunca mediante offsets fijos.

## Fuentes canónicas y fórmulas V1

| Métrica | Fuente | Fórmula / regla | Unidad |
| --- | --- | --- | --- |
| `staff.online_time.v1` | intervalos/transiciones de `staff_presence_state` | suma de la intersección de intervalos ONLINE con la ventana; solapamientos se fusionan | seconds |
| `staff.availability.v1` | presencia + asignación operacional de staff | `online_seconds / expected_seconds`; si no hay denominador, `null` | ratio |
| `staff.gps_uptime.v1` | hechos canónicos de disponibilidad GPS | tiempo GPS disponible / tiempo en que GPS era esperado; no cuenta puntos | ratio |
| `staff.gps_loss_events.v1` | transiciones canónicas AVAILABLE → LOST | episodios distintos, no heartbeats omitidos | count |
| `checkpoint.arrival_delay.v1` | reached fact + horario planificado | `actual_reached_at - planned_at`; puede ser negativo | seconds |
| `checkpoint.punctuality.v1` | misma fuente + tolerancia central | `EARLY`, `ON_TIME`, `LATE`, `NOT_REACHED`, `NO_SCHEDULE`; tolerancia V1: ±300 s hasta que exista configuración canónica | ratio |
| `route.progress.v1` | estado de checkpoints requeridos de la ruta | `completed_required / total_required`; cero requeridos = `null` | ratio |
| `route.completion.v1` | lifecycle/progress canónico | usa el estado existente; no crea una segunda regla | timestamp/state |
| `incident.count.v1` | `incidents` creados en la ventana | conteo por evento; severidad usa el valor inicial para este fundamento | count |
| `incident.resolution_time.v1` | `created_at` y `resolved_at` | solo resueltos; permite promedio, mediana y p90; abiertos no tienen duración inventada | seconds |
| `vehicle.uptime.v1` | estados LIVE/OFFLINE canónicos de Vehicle Tracking | tiempo LIVE / ventana operacional esperada del vehículo asignado | ratio |
| `vehicle.offline_time.v1` | intervalos OFFLINE canónicos | suma de episodios OFFLINE dentro de la ventana | seconds |
| `vehicle.route_deviations.v1` | ocurrencias canónicas de desvío | cuenta ocurrencias distintas, nunca puntos GPS fuera de ruta | count |

## Reglas de calidad y privacidad

Los valores base conservan counts, segundos y ratios entre 0 y 1. La presentación de `87.5%` o `3 h 30 min` pertenece a la UI. Cero y no-aplicable son distintos: denominador cero, GPS no requerido, checkpoint sin horario o fuente insuficiente devuelven `null` y una señal de cobertura/calidad, no `0%` por defecto.

Los intervalos duplicados o solapados se fusionan antes de sumar. Los hechos deben ordenarse por timestamp canónico y las reintentos/idempotencia no crean ocurrencias duplicadas. La métrica no modifica incidentes, presencia, GPS, vehículos, rutas ni timeline.

Analytics es una capacidad de evento para Pro/Enterprise mediante entitlement server-side. Mantiene RLS/tenant y RBAC actuales. No expone trazas GPS crudas, contenido sensible de incidentes, rankings de staff, productividad ni comparaciones entre clientes. Las snapshots finales durables quedan preparadas para una parte posterior y podrán preservar numerador, denominador, versión y calidad después de la retención de telemetría.

## Implementación Parte 2 — Staff, GPS y Checkpoints

La Parte 2 calcula estas métricas bajo demanda desde hechos durables, con respuestas acotadas y protegidas:

- `GET /api/events/:eventId/operational-analytics/summary`
- `GET /api/events/:eventId/operational-analytics/staff`
- `GET /api/events/:eventId/operational-analytics/gps`
- `GET /api/events/:eventId/operational-analytics/checkpoints`

Todos los endpoints requieren `EVENT_STATS_READ` y el entitlement `OPERATIONAL_ANALYTICS`. Este entitlement reutiliza la capacidad comercial canónica de `allows_advanced_analytics`, por lo que aplica a Pro y Enterprise sin crear una segunda matriz. Standard no puede acceder por llamada directa.

### Staff

La población se toma únicamente de `staff` asignado al evento. La ventana esperada comienza en `created_at` del assignment cuando no existe una ventana explícita y termina en el final de la ventana operacional. Las transiciones `STAFF_ONLINE` y `STAFF_OFFLINE` de `operational_events` reconstruyen intervalos; duplicados se fusionan, los intervalos se recortan a la ventana y un intervalo abierto solo cuenta hasta el cierre provisional/final. La respuesta expone `expectedSeconds`, `onlineSeconds`, `offlineSeconds`, `availabilityRatio` y `onlineSessions`, además de agregados ponderados por segundos. No existe score ni ranking de personas.

La disponibilidad de evento es `sum(onlineSeconds) / sum(expectedSeconds)`, nunca el promedio simple de porcentajes. El divisor cero produce `null`. También se calculan `averageConcurrentStaff` y `peakConcurrentStaff` mediante sweep-line de intervalos, sin muestrear cada segundo.

### GPS

La expectativa GPS se limita a staff que posee fila en `staff_tracking_state`; el resto queda fuera del denominador (`NO_EXPECTATION`). La disponibilidad se reconstruye con `STAFF_GPS_RESTORED`/`STAFF_GPS_LOST` de `operational_events`, no con cantidad de puntos recibidos. Se devuelven `gpsExpectedSeconds`, `gpsAvailableSeconds`, `gpsUnavailableSeconds`, `gpsUptimeRatio`, episodios y duración de pérdida. El agregado es ponderado por segundos. La ausencia de historial de transiciones se marca `INSUFFICIENT_HISTORY`; no se inventa disponibilidad desde el inicio del evento.

### Checkpoints

La población se construye desde la configuración canónica del evento y las asignaciones `route_checkpoints`; los hechos reales salen de `checkpoint_visits`, tomando la primera visita válida. Cada instancia usa `routeId:checkpointId` cuando pertenece a una ruta, sin mezclar conceptualmente rutas distintas. Como el esquema actual de `checkpoint_visits` no persiste `route_id`, la distinción física entre dos rutas que comparten checkpoint solo es completa cuando el hecho canónico trae esa asociación.

La demora es `reachedAt - plannedAt` y conserva offsets negativos. La tolerancia central actual es de ±300 segundos. En vivo, un checkpoint futuro es `UPCOMING` y uno vencido es `OVERDUE`; al cerrar el evento el no alcanzado pasa a `NOT_REACHED`. Sin horario se clasifica `NO_SCHEDULE` y no entra en denominadores de puntualidad. La finalización requerida es `requiredReached / requiredTotal`; si no hay requeridos devuelve `null`. Las tasas de puntualidad usan únicamente checkpoints alcanzados con horario y se exponen por separado de `notReachedCount`.

Las respuestas no incluyen coordenadas GPS, email, teléfono, identificadores de dispositivo ni telemetría cruda. La Parte 2 no agrega tablas, snapshots, eventos operacionales, detectores, Socket.IO, dashboard final ni cambios destructivos de historial. Sus resultados incluyen numeradores/denominadores suficientes para snapshots finales de la Parte 5.

## Implementación Parte 3 — Routes, Vehicles e Incidents

Parte 3 agrega endpoints protegidos para `routes`, `vehicles` e `incidents`, y extiende el resumen sin construir todavía dashboard ni reporte final:

- `GET /api/events/:eventId/operational-analytics/routes`
- `GET /api/events/:eventId/operational-analytics/vehicles`
- `GET /api/events/:eventId/operational-analytics/incidents`

### Routes

La población incluye rutas `ACTIVE` o `COMPLETED` del evento; rutas `DRAFT` y `CANCELLED` no entran. El inicio y final se toman de `ROUTE_ACTIVATED` y `ROUTE_COMPLETED`; no se infieren desde GPS. `route.completion_ratio` (`completed routes / relevant routes`) es distinto de `route.checkpoint_weighted_progress` (`required checkpoints reached / required checkpoints total`). Los checkpoints opcionales no reducen el denominador y cero requeridos devuelve `null`. Una ruta incompleta no recibe duración final inventada. En vivo, una ruta con horario final vencido se marca `OVERDUE` cuando el dato canónico lo permite; al no existir horario persistido, se informa `IN_PROGRESS`/`NO_SCHEDULE`.

### Vehicles

Solo se incluyen vehículos activos con `STAFF_PHONE` y una asignación temporal de tracker. La expectativa es la intersección de esas asignaciones con la ventana operacional del evento. Uptime es ponderado por segundos: `sum(LIVE) / sum(expected)`, usando únicamente eventos canónicos `VEHICLE_ONLINE`/`VEHICLE_OFFLINE`; no se recalcula offline desde GPS. Paradas se cuentan desde `vehicle_stops` y desvíos desde `vehicle_route_deviation_state` en estado `DEVIATED`, deduplicando `occurrence_id`. No se exponen coordenadas ni datos del conductor.

### Incidents

La población son filas de `incidents` creadas dentro de la ventana operacional. Alert Center no se cuenta como incidente. Resolución solo usa incidentes con `resolved_at` válido y `resolved_at - created_at` no negativo; los abiertos quedan sin duración. La tasa es `resolved / total` y es `null` con cero incidentes. Se incluyen promedio, mediana y p90 de resolución. La severidad por defecto es la severidad actual/inicial de la fila; `critical` reconoce una escalada a CRITICAL solo cuando existe el evento durable `INCIDENT_SEVERITY_CHANGED`. Una resolución posterior al fin del evento conserva su duración porque la población se define por creación.

Todas las respuestas exponen `metricVersion`, ventana, numeradores/denominadores y `dataQuality`, mantienen el entitlement `OPERATIONAL_ANALYTICS` y `EVENT_STATS_READ`, y no mutan rutas, vehículos, incidentes ni sus detectores. No se agregaron tablas ni migraciones en esta parte; los resultados son compatibles con snapshots posteriores.

## Evolución

Las definiciones están versionadas (`v1`). Si cambia una fórmula, se registra otra versión y no se reinterpretan silenciosamente reportes históricos. Parte 3 cubrirá rutas/vehículos/incidentes; Parte 4 UI; Parte 5 snapshots post-evento y hardening.
