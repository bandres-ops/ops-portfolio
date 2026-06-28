# Load Testing con k6 🚀

El proyecto incorpora una suite completa de pruebas de rendimiento escrita para **k6** de Grafana.
Se divide en diferentes *flujos críticos de negocio* y permite someter el sistema a distintos *escenarios de carga*.

## Estructura

- `performance/config.js`: Define métricas de aceptación (p95 < 500ms, fallos < 1%) y los 5 perfiles de carga (smoke, load, stress, spike, soak).
- `performance/utils.js`: Helpers comunes (HTTP Headers, lógica de login repetitiva).
- `performance/flows/`: 
  - `auth.js`: Rotación de JWT, Login.
  - `admin.js`: Paginación y reportes de dashboard pesados.
  - `attendee.js`: Flujo más importante de Venta Pública (Altísima concurrencia).
  - `staff.js`: Disparo simultáneo de múltiples escaneos QR físicos.

## Ejecución Local

1. Asegúrate de tener k6 instalado:
   - Mac: `brew install k6`
   - Linux: `sudo apt-get install k6`
   - Windows: `winget install k6`

2. Asegúrate de tener la API corriendo localmente (`npm run dev` o vía Docker).

3. Ejecuta un Smoke Test (1 virtual user, para validar que el script no esté roto):
   ```bash
   k6 run performance/flows/attendee.js -e SCENARIO=smoke
   ```

4. Para simular un Spike (pico de ventas masivas que estresará PostgreSQL y el Node Event Loop):
   ```bash
   k6 run performance/flows/attendee.js -e SCENARIO=spike
   ```

> [!CAUTION]
> **NUNCA apuntes un Spike, Stress o Soak Test a Producción.** Esto degradará el servicio para clientes reales o disparará alarmas de AWS/Cloudflare considerándolo un ataque DDoS.

## Interpretación de Resultados

Cuando k6 termina, imprimirá un reporte. Presta atención a estas métricas:
- `http_req_duration`: Verás la media, el p95 y p99. Queremos `p95 < 500ms`.
- `http_req_failed`: Si esto supera 1%, hubo un cuello de botella grave (ej. el pool de base de datos colapsó y devolvió errores 500 o Redis aplicó Rate Limiting).
- `http_reqs`: Cantidad total de peticiones logradas, que se traduce en *Throughput*.
