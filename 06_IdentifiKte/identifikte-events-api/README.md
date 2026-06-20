# IdentifiKte Events API

Backend en Node.js + Express + PostgreSQL.

## Inicio rapido

1. Copiar `./.env.example` a `./.env`.
2. Completar `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` y las variables de Mercado Pago si vas a cobrar.
3. Instalar dependencias con `npm install`.
4. Levantar la API con `npm run dev`.

## Variables de entorno

- `DATABASE_URL`: conexion a PostgreSQL.
- `JWT_SECRET`: firma de access tokens.
- `JWT_REFRESH_SECRET`: firma de refresh tokens.
- `NODE_ENV`: `development`, `staging` o `production`.
- `AUTH_COOKIE_SECURE`: fuerza `Secure` en la cookie de refresh. En `staging` y `production` debe quedar en `true`.
- `AUTH_COOKIE_SAMESITE`: politica `SameSite` de la cookie (`lax`, `strict` o `none`). En `staging` y `production` el valor por defecto es `none`.
- `PORT`: puerto del servidor. Default `3000`.
- `FRONTEND_URL`: URL del frontend para links generados por la API. Debe ser una URL absoluta sin path. En `staging` y `production` es obligatoria.
- `CORS_ALLOWED_ORIGINS`: lista separada por comas de orígenes extra permitidos. Cada origen se valida y `*` esta bloqueado.
- `PUBLIC_API_URL`: URL publica del backend. Se usa para construir el webhook de Mercado Pago.
- `MERCADOPAGO_ACCESS_TOKEN`: access token privado de Mercado Pago.
- `MERCADOPAGO_WEBHOOK_URL`: URL publica exacta donde Mercado Pago enviara webhooks.
- `MERCADOPAGO_CURRENCY_ID`: moneda del checkout. Default `ARS`.
- `LOG_LEVEL`: nivel de logs de `pino`. Default `info`.
- `SUPERADMIN_EMAIL`: requerido solo para `npm run seed`.
- `SUPERADMIN_PASSWORD`: requerido solo para `npm run seed`.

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

La API valida `FRONTEND_URL` al arrancar y rechaza:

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
