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

Los cruces de staff usan el evento existente `geofence:alert`. La detección parte del
payload HTTP de ubicación instalado en Staff y del canal Socket.IO, y ambos caminos
reutilizan `staff_geofence_status` y `recordCheckpointTransition`; una entrada confirmada
persiste `checkpoint_visits` y `operational_events` antes de emitir. El DTO contiene
`eventId`, `type`, `checkpointId`, `checkpointName`, `staffId`, `staffName` y `crossedAt`.
Se publica solo en `event:<eventId>:locations`, room de sockets autorizados con
`location.read`. La vista muestra un toast in-app y no mueve la cámara; las visitas
persistidas quedan disponibles en la timeline aunque un operador estuviera desconectado.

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
### Operational Timeline

La Timeline consume exclusivamente `operational_events`, fuente append-only protegida
por tenant y evento. `GET /api/events/:eventId/operations/timeline` aplica filtros
server-side y cursor estable basado en `(occurred_at, id)`, con limite maximo de 100.
No usa offsets grandes ni carga el historial completo en el frontend.

El backend transforma cada fila en un DTO seguro con etiquetas humanas, actor/sujeto y
referencia de mapa. No expone metadata JSON cruda, coordenadas GPS ni descripcion
sensible completa de incidentes. El frontend deduplica por `id` al combinar realtime y
polling; los lifecycle de incidentes mantienen separados resuelto y cancelado.

### Alert Center

### Routes V1

La migración aditiva `0069_live_operations_routes_v1` agrega `routes` y
`route_checkpoints`, ambas protegidas por RLS. Una ruta exige al menos dos checkpoints
activos del mismo evento y persiste su orden explícito. La geometría es GeoJSON
`LineString` en JSONB, validada a 2..2000 puntos y coordenadas WGS84; no hay routing
externo.

El lifecycle es `DRAFT -> ACTIVE -> COMPLETED` o `CANCELLED`. Las rutas activas no
admiten cambios estructurales. El progreso se deriva de `checkpoint_visits`, es
event-level, ignora visitas repetidas y calcula porcentaje según el tramo contiguo más
lejano. Los eventos `ROUTE_CREATED`, `ROUTE_ACTIVATED`,
`ROUTE_CHECKPOINT_REACHED`, `ROUTE_COMPLETED` y `ROUTE_CANCELLED` son idempotentes y
aparecen en Operational Timeline.

El Command Center reutiliza `OperationalMapPage`: la capa Routes dibuja las polilíneas
en el mismo mapa Leaflet junto con staff, checkpoints e incidentes, con selección,
Socket.IO event-scoped y polling acotado como recuperación. Overview conserva solo
resúmenes; routes, alerts, incidents y timeline usan endpoints separados.

### Activación final

### Incident Evidence

La evidencia de incidentes reutiliza `stored_files` y los adaptadores privados Local/S3/R2.
`incident_evidence` solo guarda la relación con el incidente, nombre original sanitizado,
actor y fecha; no guarda bytes ni duplica object key, MIME o tamaño. Los archivos se
validan con el middleware existente por magic bytes y la política de uploads existente
(5 MB; JPG, PNG, WebP y PDF para evidencia).

Los endpoints están scoped por evento e incidente y verifican tenant, evento y estado del
incidente. Agregar/quitar evidencia requiere owner/admin, `LIVE_OPERATIONS` y para subir
también `FILE_UPLOADS`; el CRUD base de incidentes no depende de `FILE_UPLOADS`. Los
incidentes resueltos o cancelados son de solo lectura. La visualización obtiene una URL
privada de corta duración mediante el mecanismo de acceso autorizado existente; ninguna
URL firmada se persiste ni se emite por Socket.IO. Solo se notifica un cambio seguro de
evidencia y Timeline registra el hecho sin contenido sensible.

Los endpoints de Live Operations exigen `LIVE_OPERATIONS`; las mutaciones de Routes
exigen owner/admin y `CHECKPOINTS`. GPS y mapa mantienen sus gates independientes.
Standard queda bloqueado por entitlement; Pro y Enterprise heredan el acceso. Esta
fase no implementa vehículos, fleet, desvío, ETA ni Automation V2.

## Presencia operacional del staff

La presencia utiliza `staff_presence_state`, separada de `staff_tracking_state` para no confundir actividad con salud GPS. El Staff PWA envia un heartbeat autenticado cada 45 segundos y una ubicacion valida tambien cuenta como senal operacional.

Los estados son `NEVER_SEEN`, `ONLINE` y `OFFLINE`. `NEVER_SEEN` nunca genera offline. Una senal valida escribe un unico `STAFF_ONLINE`; el reconciliador durable marca offline despues de 180 segundos sin senal y escribe una sola ocurrencia `STAFF_OFFLINE`. Solo evalua eventos activos dentro de su ventana operativa.

Presence no depende de Socket.IO. GPS es independiente: un staff puede estar `ONLINE` con `GPS_LOST`. La Timeline muestra el hecho operacional sin coordenadas ni payloads de heartbeat; no se crean alertas ni triggers de Automations V1.

## Asignaciones de rutas

La auditoría del modelo existente no encontró una entidad canónica de grupos o equipos operativos. V1 implementa únicamente `route_staff_assignments`, una relación many-to-many entre ruta y staff, con `organization_id`, `event_id`, `assigned_by` y `assigned_at`. No duplica datos de staff y permite que una persona opere varias rutas.

Las asignaciones se validan contra staff activo del mismo evento y organización. La clave primaria `(route_id, staff_id)` hace idempotente la asignación y evita duplicados concurrentes. DRAFT permite cambios; ACTIVE permite agregar o quitar staff como operación explícita y auditada; COMPLETED/CANCELLED son de solo lectura. Cada cambio escribe `ROUTE_STAFF_ASSIGNED` o `ROUTE_STAFF_UNASSIGNED` en `operational_events`.

El listado expone `assignedStaffCount`; el detalle expone `assignedStaff` con id, nombre visible y estado activo. La asignación no cambia el progreso de ruta: sigue siendo event-level por checkpoints. Grupos, progreso individual, vehículos y desviación quedan fuera de V1.

