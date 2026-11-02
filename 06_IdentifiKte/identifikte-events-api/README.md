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
- `PERSISTED_CREDENTIALS_ENCRYPTION_KEY`: clave independiente de 32 bytes (hex o base64) para credenciales persistidas. Nunca reutilizar `JWT_SECRET`.
- `PERSISTED_CREDENTIALS_KEY_VERSION`: identificador de la clave de escritura activa (por ejemplo `v1`).
- `JWT_REFRESH_SECRET`: firma de refresh tokens.
- `NODE_ENV`: `development`, `staging` o `production`.
- `AUTH_COOKIE_SECURE`: fuerza `Secure` en la cookie de refresh. En `staging` y `production` debe quedar en `true`.
- `AUTH_COOKIE_SAMESITE`: politica `SameSite` de la cookie (`lax`, `strict` o `none`). En `staging` y `production` el valor por defecto es `none`.
- `FRONTEND_URL`: URL del frontend para links generados por la API. Debe ser una URL absoluta sin path.
- `CORS_ALLOWED_ORIGINS`: lista separada por comas de orígenes extra permitidos. Cada origen se valida y `*` esta bloqueado.
- `PUBLIC_API_URL`: URL publica del backend. Se mantiene por compatibilidad para otros enlaces publicos, pero no reemplaza el webhook de Mercado Pago.
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`: credenciales server-side de Firebase Admin para enviar FCM. Son opcionales en desarrollo, pero deben configurarse juntas en el entorno que vaya a entregar push. Como alternativa se puede usar `GOOGLE_APPLICATION_CREDENTIALS` con ADC. Nunca se guardan en el repositorio.
- `MERCADOPAGO_ACCESS_TOKEN`: access token privado de Mercado Pago. Requerido al arrancar.
- `MERCADOPAGO_WEBHOOK_URL`: URL publica exacta donde Mercado Pago enviara webhooks. Requerido al arrancar.
- `MERCADOPAGO_CURRENCY_ID`: moneda del checkout. Default `ARS`.
- `SMTP_HOST`: host del servidor SMTP usado para enviar el QR por email.
- `SMTP_PORT`: puerto SMTP. Default segun tu proveedor, por ejemplo `587` o `465`.
- `SMTP_USER`: usuario SMTP.
- `SMTP_PASS`: contrasena SMTP.
- `SMTP_FROM`: remitente visible para los emails.
- `LOG_LEVEL`: nivel de logs de `pino`. Default `info`.
- `SUPERADMIN_EMAIL`: requerido solo para `npm run seed`.
- `SUPERADMIN_PASSWORD`: requerido solo para `npm run seed`.

## Bootstrap del primer SuperAdmin y SaaS Owner

El sistema soporta múltiples niveles de administración. 
- **SuperAdmin:** Gestiona organizaciones (Tenant admin).
- **SaaS Owner:** El dueño global de la plataforma, con acceso al panel SaaS.

Para crear un SuperAdmin de organización:
```bash
npm run create-superadmin
```

Para crear el primer SaaS Owner global (necesario para acceder a `/saas-panel`):
```bash
npm run create-saas-owner
```

El script solicita:

- `email`
- `password`
- `full_name`

Validaciones aplicadas:

- email con formato valido y unico
- password de al menos 12 caracteres, con minuscula, mayuscula, numero y simbolo
- solo permite crear el primer usuario con `role = superadmin`

La password se hashea con el mismo mecanismo del proyecto, usando `bcryptjs` via `hashPassword()`.

## Configuracion SMTP

El backend encola el email con QR automaticamente cuando una inscripcion queda `paid` y tambien encola los enlaces de recuperacion de contrasena del panel.
Un worker separado consume los trabajos y hace el envio real.

Variables necesarias:

```bash
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your-smtp-user
SMTP_PASS=your-smtp-password
SMTP_FROM="IdentifiKte <hola@identifikte.app>"
EMAIL_REPLY_TO="soporte@identifikte.app"
```

Notas operativas:

- La cola se persiste en la tabla `email_jobs`.
- El worker se inicia embebido cuando el HTTP server escucha. Ejecutar
  `npm run db:migrate` como paso separado antes del arranque si hay cambios
  pendientes. `RUN_EMAIL_WORKER=false` lo
  desactiva; `npm run email:worker` queda disponible como entrypoint standalone.
- El QR se adjunta como imagen PNG y tambien se incrusta en la plantilla HTML responsive.
- El reenvio manual sigue disponible en `POST /api/events/:eventId/registrations/:regId/resend-qr`, pero ahora queda encolado.
- La recuperacion de contrasena usa `POST /api/auth/password-reset/request` y `POST /api/auth/password-reset/confirm`.
- Mas detalles en [docs/email-queue.md](../docs/email-queue.md).

## Seed inicial

El seed sigue disponible para flujos automatizados que ya dependan de variables de entorno:

```bash
npm run seed
```

Para bootstrap manual, usa `npm run create-superadmin`.

## Auth y refresh tokens

El flujo de autenticacion usa JWT con revocacion real para refresh tokens.
El access token se entrega para uso en memoria del cliente y el refresh token se guarda en cookie `HttpOnly`.

- `login` crea una sesion en `auth_refresh_sessions` y setea la cookie de refresh.
- `refresh` rota el refresh token en cada uso y renueva la cookie.
- `logout` revoca la familia de sesion en servidor y limpia la cookie.

Detalles operativos en [docs/auth-refresh-tokens.md](../docs/auth-refresh-tokens.md).

## CORS endurecido

La API valida `PORT`, `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `FRONTEND_URL`, `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_URL` al arrancar. Si falta cualquiera de esas variables, el proceso registra el error y termina con codigo distinto de cero.

