# Auditoría frontend: CHECKPOINTS

## Matriz backend

| Operación | Endpoint | Permiso | Entitlement |
|---|---|---|---|
| Listar checkpoints del evento | `GET /api/events/:eventId/settings/checkpoints` | `location.read` | `CHECKPOINTS` |
| Crear checkpoint | `PATCH /api/events/:eventId/settings/checkpoints` reemplazando el array existente | `location.update` | `CHECKPOINTS` |
| Editar checkpoint | `PATCH /api/events/:eventId/settings/checkpoints` reemplazando el array existente | `location.update` | `CHECKPOINTS` |
| Eliminar checkpoint | `PATCH /api/events/:eventId/settings/checkpoints` enviando el array sin el elemento | `location.update` | `CHECKPOINTS` |

## Contrato real

Los checkpoints se almacenan en `events.settings.checkpoints`, no en una tabla propia. `eventSettingsService.normalizeCheckpoints` conserva únicamente:

- `id`
- `name`
- `description`
- `lat`
- `lng`
- `radius`

El backend no expone endpoints administrativos para orden, estado activo/inactivo, scans, visitas ni métricas de checkpoint. La tabla `staff_geofence_status` y los eventos Socket.IO `geofence:alert` son infraestructura operativa existente; no se convierten en una nueva UI de visitas.

## Uso existente en mapa

`OperationalMapPage` ya consume el mismo endpoint para dibujar checkpoints y calcular staff dentro del radio. Se ajustó para que consulte checkpoints únicamente cuando `CHECKPOINTS` está permitido, evitando convertir un bloqueo de plan en un error del mapa.