## Vehicle Tracking V1 — core

La auditorÃ­a no encontrÃ³ una entidad canÃ³nica de fleet, grupos o equipos. La
migraciÃ³n `0074_vehicle_tracking_core_v1` agrega `vehicles` estrictamente
event-scoped, con catÃ¡logo controlado de tipos, estados administrativos
`ACTIVE`/`INACTIVE`/`OUT_OF_SERVICE`, responsable opcional, ruta DRAFT/ACTIVE opcional
y tracker `NONE`/`STAFF_PHONE`.

Responsable y tracker deben ser staff activo del mismo evento y organizaciÃ³n. Un
tracker STAFF_PHONE no puede representar dos vehÃ­culos ACTIVE en el mismo evento; la
unicidad se refuerza en PostgreSQL. No se aceptan identificadores de dispositivos
arbitrarios, coordenadas ni estados online/offline. La posiciÃ³n, historial, detecciÃ³n
de paradas y alertas quedan para las partes siguientes.

Los endpoints `/operations/vehicles` exigen `LIVE_OPERATIONS` y
`VEHICLE_TRACKING`. La matriz comercial final mantiene `VEHICLE_TRACKING` activo
Ãºnicamente para Enterprise; Pro conserva Live Operations sin acceso al mÃ³dulo Vehicle.
El panel de Command Center solo muestra configuraciÃ³n, responsable, ruta y tracker,
sin marker falso. No existe soporte de grupos hasta que haya un modelo canÃ³nico.

## System Alerts

La fuente `SYSTEM` del Alert Center usa exclusivamente `internal_alerts`. En V1 se
implementa `EMAIL_OPERATIONS_DEGRADED`, basado en backlog persistente de `email_jobs`
operativos asociado al `eventId` del payload: al menos 10 trabajos pendientes o en
procesamiento con más de 15 minutos. Un error aislado, una desconexión de navegador,
un GPS perdido individual o un evento global de infraestructura no crea esta alerta.

`system_operational_states` conserva la ocurrencia por organización, evento y tipo.
La primera degradación crea una única alerta WARNING y `SYSTEM_DEGRADED`; los checks
repetidos solo actualizan el estado. La recuperación se verifica cuando el backlog
vuelve debajo del umbral, resuelve únicamente la alerta de la misma occurrence y
escribe `SYSTEM_RECOVERED`. Una degradación posterior obtiene una nueva occurrence.
Una resolución manual mientras el problema continúa no reabre ni genera un loop.

El reconciliador corre en el worker durable existente, filtra eventos activos/próximos
y distribuye cambios por el Socket.IO actual; el polling sirve como catch-up. Los DTOs
solo exponen título, mensaje, severidad y `system`/`sourceId`, nunca stacks, hosts,
URLs, secretos ni identificadores de observabilidad. No se crean incidentes, emails,
SMS ni triggers de Automations V1 automáticamente.

El Alert Center usa `internal_alerts` como fuente unica de atencion. Expone listado
event-scoped con filtros y cursor de prioridad, detalle y comandos explicitos para
acknowledge, assign y resolve. El lifecycle es `OPEN -> ACKNOWLEDGED -> RESOLVED`;
las transiciones se ejecutan con lock de fila y escriben `ALERT_ACKNOWLEDGED`,
`ALERT_ASSIGNED` o `ALERT_RESOLVED` en `operational_events` sin duplicar el hecho que
creo la alerta.

Las alertas GPS se correlacionan por `loss_occurrence_id`: una restauracion solo
resuelve sus propias alertas y evita que el worker cree una alerta stale. Las alertas
de capacidad no se auto-resuelven. Las alertas de incidentes permanecen vinculadas al
incidente; resolver la alerta manualmente no resuelve la entidad incidente.

La migracion aditiva `0068_live_operations_alert_center_v1` agrega actores de
acknowledge/resolve, asignacion y nota de resolucion. `LIVE_OPERATIONS` permanece
reservado y no se habilitan sonido, push, snooze, escalacion, rutas ni vehiculos.

El layout reserva espacio para Alert Center y Routes,
pero esta parte no implementa esos módulos, vehículos ni gestión de rutas. Los paneles
de preview consumen únicamente entidades que ya existen.
## Vehicle position tracking

Vehicle position is derived from the canonical staff GPS pipeline. A vehicle configured with `tracker_mode=STAFF_PHONE` resolves the latest valid `staff_locations` row for its current `tracker_staff_id`; no vehicle GPS ingestion endpoint or duplicated coordinate history is introduced. The position endpoint and the existing Leaflet map require `LIVE_OPERATIONS`, `VEHICLE_TRACKING`, `GPS_TRACKING`, and the existing location-read permission.

Tracking health is separate from administrative vehicle status: `NOT_CONFIGURED` means no tracker, `READY` means a tracker has no valid signal yet, `LIVE` means the latest valid signal is within the existing two-minute freshness window, and `OFFLINE` preserves the last known position without presenting it as live. Latest locations are ordered by timestamp and id, so delayed packets cannot move the vehicle backwards; tracker reassignment resolves only the new staff and resets naturally to `READY` until that staff reports.

The existing event-scoped Socket.IO room emits a small `vehicle.position.updated` DTO after canonical staff GPS persistence. HTTP and socket GPS paths share the same derived lookup, while polling remains the recovery path. Position updates do not create timeline rows, alerts, route-deviation calculations, checkpoint events, or automation triggers. Vehicle markers are a distinct layer on the existing Leaflet map and show `LIVE` or `OFFLINE` only when a valid last position exists. Trail, stops and a second map are not part of the position-ingestion pipeline.

## Vehicle history and trail

`staff_locations` remains the canonical historical GPS source. The additive `vehicle_tracker_assignments` table records each tracker interval, so trail queries join staff locations to the assignment interval that was active at `captured_at`; changing the current tracker does not erase prior segments. A database trigger keeps this interval history synchronized with vehicle tracker changes, including existing vehicles during migration. No vehicle location points are copied into a second history table.

