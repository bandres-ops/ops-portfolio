# IdentifiKTe Public API V1

La API pública es una interfaz read-only, versionada y limitada por organización. El contrato OpenAPI está en `docs/openapi/public-api-v1.json`.

## Getting started

1. Creá una API Key desde **Workspace → Integraciones → API Keys**.
2. Seleccioná únicamente los scopes necesarios.
3. Guardá el secreto: se muestra una sola vez.
4. Usá la clave desde un backend seguro, nunca desde el navegador o una app distribuida.

```bash
curl https://api.identifikte.app/api/v1/events \
  -H "Authorization: Bearer $IDENTIFIKTE_API_KEY"
```

## Autenticación y scopes

Todas las rutas V1 requieren `Authorization: Bearer <API_KEY>`. Los scopes disponibles son `events:read`, `registrations:read`, `checkins:read`, `reports:read` e `incidents:read`. No existen scopes de escritura, administración, vehículos ni operaciones en esta versión.

`registrations:read` puede exponer datos operativos de asistentes; otorgalo con criterio de mínimo privilegio. Las respuestas usan DTOs explícitos y omiten QR/secrets, respuestas arbitrarias de formularios, notas privadas, coordenadas sensibles y datos crudos de proveedores de pago.

## Recursos

- `GET /events` y `GET /events/:eventId` — `events:read`.
- `GET /registrations` y `GET /registrations/:registrationId` — `registrations:read`.
- `GET /checkins` — `checkins:read`.
- `GET /reports?event_id=...` y `GET /reports/events/:eventId/summary` — `reports:read`.
- `GET /incidents` y `GET /incidents/:incidentId` — `incidents:read`.

Las colecciones usan `limit` de 1 a 100 (por defecto 50) y `pagination.next_cursor`. Los cursores están firmados y ligados a organización, recurso y filtros; no son intercambiables entre organizaciones o endpoints. Los parámetros desconocidos se rechazan.

## Límites y errores

Los límites iniciales son 300 solicitudes/minuto por API Key y 1.000 solicitudes/minuto por organización, configurables mediante `PUBLIC_API_REQUESTS_PER_KEY_PER_MINUTE` y `PUBLIC_API_REQUESTS_PER_ORG_PER_MINUTE`. Los intentos inválidos se limitan por IP mediante `PUBLIC_API_INVALID_AUTH_PER_IP_PER_MINUTE` (30/minuto por defecto). Los límites distribuidos usan Redis cuando está habilitado; nunca se usa el secreto completo como clave.

Una respuesta limitada devuelve HTTP `429`, error `rate_limited` y `Retry-After` cuando el store puede calcularlo. `401` indica credencial inválida/expirada/revocada; `403` indica scope insuficiente; `404` evita revelar recursos de otra organización; `400` indica request o cursor inválido.

## Rotación y revocación

Rotá desde el panel de Integraciones. La nueva clave es independiente y se muestra una sola vez; la anterior permanece activa para permitir actualizar el sistema consumidor. Revocá la anterior inmediatamente después. Revocar es irreversible y detiene la autenticación de nuevas requests.

## Seguridad

No pongas API Keys en JavaScript del frontend, variables Vite expuestas, apps móviles, GitHub, URLs, capturas ni tickets de soporte. Las claves son credenciales opacas: el servidor conserva únicamente prefijo, hash, scopes y metadatos de lifecycle. No existe `/api/latest`; los cambios incompatibles requieren una versión mayor futura.
