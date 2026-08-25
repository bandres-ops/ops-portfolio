# Configuración de Observabilidad (Prometheus + Grafana)

Este documento detalla la configuración del stack de observabilidad añadido al entorno de producción, habilitando el monitoreo completo de la infraestructura y contenedores.

> HISTÓRICO: este archivo describe observabilidad sobre VPS/Compose retirada. No implica que Prometheus/Grafana estén desplegados en producción actual. Consultar `docs/production-observability.md` para la referencia vigente.

## Arquitectura del Stack

El stack de monitoreo está compuesto por los siguientes contenedores añadidos en `docker-compose.prod.yml`:
- **Prometheus:** Servidor de series temporales que recolecta (hace *scrape*) las métricas y evalúa reglas de alerta.
- **Grafana:** Herramienta de visualización (Dashboard) que extrae datos de Prometheus.
- **Node Exporter:** Agente instalado a nivel contenedor que expone métricas de hardware del VPS (CPU, RAM, Disco, Red).
- **cAdvisor:** Agente oficial de Google que expone las métricas de consumo de recursos aisladas por contenedor Docker (uso de RAM y CPU de Node.js, Redis, PostgreSQL).

## Cómo Acceder
1. **Grafana:** Se expone en el puerto `3001` de la máquina.
   * *Usuario:* `admin`
   * *Contraseña:* Definida en la variable de entorno `GRAFANA_PASSWORD` (Por defecto `admin`, se pedirá cambiar al primer inicio).
2. **Prometheus:** Expuesto en el puerto `9090` de la máquina (Uso interno/debug).

*Nota de Seguridad:* Es altamente recomendable bloquear los puertos 3001 y 9090 desde el firewall (UFW) para el público general, permitiendo el acceso únicamente a través de un túnel SSH, VPN de la empresa o IPs en lista blanca.

## Dashboards Disponibles
Al iniciar Grafana, encontrarás un Dashboard pre-aprovisionado llamado **"IdentifiKte Production Overview"**. Este tablero incluye:
* **Host CPU Usage:** Porcentaje de uso global del procesador del servidor.
* **Host Memory Usage (%):** Porcentaje de memoria RAM global consumida.
* **Root Disk Usage (%):** Fundamental para evitar que el llenado del disco corrompa la base de datos PostgreSQL.
* **Containers Memory/CPU Usage:** Paneles en serie de tiempo que dividen el consumo por cada contenedor (API, DB, Redis), permitiendo detectar si Node.js tiene una fuga de memoria (Memory Leak) o si Redis alcanzó su límite.

## Reglas de Alerta Críticas
Se han configurado 5 reglas maestras dentro de `infra/observability/prometheus/alert.rules`. Estas reglas se disparan si:
1. **PostgreSQL_Down:** El contenedor de la base de datos deja de emitir métricas por 1 minuto.
2. **Redis_Down:** El caché colapsa o es apagado.
3. **High_CPU_Usage:** El CPU del servidor supera el 85% durante 5 minutos constantes.
4. **High_Memory_Usage:** La RAM del servidor supera el 90%.
5. **High_Disk_Usage:** (Severidad Crítica) El disco del servidor supera el 90%.

Si alguna de estas alertas pasa a estado `FIRING` (visible en Grafana y Prometheus), el equipo SRE debe iniciar el protocolo de contingencia o escalar el hardware (Scale Up).

## Modificación y Mantenimiento
Toda la configuración sigue la filosofía de "Infraestructura como Código" (IaC).
- Si necesitas agregar un nuevo *target* (ej. un servidor de base de datos externo), modifícalo en `infra/observability/prometheus/prometheus.yml`.
- Si necesitas nuevas alertas, agrégalas a `alert.rules`.
- Para aplicar los cambios, ejecuta:
  ```bash
  docker-compose -f docker-compose.prod.yml restart prometheus
  ```
