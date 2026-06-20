# IdentifiKte Events API

Backend en Node.js + Express + PostgreSQL.

## Inicio rapido

1. Copiar `./.env.example` a `./.env`.
2. Completar todas las variables requeridas. El backend valida el entorno al arrancar y sale con error si falta alguna o es invalida.
3. Instalar dependencias con `npm install`.
4. Verificar calidad con `npm run lint`, `npm test` y `npm run build`.
5. Levantar la API con `npm run dev`.

## Variables de entorno

- `PORT`: puerto del servidor.
- `DATABASE_URL`: conexion a PostgreSQL.
- `JWT_SECRET`: firma de access tokens.
- `JWT_REFRESH_SECRET`: firma de refresh tokens.
- `NODE_ENV`: `development`, `staging` o `production`.
- `AUTH_COOKIE_SECURE`: fuerza `Secure` en la cookie de refresh. En `staging` y `production` debe quedar en `true`.
- `AUTH_COOKIE_SAMESITE`: politica `SameSite` de la cookie (`lax`, `strict` o `none`). En `staging` y `production` el valor por defecto es `none`.
- `FRONTEND_URL`: URL del frontend para links generados por la API. Debe ser una URL absoluta sin path.
- `CORS_ALLOWED_ORIGINS`: lista separada por comas de orígenes extra permitidos. Cada origen se valida y `*` esta bloqueado.
- `PUBLIC_API_URL`: URL publica del backend. Se usa para construir el webhook de Mercado Pago.
- `MERCADOPAGO_ACCESS_TOKEN`: access token privado de Mercado Pago.
- `MERCADOPAGO_WEBHOOK_URL`: URL publica exacta donde Mercado Pago enviara webhooks.
- `MERCADOPAGO_CURRENCY_ID`: moneda del checkout. Default `ARS`.
- `SMTP_HOST`: host del servidor SMTP usado para enviar el QR por email.
- `SMTP_PORT`: puerto SMTP. Default segun tu proveedor, por ejemplo `587` o `465`.
- `SMTP_USER`: usuario SMTP.
- `SMTP_PASS`: contrasena SMTP.
- `SMTP_FROM`: remitente visible para los emails.
- `LOG_LEVEL`: nivel de logs de `pino`. Default `info`.
- `SUPERADMIN_EMAIL`: requerido solo para `npm run seed`.
- `SUPERADMIN_PASSWORD`: requerido solo para `npm run seed`.

## Configuracion SMTP

El backend envia el email con QR automaticamente cuando una inscripcion queda `paid` y tambien permite reenviarlo manualmente desde el endpoint admin.
Tambien usa SMTP para los enlaces de recuperacion de contraseña del panel.

Variables necesarias:

```bash
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your-smtp-user
SMTP_PASS=your-smtp-password
SMTP_FROM="IdentifiKte <no-reply@example.com>"
```

Notas operativas:

- Si el SMTP no esta configurado, la API sigue funcionando y solo registra el fallo al intentar enviar.
- El QR se adjunta como imagen PNG y tambien se incrusta en la plantilla HTML responsive.
- El reenvio manual esta disponible en `POST /api/events/:eventId/registrations/:regId/resend-qr`.
- La recuperacion de contraseña usa `POST /api/auth/password-reset/request` y `POST /api/auth/password-reset/confirm`.

## Seed inicial

El seed crea o actualiza el primer superadmin de forma idempotente.

```bash
npm run seed
```

## Auth y refresh tokens

El flujo de autenticacion usa JWT con revocacion real para refresh tokens.
El access token se entrega para uso en memoria del cliente y el refresh token se guarda en cookie `HttpOnly`.

- `login` crea una sesion en `auth_refresh_sessions` y setea la cookie de refresh.
- `refresh` rota el refresh token en cada uso y renueva la cookie.
- `logout` revoca la familia de sesion en servidor y limpia la cookie.

Detalles operativos en [docs/auth-refresh-tokens.md](../docs/auth-refresh-tokens.md).

## CORS endurecido

La API valida `PORT`, `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `FRONTEND_URL` y `MERCADOPAGO_ACCESS_TOKEN` al arrancar y rechaza:

- `*` en cualquier lista de orígenes.
- URLs sin esquema o con path en `FRONTEND_URL`.
- orígenes no incluidos en la lista permitida.

Por defecto:

- `development` permite localhost y Vite dev server.
- `staging` solo permite `FRONTEND_URL` más los orígenes extra declarados.
- `production` solo permite `FRONTEND_URL` más los orígenes extra declarados.

La cookie `HttpOnly` de refresh queda alineada con el entorno:

- `development`: `SameSite=lax`, `Secure=false`.
- `staging` y `production`: `SameSite=none`, `Secure=true`.

Ejemplos por entorno en `./.env.development.example`, `./.env.staging.example` y `./.env.production.example`.

## Migraciones de base de datos

El esquema PostgreSQL se administra con migraciones versionadas bajo `db/migrations/`.

```bash
npm run db:migrate
```

Para rollback:

```bash
npm run db:migrate:down
```

Más detalles en [docs/database-migrations.md](../docs/database-migrations.md).
