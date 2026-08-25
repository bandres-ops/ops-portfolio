# Observabilidad productiva de IdentifiKTe

## Estado comprobado en el repositorio

- **Pino/pino-http:** logging estructurado del API. Cada request tiene `correlation_id`; `X-Request-Id` y `X-Correlation-Id` se devuelven al cliente. Passwords, tokens, cookies y PII habitual se eliminan del log.
- **Sentry:** captura de errores cuando `SENTRY_DSN` está configurado. Se envía sin PII por defecto, con `environment`, `release` y `correlation_id`; URLs firmadas, headers de autenticación, bodies sensibles y emails se redactan.
- **Prometheus:** `/metrics` expone requests, errores, histogramas de latencia, runtime y estado de health. En producción está protegido por red privada o `METRICS_BEARER_TOKEN`.
- **Grafana:** el repositorio incluye provisioning y dashboards para Prometheus. Que Grafana/Prometheus estén desplegados en producción no puede determinarse solo desde el repositorio.
- **Render:** `/health/live` sirve como liveness y `/health/ready` como readiness. Render debe configurar el health check del servicio API a `/health/ready`.

## Readiness

`/health/ready` devuelve `200` únicamente cuando PostgreSQL y Redis responden correctamente; devuelve `503` si cualquiera está caído. `/health/live` solo indica que el proceso HTTP está vivo y no debe usarse para decidir si se envía tráfico.

## Alertas versionadas

Las reglas están en `observability/prometheus/alerts.yml`. Cubren 5xx sostenidos, reinicios, p95 de latencia, readiness, PostgreSQL, Redis, checkout/payment/registration, webhooks y errores no controlados. Usan ventanas de 5–10 minutos y umbrales mínimos de tráfico para evitar ruido.

El backlog exacto de workers se sigue en `email_jobs` y `export_jobs` y en sus logs estructurados; todavía no existe un scraper Prometheus de workers separado, por lo que no se presenta una métrica falsa de backlog.

## Cómo investigar un incidente

1. Consultar `/health/ready` y las series `database`, `redis` y `ready`.
2. Revisar en Render los logs alrededor del horario de la alerta y filtrar por `correlation_id`.
3. Abrir el evento de Sentry del mismo `release` y `environment`; usar el correlation ID para unirlo con Pino.
4. Para checkout/webhooks, revisar la ruta, status, bandeja durable de webhooks e intentos; no reintentar sin comprobar idempotencia.
5. Para email/export, consultar estados `pending`, `processing` y `failed`, `attempts` y errores sanitizados.
6. Comparar p95, 5xx y runtime con Grafana/Prometheus si están desplegados.

## Limitaciones conocidas

Las métricas HTTP son acumuladores en memoria del proceso y se reinician al reiniciar una instancia. En múltiples instancias, Prometheus debe recoger cada target. La disponibilidad real de Grafana, Prometheus y el alert routing depende de la configuración externa de Render y no está demostrada por el repositorio.

No se añadió Datadog ni otro sistema paralelo.
