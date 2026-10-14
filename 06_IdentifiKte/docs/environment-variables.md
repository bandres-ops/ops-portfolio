# Referencia de Variables de Entorno ⚙️

IdentifiKte depende estrictamente del manejo correcto de sus variables de entorno para funcionar de forma segura. Nunca hagas commit de los archivos `.env`.

---

## Matriz por entorno

| Área | development | test | staging | production |
| :--- | :--- | :--- | :--- | :--- |
| Identidad | `NODE_ENV=development` | `NODE_ENV=test` | `APP_ENV=staging`, `NODE_ENV=production` | `APP_ENV=production`, `NODE_ENV=production` |
| PostgreSQL | DB local/dev | DB aislada de tests | DB y credenciales dedicadas | DB productiva dedicada |
| Redis | opcional/local | aislado de tests | `USE_REDIS=true`, URL TCP dedicada | URL TCP productiva |
| Pagos | mock o sandbox | mock/sandbox | Mercado Pago `TEST-` | credenciales productivas |
| Storage | local/minio | local/minio | bucket R2 staging | bucket R2 productivo |
| Email | deshabilitado/sink | sink | deshabilitado o sink/allowlist | proveedor productivo |

Los perfiles staging de API, admin, attendee web y staff mobile están en sus respectivos `.env.staging.example`. Se validan con `npm run db:staging:validate`; staging no acepta localhost, la API productiva ni tokens Mercado Pago productivos.

## 🗄️ Backend (`identifikte-events-api`)

| Variable | Estado | Descripción |
| :--- | :--- | :--- |
| **`PORT`** | Requerido | Puerto donde levanta el proceso Node.js (ej: `3000`). |
| **`DATABASE_URL`** | Requerido | Connection string de PostgreSQL. |
| **`TEST_DATABASE_URL`** | Opcional | Connection string aislado para tests unitarios y CI (evita truncar Prod). |
| **`USE_REDIS`** | Opcional | `true` o `false`. Determina si Socket.IO y Rate Limiting se anclan a Redis. |
| **`REDIS_URL`** | Requerido si USE_REDIS=true | URL TCP de Redis (`redis://` o `rediss://`). Para Upstash en Render usar el endpoint TLS `rediss://...:6379`; no usar la URL REST `https://...`. |
| **`JWT_SECRET`** | Requerido | Secreto criptográfico fuerte (HS256) para firmar los *Access Tokens*. |
| **`JWT_REFRESH_SECRET`** | Requerido | Secreto criptográfico fuerte para firmar los *Refresh Tokens*. |
| **`SENTRY_DSN`** | Opcional | URL de Sentry para captura de errores y performance profiling. Si no se provee, la telemetría Sentry se desactiva. |
| **`PAYMENTS_ENABLED`** | Opcional, default `false` | Habilita explícitamente pagos. Si es `true`, se exigen credenciales y webhook válidos. |
| **`MERCADOPAGO_ACCESS_TOKEN`** | Requerido con pagos habilitados | Token privado para orquestar cobros. |
| **`MERCADOPAGO_WEBHOOK_URL`** | Requerido con pagos habilitados | URL pública de notificaciones de pago. |
| **`MERCADOPAGO_CURRENCY_ID`** | Opcional | Default: `ARS`. Moneda local de los checkouts. |
| **`FRONTEND_URL`** | Requerido | Host del Attendee (Ej: `https://asistentes.identifikte.com`) para armar links en los QR y emails. |
| **`SMTP_HOST`, `SMTP_PORT`** | Opcional | Configuración del Relay de correo (ej: SendGrid, Mailgun) para envío de tickets. |
| **`SMTP_USER`, `SMTP_PASS`** | Opcional | Credenciales del proveedor SMTP. |

> **Scripts Especiales:** Las variables `SUPERADMIN_EMAIL` y `SUPERADMIN_PASSWORD` solo son necesarias si estás corriendo el seed automático `npm run seed` en entornos efímeros (CI). En Prod, usa el CLI interactivo.

---

## 🖥️ Admin Dashboard (`identifikte-admin`)

Las variables en React usan el prefijo `VITE_` para ser inyectadas en tiempo de compilación.

| Variable | Estado | Descripción |
| :--- | :--- | :--- |
| **`VITE_API_URL`** | Opcional | Endpoint base donde el dashboard debe comunicarse (Default: `http://localhost:3000`). Debe ser un dominio HTTPS en producción. |

---

## 🎫 App Asistentes (`identifikte-attendee`)

| Variable | Estado | Descripción |
| :--- | :--- | :--- |
| **`VITE_API_URL`** | Opcional | Endpoint base para el consumo de la API. (Default: `http://localhost:3000`). |

---

## 📱 App Staff (`staff-mobile`)

| Variable | Estado | Descripción |
| :--- | :--- | :--- |
| **`VITE_API_URL`** | Opcional | Endpoint base de la API. Crítico para la comunicación WS (WebSockets). |

---

## 📋 Recomendaciones de Seguridad

1. **Rotación**: Rota los `JWT_*_SECRET` anualmente o ante compromiso de empleados. Al hacerlo, todas las sesiones activas expirarán forzosamente.
2. **PostgreSQL**: Asegúrate de que tu `DATABASE_URL` contenga un usuario limitado que no tenga permisos de borrar bases de datos (sólo permisos DML/DDL dentro del tenant).
3. **Sentry**: Utiliza un valor de `SENTRY_TRACES_SAMPLE_RATE` menor a `1.0` si experimentas muchísimo tráfico, para ahorrar cuota en Sentry.