`GET /api/events/:eventId/operations/vehicles/:vehicleId/history` is read-only, requires `LIVE_OPERATIONS`, `VEHICLE_TRACKING`, `GPS_TRACKING`, and `location.read`, and defaults to the last two hours. Requests are limited to 24 hours and 2,000 points, with chronological results and a cursor for bounded continuation. The API never accepts manually authored trail points and emits no timeline, alert, or automation side effects. The existing Leaflet map draws a selected vehicle's actual trail with a distinct style from its assigned route; only one selected trail is loaded at a time. Retention continues to follow the existing GPS retention policy, so ranges beyond retained staff locations are simply unavailable.

## Vehicle stops and offline state

La migración aditiva `0077_vehicle_tracking_stops_v1` agrega `vehicle_tracking_state` y
`vehicle_stops`. El estado separa tres dimensiones: estado administrativo del vehículo
(`ACTIVE`/`INACTIVE`/`OUT_OF_SERVICE`), salud de tracking
(`NOT_CONFIGURED`/`READY`/`LIVE`/`OFFLINE`) y movimiento
(`UNKNOWN`/`MOVING`/`STOPPED`). Un vehículo sin tracker queda `NOT_CONFIGURED`; uno con
tracker pero sin una ubicación válida queda `READY`; `OFFLINE` solo ocurre después de
haber estado `LIVE` y superar la ventana canónica de dos minutos desde la última
ubicación GPS válida. El worker durable existente reconcilia únicamente vehículos
ACTIVE de eventos operativos, es idempotente y no usa Socket.IO como fuente de verdad.

La recuperación de una ubicación válida vuelve a `LIVE` y genera un único
`VEHICLE_ONLINE`; la pérdida de señal genera un único `VEHICLE_OFFLINE`. Quitar o
reasignar el tracker vuelve a `NOT_CONFIGURED`/`READY`, no crea un offline falso, y el
cierre del evento detiene la detección masiva. Estos estados no crean Alert Center,
email ni triggers de Automations V2.

Las paradas se detectan incrementalmente con ubicaciones GPS válidas: al menos dos
puntos dentro de un radio de 30 metros durante tres minutos. Para reanudar movimiento
se usa hysteresis de 45 metros. Cada ocurrencia se persiste en `vehicle_stops`, con una
sola parada activa por vehículo; reinicios del proceso conservan el estado. Los hechos
`VEHICLE_STOPPED` y `VEHICLE_MOVING` aparecen en Operational Timeline, sin registrar
cada coordenada. `GET /api/events/:eventId/operations/vehicles/:vehicleId/stops`
devuelve un rango acotado y DTO de ubicación protegido por `location.read`.

El Command Center reutiliza la capa Leaflet existente: el marcador de vehículo conserva
la última posición conocida cuando queda offline y la marca como no-live; no se inventan
coordenadas ni se crea otro mapa. Los cambios de tracking y movimiento se publican por
la room Socket.IO del evento y el polling existente funciona como catch-up.

## Vehicle Offline Alerts

Las alertas de vehículo reutilizan `vehicle_tracking_state`: primero debe existir una
ocurrencia real `OFFLINE` con `offline_since` y `offline_occurrence_id`; recién cuando
supera la regla configurada se crea una alerta en `internal_alerts` con
`source_type=vehicle`. La configuración es event-scoped en
`vehicle_route_alert_rules`, tiene una única regla `VEHICLE_OFFLINE` por evento, está
apagada por defecto y acepta únicamente 5, 10, 15, 30 o 60 minutos. La severidad puede
ser `WARNING` o `CRITICAL`.

El reconciliador durable existente consulta solo eventos operativos, vehículos activos,
reglas habilitadas y estados offline cuya condición `NOW() - offline_since` se cumplió.
La clave `vehicle-offline-alert:<vehicleId>:<occurrenceId>` evita duplicados y también
evita un loop si un administrador resuelve manualmente la alerta mientras la misma
ocurrencia continúa. Cuando el vehículo vuelve a `LIVE`, cambia de tracker, deja de estar
activo o termina el evento, se resuelve únicamente la alerta Vehicle Offline asociada.
Una nueva ocurrencia offline obtiene una nueva alerta.

Alert Center sigue siendo la fuente única; no existe una tabla separada de alertas de
vehículos. Los DTOs exponen únicamente nombre, ruta, umbral y fecha de inicio offline,
nunca coordenadas, teléfonos, PII o detalles internos. La configuración y el lifecycle
requieren `LIVE_OPERATIONS`, `VEHICLE_TRACKING` y el RBAC existente. No se envían emails,
SMS ni se agregan triggers de Automations V2. La UI de configuración vive dentro de la
vista Enterprise de Vehículos y el realtime reutiliza `alert.updated` en la room del
evento.

## Vehicle Stop Alerts

Las alertas por detención reutilizan el mismo registro de reglas y el mismo
reconciliador durable de Vehicle Offline Alerts. La fuente canónica es
`vehicle_stops`: solo una parada activa de un vehículo `ACTIVE` en un evento
operativamente vigente puede generar una alerta cuando su duración confirmada
supera el umbral configurado. No se recalcula una parada desde GPS ni se crea un
segundo detector.

La regla `VEHICLE_STOPPED` es event-scoped, está apagada por defecto y comparte los
umbrales controlados de 5, 10, 15, 30 y 60 minutos; su valor predeterminado es 15
minutos. Cada combinación vehículo/parada/regla tiene una clave idempotente, por lo
que los reintentos del worker no duplican alertas. Cuando la parada termina, se
resuelve únicamente la alerta vinculada a esa parada; nunca se resuelven alertas de
vehículo sin señal ni alertas no relacionadas.

El detalle seguro del Alert Center muestra vehículo, ruta, inicio de la parada y
umbral, sin coordenadas ni metadatos internos. La configuración de ambas reglas se
administra en la sección existente de alertas de vehículos. No se envían emails o
SMS, no se crean incidentes y no se agregan triggers de Automations V2. La alerta
reutiliza los permisos, RLS, entitlements y realtime existentes de Vehicle Tracking.

