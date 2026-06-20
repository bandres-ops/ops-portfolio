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
- `PORT`: puerto del servidor. Default `3000`.
- `FRONTEND_URL`: URL del frontend para links generados por la API. Default `http://localhost:5173`.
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

- `login` crea una sesion en `auth_refresh_sessions`.
- `refresh` rota el refresh token en cada uso.
- `logout` revoca la familia de sesion en servidor.

Detalles operativos en [docs/auth-refresh-tokens.md](../docs/auth-refresh-tokens.md).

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
