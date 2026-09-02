# Refresh Tokens

Este repositorio usa JWT para access token y refresh token, con revocacion real en base de datos.
El access token vive solo en memoria del cliente y el refresh token viaja en cookie `HttpOnly`.

## Flujo

1. `login` valida credenciales.
2. El backend crea una sesion de refresh en `auth_refresh_sessions`.
3. Se emiten dos JWT:
   - access token de 1 hora
   - refresh token de 7 dias
4. El refresh token se guarda en cookie `HttpOnly` con `Secure`, `SameSite`, `Path` y expiracion.
5. Cada refresh rota el refresh token anterior y crea uno nuevo.
6. `logout` revoca la familia de sesion en servidor.

## Que se guarda

La tabla `auth_refresh_sessions` guarda:

- `user_id`
- `family_id`
- `jti`
- `token_hash`
- `expires_at`
- `revoked_at`
- `revoked_reason`
- metadatos de cliente como IP y `user-agent`

Ademas, la columna `users.token_version` marca la version activa de access tokens para cada usuario y se usa como respaldo para JWT legados sin `sid`.

## Como se invalida

- Un refresh token expira por tiempo.
- Un logout revoca la familia de sesion.
- Si el access token es legado y no tiene `sid`, `logout` incrementa `users.token_version` para invalidar ese lote de JWT antiguos.
- Si un refresh token ya rotado vuelve a usarse, se detecta reutilizacion y se revoca toda la familia.
- Si un usuario pasa a inactivo o suspendido, el refresh falla porque la sesion no se puede rehidratar.

## Compatibilidad con JWT existentes

- Los access tokens existentes siguen funcionando porque solo se les agregaron claims extra opcionales como `sid`.
- Los access tokens emitidos antes de este cambio siguen funcionando mientras `users.token_version` permanezca en `0`.
- Los refresh tokens antiguos, que no tenian `jti`, se aceptan en modo de transicion y se registran al primer uso.
- Desde ese momento quedan bajo el esquema nuevo de rotacion y revocacion.
- Durante la migracion, el backend acepta refresh token legado enviado en body para convertir sesiones viejas a cookie `HttpOnly`.

## Operacion recomendada para MVP

- Access token corto: 1 hora hoy, idealmente 10-15 minutos en una siguiente fase.
- El frontend web no lee ni escribe refresh tokens en `localStorage`; las sesiones web usan exclusivamente la cookie `HttpOnly`. Los clientes nativos pueden usar SecureStore.
- La version final usa cookie `HttpOnly` y access token en memoria.
- Mantener rotacion de refresh obligatoria.
- Revocar todas las sesiones del usuario en cambio de contrasena, suspension o alta de incidente.
