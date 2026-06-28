# Troubleshooting (Resolución de Problemas) 🚨

Guía de supervivencia rápida para SREs y DevOps encargados de mantener IdentifiKte.

## Problema: "Database connection failed" o Error 500 en DB
**Síntoma**: La API reinicia en loop o arroja errores de Pool a PostgreSQL.
- **Causa probable**: Credenciales inválidas o la base se reinició y el pool colapsó.
- **Solución**: 
  1. Verifica que el contenedor `postgres` esté up (`docker ps`).
  2. Comprueba las variables en `.env`.
  3. Ejecuta `/health/ready` si levanta a medias. 
  4. Reinicia la API forzosamente: `docker restart identifikte-api`.

## Problema: "El Staff reporta lentitud y pantallas rojas al escanear"
**Síntoma**: Quejas en tiempo real de los operarios de puerta.
- **Causa probable 1 (Red)**: Si están devolviendo rojos intermitentes y timeout, probablemente el internet de la puerta sea pésimo.
  - **Acción Inmediata**: Pídele a un Staff que ponga su teléfono en *Modo Avión* por 5 segundos y vuelva a activar WiFi. Esto fuerza la desconexión del WebSocket sucio.
- **Causa probable 2 (Redis Adapter)**: Redis puede estar sufriendo.
  - **Acción Inmediata**: Haz `docker logs identifikte-redis`. Si ves OOM (Out of Memory), aumenta la RAM del servidor o limpia llaves viejas (`FLUSHALL`).

## Problema: "MercadoPago cobró pero el ticket no se generó"
**Síntoma**: Un asistente pagó, pero su estado quedó en *Pendiente* y no le llegó el código QR.
- **Causa probable**: El Webhook de MercadoPago no logró llegar a la API (Ej. Servidor caído al momento del callback, o Firewall bloqueó a MercadoPago).
- **Solución Manual**: 
  1. Ingresa a la cuenta de MercadoPago, busca el ID de pago.
  2. Modifica la DB manualmente u orquesta un cURL forzando el estado del ticket a `paid`.
- **Mitigación Permanente**: Revisa en Sentry si el path `/api/public/webhooks/mercadopago` reventó por una excepción de código.

## Problema: "Sentry no reporta nada"
**Síntoma**: Hubo un error de usuario pero Sentry está vacío.
- **Solución**: Verifica el sampling y el DSN. Asegúrate de que `process.env.NODE_ENV` sea `production` (Sentry puede estar deshabilitado en test) y que `SENTRY_TRACES_SAMPLE_RATE` no esté en `0.0`.

## Problema: "Build de Frontend falla en CI/CD"
**Síntoma**: GitHub Action se rompe en el job `build-frontend`.
- **Causa probable**: Se inyectó código erróneo en React (Type Error o ESLint).
- **Solución**: Baja el PR a local, entra a `identifikte-admin` y corre `npm run lint` y `npm run build` para observar los logs exactos y repararlo antes de volver a pushear.