## Route Deviation Alerts

Las desviaciones comparan la posición actual canónica del vehículo con la
`LineString` GeoJSON de su ruta activa asignada. El cálculo local usa distancia
punto-segmento en metros; no hay servicio externo de routing ni una geometría
paralela. Solo se evalúan vehículos activos, con `STAFF_PHONE`, tracking `LIVE`,
ruta `ACTIVE`, posición válida y precisión suficiente. GPS `OFFLINE`, rutas sin
geometría válida y puntos con accuracy peor que la tolerancia se omiten.

La regla `ROUTE_DEVIATION` vive en `vehicle_route_alert_rules` y guarda una
configuración controlada de distancia (50/100/150/250/500 m) y duración (30/60/120/300
segundos), con default de 100 m y 1 minuto. El detector persiste
`ON_ROUTE`/`DEVIATION_CANDIDATE`/`DEVIATED` en `vehicle_route_deviation_state`; una
candidate no genera alerta. Usa entrada sobre la distancia configurada y recuperación
al 70% de esa distancia para evitar flapping, además de exigir la duración completa.

Cada ocurrencia confirmada tiene identidad propia y una sola alerta en
`internal_alerts`, con metadata segura de vehículo, ruta, duración y distancia
redondeada. La recuperación resuelve únicamente esa ocurrencia. Cambiar o quitar la
ruta deja sin vigencia la desviación anterior; no se evalúan rutas `DRAFT`, cerradas
ni eventos finalizados. Los eventos `VEHICLE_ROUTE_DEVIATED` y
`VEHICLE_ROUTE_RECOVERED` se incorporan a Operational Timeline sin registrar cada
posición. Alert Center recibe realtime por la room existente y no se agregan emails,
SMS, webhooks ni triggers de Automations V2.

## Route Assignments

Las rutas pueden tener asignaciones directas de staff mediante la relación
`route_staff_assignments`. La relación conserva referencias canónicas a ruta,
staff, organización y evento; no duplica datos del staff ni persiste una lista de
miembros derivada. Cada asignación exige que el staff esté activo y pertenezca al
mismo evento y organización. Un staff puede operar más de una ruta y la unicidad
se limita a una combinación ruta/staff.

En el panel de Rutas se puede abrir `Asignaciones` para agregar o quitar staff
activo. En rutas `DRAFT` la operación es libre; en rutas `ACTIVE` se confirma el
cambio porque es visible inmediatamente en Operación en vivo; rutas `COMPLETED` y
`CANCELLED` son de solo lectura. El backend vuelve a validar alcance, estado y
elegibilidad, con RLS y RBAC existentes.

Cada transición real escribe auditoría y un `operational_event` seguro
(`ROUTE_STAFF_ASSIGNED` o `ROUTE_STAFF_UNASSIGNED`) y se publica por la room del
evento para actualizar la UI sin recarga. Los reintentos son idempotentes y no
generan eventos duplicados. El progreso de la ruta sigue siendo el progreso
contiguo de `checkpoint_visits`; las asignaciones no lo alteran.

El repositorio no contiene un modelo canónico de grupos/equipos operacionales,
por lo que V1 implementa únicamente asignaciones directas de staff. No se creó
una entidad ni una tabla de grupos ficticia; el soporte de grupos queda preparado
como extensión futura cuando exista ese modelo canónico.

## Vehicle / Route Alerts

Las alertas de vehículos y rutas usan una única tabla `vehicle_route_alert_rules` y
una única fuente de alertas, `internal_alerts`. El registry controlado incluye
`VEHICLE_OFFLINE`, `VEHICLE_STOPPED`, `ROUTE_DEVIATION`,
`VEHICLE_CHECKPOINT_REACHED` y `VEHICLE_DESTINATION_REACHED`. Los dos últimos son
eventos puntuales: no usan umbral temporal y solo se generan para el siguiente
checkpoint válido de la ruta, respetando el orden persistido y la visita única
por transición de entrada.

La detección de checkpoints se deriva del GPS canónico del tracker del vehículo,
valida radio y precisión, persiste visitas en `vehicle_checkpoint_visits` y estado
de entrada en `vehicle_checkpoint_states`. Una visita repetida no infla el
progreso contiguo. El último checkpoint también produce el hecho de destino, sin
crear un segundo sistema de progreso ni un incidente automático. La configuración
de estas reglas se guarda por evento; habilitarlas requiere `GPS_TRACKING` y,
para checkpoints/destino, `CHECKPOINTS`, además de `LIVE_OPERATIONS` y
`VEHICLE_TRACKING`.

Cada transición o milestone útil entra una vez en Operational Timeline con texto
humano (`se desvió de la ruta`, `alcanzó un checkpoint`, `llegó al destino`). No
se registran health checks ni posiciones individuales. Alert Center expone la
fuente `Vehículos`, metadata operacional acotada y ningún secreto, hostname o
payload técnico. Las alertas no crean Automations V2, emails, SMS ni incidentes
automáticos.

## Automations V2 operativas

Los hechos operacionales durables de Live Operations se conectan al motor de
Automations V1 mediante `operationalAutomationDispatchService`. El adaptador
consume `operational_events` y registra cada pareja evento/trigger en
`automation_operational_dispatches`, evitando replay histórico y duplicados.

Los triggers V2 disponibles son `checkpoint.entered`, `staff.gps_lost`,
`staff.gps_restored`, `incident.created`, `incident.severity_changed`,
`incident.resolved`, `vehicle.offline`, `vehicle.online`,
`vehicle.checkpoint_reached`, `vehicle.route_deviation` y
`route.progress_reached`. El progreso de ruta se dispara únicamente cuando un
evento de dominio cruza el umbral configurado (25/50/75/100); no se vuelve a
detectar GPS, incidentes o rutas dentro del worker.