### Migración de credenciales cifradas

Antes de rotar el `JWT_SECRET` que históricamente protegía credenciales, configurá una clave independiente y conservá temporalmente el JWT anterior:

```bash
PERSISTED_CREDENTIALS_ENCRYPTION_KEY=<32-bytes-hex-o-base64>
PERSISTED_CREDENTIALS_KEY_VERSION=v1
PERSISTED_CREDENTIALS_LEGACY_JWT_SECRET=<JWT_SECRET-anterior>
npm run credentials:migrate:dry-run
npm run credentials:migrate
```

El comando recifra en una única transacción tokens de Mercado Pago, credenciales globales, secretos y snapshots de webhooks, desafíos de dominio y secretos pendientes en `email_jobs`. Si una fila no puede descifrarse, no se confirma ningún cambio. Después de una migración exitosa, quitá `PERSISTED_CREDENTIALS_LEGACY_JWT_SECRET` y recién entonces rotá `JWT_SECRET`.

Para rotar la propia clave de cifrado, incrementá `PERSISTED_CREDENTIALS_KEY_VERSION`, poné la clave anterior en `PERSISTED_CREDENTIALS_PREVIOUS_KEYS` como JSON (`{"v1":"<clave-anterior>"}`), ejecutá ambos comandos y luego retirala del keyring. Si ya no existe el JWT histórico o una clave anterior necesaria, esos valores no son recuperables: las integraciones afectadas deben reconectarse o sus secretos deben regenerarse.

- `*` en cualquier lista de orígenes.
- URLs sin esquema o con path en `FRONTEND_URL`.
- orígenes no incluidos en la lista permitida.

Por defecto:

- `development` permite localhost y Vite dev server.
- `staging` solo permite `FRONTEND_URL` mas los orígenes extra declarados.
- `production` solo permite `FRONTEND_URL` mas los orígenes extra declarados.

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

Mas detalles en [docs/database-migrations.md](../docs/database-migrations.md).

## Backups PostgreSQL

Variables de entorno adicionales:

- `BACKUP_DATABASE_URL`: URL opcional para correr backups contra una replica o usuario dedicado. Si no se define, se usa `DATABASE_URL`.
- `RESTORE_DATABASE_URL`: URL explícita y dedicada a una base efímera local; no existe fallback a `DATABASE_URL`.
- `BACKUP_DIR`: directorio donde se escriben los backups. Los ejemplos por entorno usan `./backups/<entorno>`.
- `BACKUP_RETENTION_DAYS`: dias a conservar. Default `30`.
- `BACKUP_COMPRESSION_LEVEL`: nivel de compresion de `pg_dump` entre `0` y `9`. Default `6`.
- `BACKUP_NAME_PREFIX`: prefijo del archivo de backup.
- `PG_DUMP_PATH`: binario de `pg_dump`. Default `pg_dump`.
- `PG_RESTORE_PATH`: binario de `pg_restore`. Default `pg_restore`.

Comandos disponibles:

```bash
npm run db:backup
npm run db:backup:verify
npm run db:backup:list
npm run db:backup:prune
npm run db:restore -- backups/identifikte-production-2026-06-20T02-00-00Z.dump
```

La automatizacion diaria y el restore seguro en una base temporal estan documentados en [docs/backups-and-restore.md](../docs/backups-and-restore.md).

## Panel SuperAdmin SaaS

El sistema incluye un dashboard moderno y exclusivo para el dueño global (SaaS Owner) servido estáticamente por la API.

**Acceso:**
- URL: `/saas-panel` (ej. `http://localhost:3000/saas-panel`)
- Requiere cuenta con el rol `saas_owner`.
- El panel es estático y no requiere un build step, está montado con Vue 3 y Tailwind CDN en la carpeta `public/saas-panel`.
- Permite visualizar ingresos totales, organizaciones, uso mensual, y logs de auditoría globales.
