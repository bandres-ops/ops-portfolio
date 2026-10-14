# Cola de emails resiliente

La API persiste los emails críticos en PostgreSQL para evitar pérdidas cuando el proceso HTTP se cae, se reinicia o el SMTP falla temporalmente.

## Alcance

Se encolan dos tipos de email:

- QR de registraciones confirmadas
- Recuperación de contraseña

Los envíos ya no dependen de `fire and forget` en memoria. En su lugar:

1. El controlador inserta un registro en `email_jobs` dentro de la transacción de negocio.
2. Un worker separado toma los trabajos pendientes.
3. Si el envío falla, el trabajo vuelve a quedar en cola con `exponential backoff`.

## Tabla `email_jobs`

Campos principales:

- `job_type`: `registration_qr` o `password_reset`
- `recipient_email`: destinatario del correo
- `payload`: snapshot JSON con los datos necesarios para reconstruir el mensaje
- `status`: `pending`, `processing`, `sent` o `failed`
- `attempts`: contador de intentos consumidos
- `available_at`: momento en el que el trabajo puede volver a procesarse
- `locked_at` y `locked_by`: trazabilidad del worker que tomó el trabajo
- `last_error` y `last_error_code`: diagnostico del ultimo fallo

## Reintentos

El worker aplica backoff exponencial por intento:

- intento 1: 1 minuto
- intento 2: 2 minutos
- intento 3: 4 minutos
- intento 4: 8 minutos
- y asi sucesivamente hasta un maximo de 1 hora

El maximo de intentos por defecto es 5.

## Worker embebido en la API

Arranque:

```bash
npm run start
```

La API solo inicia el servidor; cualquier migración pendiente se aplica como
paso separado mediante `npm run db:migrate`.

El worker usa el mismo `DATABASE_URL` y la misma configuracion SMTP que la API. Puede ejecutarse como proceso independiente, contenedor separado o servicio del sistema.

Variables opcionales del worker:

- `EMAIL_WORKER_ID`: identificador legible en logs
- `EMAIL_WORKER_POLL_INTERVAL_MS`: intervalo de espera cuando no hay jobs listos
- `EMAIL_WORKER_BATCH_SIZE`: cantidad maxima de trabajos por ciclo
- `EMAIL_WORKER_VISIBILITY_TIMEOUT_MS`: ventana para recuperar trabajos trabados en `processing`
- `RUN_EMAIL_WORKER`: `true` por defecto; usar `false` para desactivarlo en local/test.

## Operacion

- Si la API se reinicia despues de encolar un email, el trabajo sigue persistido.
- Si el worker cae mientras procesa un trabajo, ese trabajo puede ser reclamado de nuevo cuando venza la visibilidad.
- Si SMTP no esta disponible, el trabajo quedara en retry hasta agotar reintentos o hasta que el servicio vuelva.

## Archivos relacionados

- [`identifikte-events-api/db/migrations/0007_email_jobs/up.sql`](../identifikte-events-api/db/migrations/0007_email_jobs/up.sql)
- [`identifikte-events-api/src/workers/emailWorker.js`](../identifikte-events-api/src/workers/emailWorker.js)
- [`identifikte-events-api/src/services/emailJobQueue.js`](../identifikte-events-api/src/services/emailJobQueue.js)