La entrega usa el mismo `automation_executions`, acciones y reintentos de V1.
Las reglas se validan por tenant, evento y entitlement (`LIVE_OPERATIONS`,
`GPS_TRACKING`, `CHECKPOINTS` o `VEHICLE_TRACKING` según el trigger). Las
referencias son DTOs operacionales mínimos: no incluyen coordenadas, secretos,
payloads de dispositivos ni metadata interna. Los aliases históricos
`CHECKPOINT_REACHED` y `STAFF_GPS_LOST` permanecen compatibles.

## Automations V2: conditions y targeting

Las reglas pueden almacenar hasta diez condiciones tipadas con semántica AND.
Cada condición tiene `field`, `operator` y `value`; el registry limita los
campos a los disponibles para el trigger y el backend valida tipo, operador,
valor y pertenencia al mismo tenant/evento. Las entidades se identifican por
ID canónico, no por nombre.

El evaluator usa el contexto snapshot del trigger (`vehicle`, `route`,
`checkpoint`, `staff`, `incident`, progreso y mediciones permitidas), devuelve
no-match cuando falta un campo y nunca ejecuta código o expresiones del
usuario. Las severidades se comparan con el ranking explícito
`LOW < MEDIUM < HIGH < CRITICAL`, no lexicográficamente. Las condiciones se
copian a `automation_executions.conditions_snapshot` al programar la
ejecución, por lo que un retry de acciones no reevalúa el estado actual.

Los IDs de entidades se validan contra el evento al guardar la regla. Las
reglas V1 sin condiciones conservan `[]` y siguen aplicándose a todo evento
del trigger. No se agregaron OR groups, scripts, regex, consultas arbitrarias
ni una segunda condition engine.

## Automations V2: acciones operativas

Las reglas operativas pueden ejecutar hasta cinco acciones ordenadas. Se
mantiene compatibilidad con las reglas V1 (`action_type` y `action_config`),
mientras que las reglas múltiples se almacenan en `action_config.actions` con
un identificador estable por acción.

Las acciones activas son `CREATE_INTERNAL_ALERT`, `NOTIFY_COORDINATORS`,
`CREATE_INCIDENT`, `SEND_EMAIL` y `CREATE_INTERNAL_NOTIFICATION`, además de
`NOTIFY_ADMINS` donde el trigger existente lo permite. Las alertas siguen
usando `internal_alerts`; los incidentes pasan por `incidentService`; los
emails usan la cola de email existente; y las notificaciones internas se
guardan en `internal_notifications` con destinatarios limitados al evento y
tenant. Los coordinadores se resuelven desde el rol canónico de `staff`.

Cada acción conserva la idempotencia de su efecto mediante la ejecución y el
identificador de acción. Un reintento puede repetir la ejecución de la regla
sin duplicar alertas, incidentes, emails o notificaciones. No se agregaron
condiciones nuevas, segmentación arbitraria ni acciones que envíen mensajes
fuera de los destinatarios canónicos. Una regla `incident.created` no puede
crear incidentes nuevamente, evitando recursión directa.

## Automations V2: execution safety

Cada ejecución conserva snapshots de la regla, del trigger y de sus
condiciones; editar o deshabilitar una regla no muta una ejecución ya iniciada.
Las acciones múltiples tienen estado, intento, lease e idempotency key propios,
por lo que un worker reiniciado puede reanudar solo la acción pendiente y
mantener las acciones ya exitosas sin repetir sus efectos. Los fallos
permanentes quedan registrados y los fallos transitorios usan el backoff
acotado existente; una ejecución puede quedar `PARTIALLY_FAILED` cuando ya
completó acciones anteriores.

Los eventos operativos transportan `correlationId`, `causationId`,
`rootOccurrenceId` y profundidad. Una combinación regla/ocurrencia se reclama
una sola vez y la profundidad máxima es cinco, evitando loops indirectos sin
bloquear eventos operativos independientes. La deduplicación se mantiene en
las tablas canónicas de ejecuciones y efectos; no se agregan alertas ni
reintentos por errores técnicos aislados.

## White Label Enterprise: dominio y metadata pública

La metadata pública usa el branding ya resuelto por `brandingResolver`; no
existe un segundo sistema de branding ni se resuelven colores o assets de forma
distinta para un dominio personalizado. El endpoint público solo expone el
dominio de la organización cuando su estado canónico es `ACTIVE`.

`resolvePublicMetadata` centraliza título, descripción, favicon, imagen Open
Graph, Twitter Cards, robots y canonical URL. Un dominio personalizado activo
define el origen canónico; en cualquier otro caso se conserva el origen de la
URL pública actual. No se persisten URLs firmadas ni se exponen hosts internos,
tokens de verificación u object keys privados. Las superficies de ticket/QR
pueden declarar `noindex, nofollow`; la página pública del evento permanece
indexable.

La verificación DNS, el estado técnico del dominio y el gating Enterprise son
capas independientes. Al recibir una request por un hostname personalizado,
`domainTenantResolver` vuelve a evaluar `ACTIVE`, `custom_domain_verified_at`,
el estado de la organización y el entitlement canónico `WHITE_LABEL`; la
identidad del dominio no se considera autorización comercial y no se cachea
como tal. Si la evaluación falla o el entitlement ya no existe, el dominio
responde de forma controlada sin resolver un tenant alternativo. La fila,
verificación y metadata DNS se conservan para que un re-upgrade pueda reanudar
el serving sin repetir DNS. Esta integración no crea DNS, no envía correos y no
altera la resolución de tenant para los hosts canónicos.

## White Label Enterprise: emails y attribution

Los emails transaccionales asociados a eventos reutilizan la cola y el worker
existentes. Antes de renderizar un job, `emailWorker` obtiene un
`EmailBrandViewModel` desde `resolveEffectiveBranding`; el shell compartido
aplica logo público, colores concretos compatibles con clientes de correo,
nombre del evento, organización, CTA y footer. Los templates aportan solamente
contenido específico y no vuelven a resolver fallbacks de marca.

