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

## Evolución

Las definiciones están versionadas (`v1`). Si cambia una fórmula, se registra otra versión y no se reinterpretan silenciosamente reportes históricos. Parte 2 implementará cálculos de staff/GPS/checkpoints; Parte 3 rutas/vehículos/incidentes; Parte 4 UI; Parte 5 snapshots post-evento y hardening.
