# Observabilidad

El backend `identifikte-events-api` expone observabilidad sin cambiar la arquitectura actual.

## Endpoints

- `GET /health` devuelve un resumen general.
- `GET /health/live` valida que el proceso siga vivo.
- `GET /health/ready` valida que la API y la base de datos estén listas.
- `GET /metrics` expone métricas en formato Prometheus.

## Métricas

Se publican estas series principales:

- `identifikte_http_requests_total`
- `identifikte_http_request_duration_seconds`
- `identifikte_http_errors_total`
- `identifikte_application_errors_total`
- `identifikte_process_errors_total`
- `identifikte_health_check_status`
- `identifikte_process_resident_memory_bytes`
- `identifikte_process_heap_used_bytes`
- `identifikte_process_heap_total_bytes`
- `identifikte_process_cpu_usage_ratio`
- `identifikte_service_uptime_seconds`

## Prometheus

Ejemplo de `scrape_config`:

```yaml
scrape_configs:
  - job_name: identifikte-events-api
    metrics_path: /metrics
    scrape_interval: 15s
    static_configs:
      - targets:
          - api:3000
```

## Grafana

El repositorio incluye provisioning de ejemplo en `observability/grafana/provisioning` y un dashboard base en `observability/grafana/dashboards`.

## Alertas

Las reglas básicas viven en `observability/prometheus/alerts.yml` y cubren:

- error rate alto
- p95 de latencia alto
- uso de memoria alto
- uso de CPU alto
- readiness caído

## Operación

- Usa `GET /health/ready` para readiness probes.
- Usa `GET /health/live` para liveness probes.
- Grafana puede leer las métricas directamente desde Prometheus sin tocar el código de negocio.