Los emails de evento usan white label permitido por `WHITE_LABEL`. La política
de attribution es central: `FULL`/`REDUCED` muestran `Powered by IdentifiKTe`
y `HIDDEN` solo se acepta para una organización con white label habilitado. La
identidad de IdentifiKTe permanece visible en el footer técnico y en emails de
plataforma, seguridad y legales; no se personaliza el admin.

El dominio web verificado no habilita por sí mismo un remitente de email. El
`From` personalizado solo proviene de `email_settings` con estado `VERIFIED`
emitido por Resend y entitlement `CUSTOM_EMAIL_SENDER`; los templates no pueden
sobrescribirlo. El transporte revalida el dominio contra Resend antes de usarlo.
Si se pierde la verificación o el entitlement, vuelve al remitente de plataforma.
`replyTo` se valida contra inyección de headers y formato antes de enviarse.

Los jobs de recordatorios conservan `organization_id` y `eventId` para resolver
branding con el tenant correcto. La resolución se realiza al procesar el job,
usando el contexto encolado; el remitente y el contenido siguen las políticas
vigentes del pipeline. No se creó infraestructura de correo paralela, SMTP por
cliente, HTML/CSS/JS arbitrario ni una segunda verificación de dominios.

## White Label Enterprise: cierre de fase

White Label está activo únicamente para organizaciones Enterprise mediante el
entitlement canónico `WHITE_LABEL`. El contrato final es único: se mezclan primero
los inputs de evento, organización y defaults, y recién después se derivan los
tokens seguros (`ResolvedBrandTheme`). Los valores inválidos de branding legado se
descartan por campo y vuelven al fallback seguro, sin romper el render público.

Las superficies públicas usan `ResolvedBranding` para registro, confirmación,
ticket, QR, attendee y evento público; metadata, favicon, Open Graph, theme-color,
canonical y robots se construyen desde ese contrato. Los dominios web verificados
y los remitentes de email verificados son sistemas independientes. El shell de
email comparte la misma identidad y aplica la política central de attribution,
pero nunca permite spoofing, CSS/JS/HTML del cliente ni URLs privadas efímeras.

El downgrade conserva configuración, dominios y preferencias, pero el resolver
deja de aplicar capacidades Enterprise hasta el re-upgrade. No se modificaron
migraciones históricas ni se realizó ninguna modificación manual de producción.

## Fase 17: Post-Event Report data contract v1

La primera parte del reporte post-evento define únicamente el contrato canónico
de datos y sus estados de preparación. No genera PDF, no envía email, no crea
snapshots propios ni materializa un reporte inmutable; esas responsabilidades
quedan para las partes siguientes. Tampoco recalcula ni modifica las métricas
finalizadas de Analytics Operacional.

El contrato versionado es `post_event_report.v1`. Sus fuentes son el evento y
su organización (`events_base`), las inscripciones (`registrations_base`), el
ledger financiero append-only (`financial_ledger_entries`) y el snapshot
`FINALIZED` de `operationalSummaryService`. La consulta siempre está acotada
por `organization_id` y `event_id` dentro del contexto de tenant.

La métrica primaria de registro es `eligible`: en eventos pagos son las
inscripciones con pago aprobado; en eventos gratuitos son las inscripciones no
fallidas ni canceladas, sin inventar un pago. La asistencia cuenta registros
únicos elegibles con `checked_in` y `checked_in_at`; su denominador es el total
elegible y devuelve `null` cuando no hay denominador, nunca una tasa artificial
de cero. El pico de check-in usa buckets de 15 minutos en la zona horaria del
evento, conserva el rango temporal y resuelve empates eligiendo el bucket más
temprano. Los timestamps se almacenan/transportan en UTC y se presentan en la
zona del evento.

Finanzas usa únicamente entradas realizadas del ledger: pagos aprobados,
aprobaciones manuales, reembolsos, cancelaciones, chargebacks y platform fees;
entradas fallidas se excluyen. Los importes se expresan en unidades menores y
se agrupan por moneda, sin sumar monedas distintas. Reembolsos, cancelaciones y
chargebacks reducen el neto; las comisiones de plataforma se mantienen
separadas y no se calcula margen interno ni fees de proveedor no presentes en
la fuente. Si existen pagos aprobados pero no hay entradas financieras, la
sección queda `PARTIAL` y el reporte no inventa valores.

La sección operativa es solamente una referencia segura al snapshot finalizado
de Fase 16 (`snapshotId`, versión, `metricSpecVersion`, `sourceCutoffAt`, estado
de calidad y resumen público del snapshot). Mientras el evento no termina o
el snapshot no está finalizado, readiness es respectivamente
`WAITING_FOR_EVENT_FINISH` o `WAITING_FOR_OPERATIONAL_SUMMARY`; con las fuentes
listas es `READY`. Una finanza `PARTIAL` se informa como calidad parcial, pero
no bloquea indefinidamente la preparación de las demás secciones.

La API de preview es `GET /api/admin/:eventId/post-event-report/preview` y la
API acotada de readiness es
`GET /api/admin/:eventId/post-event-report/readiness`. Ambas reutilizan
autenticación, aislamiento de evento, RLS y permisos existentes: owner/admin,
`EVENT_STATS_READ` y el entitlement canónico `ADVANCED_ANALYTICS`. No existe
API pública ni acceso basado en un plan hardcodeado. `LIVE_OPERATIONS` no queda
alterado y el reporte no depende de `VEHICLE_TRACKING`.

El DTO nunca incluye PII de participantes, emails, teléfonos, datos de pago
crudos, payloads del proveedor, coordenadas GPS, cuerpos de incidentes,
secretos ni metadatos internos. El reporte es una vista de datos agregados y
referencias seguras; no se copian contenidos a Timeline o Alert Center. No se
creó migración porque este contrato consume las entidades existentes, y no se
modificaron migraciones históricas ni se realizó ninguna modificación manual
de producción.

## Fase 17: Post-Event Report snapshot y renderer v1

La Parte 2 persiste el contrato `post_event_report.v1` en
`post_event_report_snapshots` cuando readiness está en `READY`. Cada evento
tiene una versión corriente determinística; una regeneración explícita crea
otra versión, conserva la anterior y la marca como superseded. Un lock
transaccional por tenant/evento y las restricciones de versión evitan
duplicados concurrentes. El contenido finalizado no se actualiza en sitio.

