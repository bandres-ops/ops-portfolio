# Pruebas de carga de IdentifiKTe

Los escenarios están en `performance/load-test.js` y usan k6 local. Todos
rechazan URLs con apariencia de producción por defecto.

## Escenarios

`public-page`, `registration`, `checkout`, `scanner`, `dashboard`, `gps` y
`websocket`. El checkout usa la rama existente de pago manual como frontera
controlada: prueba la lógica interna de checkout sin llamar a Mercado Pago.

Perfiles progresivos: `smoke`, `small`, `medium` y `large`. Los VUs son
concurrencia, no cantidad de asistentes. La capacidad para 1.000/10.000
asistentes requiere además cargar un fixture con ese volumen y medir las
operaciones de evento correspondientes.

Ejemplo seguro contra un entorno local:

```powershell
$env:API_URL='http://127.0.0.1:5000'
k6 run --env SCENARIO=public-page --env PROFILE=small performance/load-test.js
k6 run --env SCENARIO=registration --env PROFILE=small performance/load-test.js
k6 run --env SCENARIO=checkout --env PROFILE=small performance/load-test.js
k6 run --env SCENARIO=scanner --env PROFILE=medium --env ACCESS_TOKEN='TEST_TOKEN' --env EVENT_ID='TEST_EVENT' --env VALID_QR='TEST_QR' performance/load-test.js
k6 run --env SCENARIO=dashboard --env PROFILE=small --env ACCESS_TOKEN='TEST_TOKEN' performance/load-test.js
k6 run --env SCENARIO=gps --env PROFILE=medium --env ACCESS_TOKEN='TEST_TOKEN' --env EVENT_ID='TEST_EVENT' performance/load-test.js
k6 run --env SCENARIO=websocket --env PROFILE=large --env ACCESS_TOKEN='TEST_TOKEN' --env EVENT_ID='TEST_EVENT' performance/load-test.js
```

Durante la prueba, ejecutar `node performance/collect-load-metrics.js` en
paralelo. El API ya expone CPU, RSS y contadores HTTP en `/metrics`; el
collector agrega conexiones/transacciones de PostgreSQL, actividad de queries
y estadísticas de Redis cuando se proporcionan `LOAD_TEST_DATABASE_URL` y
`LOAD_TEST_REDIS_URL` del entorno de test. Nunca usar credenciales productivas.

Cada ejecución k6 entrega p50/p95/p99 de `http_req_duration` y de las métricas
de operación, error rate y throughput. No se deben interpretar resultados de
capacidad si el API, DB, Redis o fixtures no están realmente disponibles.
