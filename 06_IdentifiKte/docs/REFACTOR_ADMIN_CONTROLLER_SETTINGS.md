# `adminController.js`: comportamiento preservado

Este refactor separa la persistencia y normalización de la configuración del evento de sus handlers HTTP.

Se mantienen sin cambios:

- `GET /api/events/:eventId/settings/checkpoints` devuelve `{ success: true, data: { checkpoints } }`.
- `PATCH /api/events/:eventId/settings/checkpoints` exige un array y normaliza `name`, `description`, `lat`, `lng` y `radius` con los mismos valores por defecto.
- `GET /api/events/:eventId/settings` devuelve `{ success: true, data: { event } }`.
- `PATCH /api/events/:eventId/settings` solo persiste las ocho claves previamente permitidas y devuelve el evento actualizado.
- Evento inexistente continúa siendo `404 NOT_FOUND`; checkpoints no-array continúa siendo `400 VALIDATION_ERROR`.
- El PATCH de settings continúa calculando `req.auditDetails.changed_fields` con la comparación anterior/posterior.

No se modifican rutas, contratos de respuesta, UX, base de datos, QR, pagos ni scanner.