El snapshot conserva el cutoff de fuentes, la referencia/versionado del
Operational Summary de Fase 16, la calidad por sección, metadata de evento y
una copia del branding resuelto. El renderer recibe solamente ese snapshot:
no consulta registraciones, pagos, check-ins ni datos operativos, y no
recalcula métricas. El HTML imprimible incluye resumen ejecutivo,
registraciones, asistencia, pico de check-in, finanzas, operación y calidad.

Preview y descarga HTML son rutas autenticadas event-scoped, protegidas por
owner/admin, `EVENT_STATS_READ` y `ADVANCED_ANALYTICS`; no existe URL pública,
email automático ni endpoint `/api/v1`. El contenido controlado por el
organizador se escapa. El repositorio no tiene renderer PDF server-side
aprobado, por lo que esta parte entrega HTML seguro e imprimible; una futura
generación PDF debe derivarse del mismo HTML sin crear otro snapshot.

La especificación detallada está en `docs/post-event-report-snapshot-spec-v1.md`
y `docs/post-event-report-rendering-spec-v1.md`. La automatización post-evento,
la entrega por email y el cierre E2E quedan para las Partes 3–5.

## Fase 17: Post-Event Report orchestration v1

La Parte 3 agrega `post_event_report_workflows`, un workflow interno durable que
se crea al reconciliar el estado canónico `finished`/`completed` del evento.
Su identidad única es organización + evento + `post-event-report-workflow.v1`;
los eventos duplicados y los workers concurrentes reutilizan la misma fila.

El worker persistente espera el settlement configurado por Fase 16, consulta
la readiness de Parte 1, compila mediante el contrato canónico y crea/reutiliza
el snapshot de Parte 2. Antes de `READY_TO_SEND`, `postEventReportArtifactService`
genera una representación HTML server-side desde el snapshot y la persiste en
el storage privado canónico. El workflow conserva el `artifact_id` exacto; no
se envía email, no se agrega una Automation Rule y no se recalculan métricas
dentro del worker.

La recuperación usa `FOR UPDATE SKIP LOCKED`, lease vencible, reintentos con
backoff y un límite de espera configurable (`POST_EVENT_REPORT_MAX_WAIT_HOURS`).
Esperar al Operational Summary no consume los intentos técnicos. Los estados,
errores seguros y referencias de snapshot quedan protegidos por tenant/RLS;
los payloads de cola contienen únicamente IDs. La especificación está en
`docs/post-event-report-orchestration-spec-v1.md`.

## Fase 17: Post-Event Report delivery v1

La Parte 4 consume exclusivamente workflows `READY_TO_SEND` y snapshots
`FINALIZED`. La entrega persiste una ocurrencia por workflow/snapshot/version,
una fotografía acotada de destinatarios y cada intento en
`post_event_report_deliveries`, `post_event_report_delivery_recipients` y
`post_event_report_delivery_attempts`. Se reutilizan `emailTransport`, los
proveedores Resend/SMTP configurados, `email_jobs` y `emailWorker`; no se creó
otro proveedor ni otra cola.

Los destinatarios se resuelven server-side en este orden: contacto designado del
evento, contacto de la organización y, como fallback, el owner activo. Se elige
un único destinatario canónico; no se envía masivamente a todos los admins ni a
staff normal. Sin destinatarios la entrega queda `BLOCKED_NO_RECIPIENT` y puede
reintentarse explícitamente cuando se configure un contacto, sin recomputar el
reporte. Los reintentos contienen solo IDs,
usan idempotency keys y no recompilan el reporte. La aceptación del proveedor
es `SENT`; `DELIVERED` requiere una señal externa confiable que todavía no
existe.

El correo contiene un resumen agregado y adjunta el artifact HTML exacto del
snapshot de la delivery; no hay URL pública permanente ni PDF porque el stack
no tiene renderer PDF server-side aprobado. Preview y descarga autenticados
reutilizan el artifact persistido, con `Cache-Control: private, no-store` y CSP
restrictiva. El envío vuelve a validar organización activa y
`ADVANCED_ANALYTICS`, y las tablas tienen tenant/RLS. No se emiten alertas,
incidentes, automations ni eventos de Timeline por cada intento. El reenvío
manual backend crea una nueva ocurrencia sobre el mismo snapshot y artifact, y
tiene cooldown. Ver `docs/post-event-report-delivery-spec-v1.md`.

## Fase 17: Post-Event Report private artifact v1

`post_event_report_artifacts` es la metadata durable del artifact renderizado y
está ligada exactamente a `post_event_report_snapshots` mediante snapshot,
formato y versión de plantilla. La identidad única impide duplicados; los
workers concurrentes reutilizan un artifact `GENERATING` reciente y los
reintentos de fallos antiguos reutilizan su mismo ID y storage key. El artifact
V1 es HTML (`text/html; charset=utf-8`); PDF queda preparado como formato futuro,
pero no se simula.

El objeto se guarda a través de `StorageFactory` (R2/S3/local según la
configuración existente), con una key server-side bajo organización, evento y
snapshot. No se persiste URL pública: el endpoint autenticado verifica tenant,
permisos y entitlement antes de servir el stream privado. El renderer recibe
solamente snapshot finalizado y branding congelado; no consulta datos live,
registraciones, pagos ni analytics. Se persisten tamaño, SHA-256 y estado, sin
exponer storage key o metadata interna en DTOs.
## Fase 17: Post-Event Report admin UX v1

La Parte 5 consolida el informe final dentro de Reportes, sin duplicar las
secciones de Analytics. La interfaz separa el lifecycle de generación del
estado de entrega por correo, muestra el snapshot actual y sus versiones
anteriores, conserva las acciones autenticadas de ver/descargar y presenta
calidad parcial sin convertirla en ceros ficticios.

El historial de delivery, destinatarios e intentos se consulta mediante las
rutas backend protegidas existentes. Reenviar es una acción explícita de
    owner/admin sobre una delivery existente: no recompila métricas, no muta la
    delivery original y respeta el cooldown server-side. Los errores se presentan
    como mensajes operacionales seguros; los códigos internos y cuerpos del
    proveedor no se muestran.

## Ticket Transfers V1 — Parte 2

Las transferencias usan una expiración durable de 48 horas (`expires_at`),
controlada por PostgreSQL. Las transferencias pendientes vencidas se marcan
lazy al iniciar, previsualizar, cancelar o aceptar; no dependen de timers en
memoria. Un índice único parcial permite una sola transferencia pendiente por
entrada y la creación se realiza bajo lock de la inscripción.

Aceptar una transferencia bloquea primero la transferencia y luego la
inscripción, valida estado pendiente, vencimiento, titular actual, pago y
check-in, cambia el titular y rota el QR dentro de la misma transacción. El QR
vigente conserva el formato HMAC existente; los QRs v1 históricos siguen siendo
compatibles para la generación inicial y cada rotación genera un payload v2 con
una generación autenticada. El scanner además exige que el payload presentado
coincida con el QR vigente almacenado, por lo que el QR anterior queda
invalidado después del commit.

El historial de transferencias no se reescribe ni se rotan ciegamente QRs de
transferencias históricas: una reconciliación histórica requiere una operación
explícita que pueda entregar el nuevo credential al titular actual. No se
guardan bytes de QR en PostgreSQL ni se exponen secretos; la imagen se genera
usando la infraestructura existente.

## Operación en vivo — historial de checkpoints y frescura GPS

El historial visible de cruces sale de `checkpoint_visits`, agrupado por
`event_id`, checkpoint y staff. Se conserva aunque `exited_at` ya tenga valor;
el panel mantiene por separado la ocupación actual calculada desde las
posiciones recientes. El resumen muestra el cruce más reciente y el número de
visitas si la persona reingresó. `geofence:alert` provoca toast y recarga del
resumen persistido en Admin; esa actualización no navega el mapa.

La APK Staff nativa llama por HTTP a `POST /api/events/:eventId/location` con
`latitude`, `longitude`, `accuracy` y `timestamp`; no depende de un socket del
staff. `useStaffLocation` limita los envíos a un máximo de uno cada 30 segundos
cuando el plugin entrega una posición, y el plugin nativo usa `distanceFilter:
5`, por lo que no garantiza una frecuencia fija si no hay movimiento o Android
aplaza callbacks. La cola local conserva hasta 500 muestras durante 24 horas y
las reintenta al recuperar conexión o volver a la app, manteniendo su timestamp
GPS original.

En Android, el envío usa `CapacitorHttp` con el access token en memoria; ese
cliente no pasa por el interceptor Axios que renueva la sesión al recibir 401.
Un fallo HTTP se guarda en la cola y se vuelve a intentar con el siguiente ping
o al recuperar conexión/visibilidad; no hay backoff ni worker de reintento
independiente. La sesión se hidrata/renueva desde AuthProvider, pero cada POST
nativo de ubicación no fuerza una renovación de token.

El API declara `is_online` con una ventana de 2 minutos. Admin calcula `active`
hasta 2 minutos, `stale` hasta 15 minutos y `offline` después; presencia
autenticada, socket conectado y ubicación GPS no se consideran equivalentes.
El endpoint de ubicaciones no trae un estado de sesión/presencia independiente,
por eso Operaciones muestra esa dimensión como no disponible y comunica la
frescura GPS por separado. Los puntos delayed/offline siguen almacenados como
historial, pero solo muestras dentro de la ventana GPS de 2 minutos pueden
generar transiciones geofence en tiempo real.

Android declara permisos coarse/fine/background y foreground service location;
`useStaffLocation` solicita ubicación y notificación persistente e inicia el
plugin `BackgroundGeolocation`. Esto demuestra configuración para background,
no que cada modelo de teléfono mantenga frecuencia bajo Doze, optimización de
batería, force-stop o suspensión del fabricante. La confirmación requiere una
prueba física con la APK instalada; no se modificó ni reconstruyó APK en este
ticket.

## Operación en vivo — modelo de actividad, incidentes y alertas

`operational_events` es el registro append-only de hechos operativos event-scoped
y alimenta el timeline y las automatizaciones. `checkpoint_visits` conserva los
intervalos OUTSIDE→INSIDE; `geofence:alert` es el aviso efímero de Socket.IO que
se emite después de persistir la visita y el operational event.

`incidents` representa casos con seguimiento: OPEN/IN_PROGRESS/RESOLVED/CANCELLED,
severidad, asignación, evidencia, ubicación y notas de resolución. `internal_alerts`
representa condiciones automáticas que pueden reconocerse, asignarse y resolverse;
su ciclo OPEN/ACKNOWLEDGED/RESOLVED y sus orígenes GPS, capacidad, sistema y
vehículos son distintos al lifecycle de un incidente. Al crear un incidente se
persiste además una alerta interna enlazada. La UI excluye esos espejos de la
bandeja de alertas automáticas y los muestra como incidente, sin borrar tabla,
registro ni endpoint.

Resumen compone Atención requerida desde incidentes abiertos y alertas
automáticas OPEN, sin crear otra entidad. `recentActivity` se serializa con el
mismo formatter del timeline persistido; un cruce se presenta como “Checkpoint
cruzado · Ale cruzó Morón”. Realtime escucha `geofence:alert`, `incident.updated`,
`operational.event`, `alert.updated` y `route.updated`, refresca la proyección
persistida y vuelve a consultar al reconectar; el fallback existente de 30 s
cubre eventos perdidos. Esas actualizaciones no ejecutan navegación del mapa.

El bloque del Resumen que antes se titulaba “Próximos checkpoints” no consultaba
una ruta activa: cuando carga, el código usa todos los checkpoints de
`settings.checkpoints`, sin orden futuro ni filtro de visita. Ahora el bloque se
llama “Checkpoints configurados” y carga esa lista también en Resumen.
