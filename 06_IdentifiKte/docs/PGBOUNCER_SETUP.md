# PGBOUNCER_SETUP.md — Guía de Infraestructura PgBouncer para IdentifiKte

## Índice

1. [¿Qué es PgBouncer y para qué lo necesitamos?](#1-qué-es-pgbouncer-y-para-qué-lo-necesitamos)
2. [Arquitectura del sistema](#2-arquitectura-del-sistema)
3. [Restricción crítica: pool_mode = session](#3-restricción-crítica-pool_mode--session)
4. [Archivos creados](#4-archivos-creados)
5. [Cómo activar PgBouncer en local](#5-cómo-activar-pgbouncer-en-local)
6. [Cómo activar PgBouncer en producción](#6-cómo-activar-pgbouncer-en-producción)
7. [Variables de entorno](#7-variables-de-entorno)
8. [Monitoreo y comandos de administración](#8-monitoreo-y-comandos-de-administración)
9. [Tuning de parámetros](#9-tuning-de-parámetros)
10. [Checklist antes de activar en producción](#10-checklist-antes-de-activar-en-producción)
11. [Preguntas frecuentes](#11-preguntas-frecuentes)

---

## 1. ¿Qué es PgBouncer y para qué lo necesitamos?

PostgreSQL crea un proceso del sistema operativo (OS process) por cada conexión cliente. En una arquitectura SaaS con múltiples réplicas de API o picos de tráfico, esto puede provocar:

- **Saturación de conexiones:** PostgreSQL tiene `max_connections = 100` por defecto. Con 4 pods de API y un pool de 25 conexiones cada uno, ya se llega al límite.
- **Overhead de OS:** Cada nueva conexión demora ~5ms en establecerse (TCP + TLS + autenticación).
- **Fragilidad ante picos:** Un pico de usuarios puede abrir cientos de conexiones simultáneas antes de que PostgreSQL las rechace con `FATAL: sorry, too many clients already`.

**PgBouncer** actúa como un proxy ligero entre la aplicación y PostgreSQL. Mantiene un pool reducido de conexiones reales a PostgreSQL y las comparte entre todos los clientes.

```
[API Pod 1] ─┐
[API Pod 2] ─┤──→ [PgBouncer :5432] ──→ [PostgreSQL :5432]
[API Pod 3] ─┤     400 clientes max      50 conexiones reales
[API Pod N] ─┘
```

**Beneficios esperados para IdentifiKte:**
| Métrica | Sin PgBouncer | Con PgBouncer |
|---|---|---|
| Conexiones reales a PG | `replicas × pool_size` (unbounded) | `default_pool_size = 50` |
| Tiempo de conexión nueva | ~5ms | ~0.1ms (reutilización) |
| Saturación bajo pico | Posible `too many clients` | Buffer via `reserve_pool_size` |
| Overhead de OS en PG | Alto | Mínimo |

---

## 2. Arquitectura del sistema

```
Internet
   │
   ▼
[Nginx / Load Balancer]
   │
   ├──→ [API Replica 1] ─┐
   ├──→ [API Replica 2] ─┤
   └──→ [API Replica N] ─┴──→ [PgBouncer :5432] ──→ [PostgreSQL :5432]
                                     │
                         [Prometheus Exporter]
                                     │
                               [Grafana / Alerts]
```

### Cómo funciona el flujo de una request

1. El cliente HTTP llega a una réplica de la API.
2. La API solicita una conexión al pool de `pg-node` (Pool Node.js local).
3. El pool de `pg-node` abre una conexión TCP a PgBouncer (no a PostgreSQL).
4. PgBouncer asigna una conexión real de PostgreSQL del pool interno.
5. La query se ejecuta en PostgreSQL.
6. Al hacer `client.release()`, la conexión vuelve al pool de PgBouncer.

---

## 3. Restricción crítica: `pool_mode = session`

> [!CAUTION]
> **NUNCA cambiar `pool_mode` a `transaction` o `statement` en IdentifiKte.**

IdentifiKte usa `SET SESSION` para implementar Row Level Security multi-tenant:

```js
// database.js — ejecutado en cada pool.connect()
await client.query(`SET SESSION app.current_org_id = '${context.organizationId}'`);
await client.query(`SET SESSION app.is_superadmin = '0'`);
```

Estas variables (`app.current_org_id`, `app.is_superadmin`) son variables de sesión de PostgreSQL. Persisten para toda la vida de la conexión al servidor.

En **transaction mode**, PgBouncer asigna una conexión diferente a cada transacción. Si la transacción que hizo `SET SESSION` termina, la siguiente puede recibir otra conexión donde esas variables **no están configuradas**, causando que la consulta se ejecute sin el filtro de tenant. Esto rompe el aislamiento de datos entre organizaciones.

En **session mode**, PgBouncer mantiene la misma conexión real asignada a un cliente durante toda su sesión lógica. Las variables de sesión se preservan correctamente.

### ¿Cuándo podría usarse transaction mode?

Solo si se elimina completamente el uso de `SET SESSION` y se reemplaza por otro mecanismo (e.g., pasar el `organization_id` como parámetro a funciones PostgreSQL, o usar `SET LOCAL` dentro de transacciones explícitas). Esto sería una refactorización mayor del sistema de tenancy.

---

## 4. Archivos creados

```
06_IdentifiKte/
├── docker-compose.pgbouncer.yml    ← Overlay Docker Compose (NO modifica prod)
├── docs/
│   └── PGBOUNCER_SETUP.md          ← Este documento
└── infra/
    └── pgbouncer/
        ├── pgbouncer.ini           ← Configuración de PgBouncer (template)
        ├── userlist.txt            ← Credenciales de usuarios (template)
        └── entrypoint.sh           ← Script que renderiza los templates con env vars
```

### `docker-compose.pgbouncer.yml`

Overlay de Docker Compose que:
- Agrega el servicio `pgbouncer` (imagen `edoburu/pgbouncer:1.23.1`)
- Override la `DATABASE_URL` del servicio `api` para apuntar a PgBouncer
- Define health check que verifica conectividad con la consola de admin
- Expone el puerto `5433` en el host para debugging local

### `infra/pgbouncer/pgbouncer.ini`

Configuración principal de PgBouncer (servida como template para `envsubst`):
- `pool_mode = session` (requerido por RLS)
- `max_client_conn = 400`
- `default_pool_size = 50`
- `reserve_pool_size = 10`
- `auth_type = scram-sha-256`

### `infra/pgbouncer/userlist.txt`

Template de credenciales renderizado en runtime por el entrypoint. **No contiene contraseñas reales.**

### `infra/pgbouncer/entrypoint.sh`

Script que usa `envsubst` para inyectar variables de entorno en los templates antes de iniciar PgBouncer. Evita que las contraseñas estén hardcodeadas en el repositorio.

---

## 5. Cómo activar PgBouncer en local

### Prerrequisitos

- Docker y Docker Compose v2 instalados.
- El archivo `.env` en la raíz del proyecto con las variables requeridas.

### Paso 1: Agregar variables de entorno al `.env`

```bash
# PgBouncer (add to your .env)
PGBOUNCER_ADMIN_PASSWORD=un_password_seguro_local
PGBOUNCER_STATS_PASSWORD=otro_password_seguro_local
```

### Paso 2: Levantar el stack con el overlay

```bash
# Desde la raíz del proyecto
docker compose \
  -f docker-compose.yml \
  -f docker-compose.pgbouncer.yml \
  up -d
```

### Paso 3: Verificar que PgBouncer está corriendo

```bash
# Ver los logs de PgBouncer
docker compose -f docker-compose.yml -f docker-compose.pgbouncer.yml logs pgbouncer

# Verificar la conectividad: la API debe responder normalmente
curl http://localhost:5000/health/liveness
```

### Paso 4: Conectar a la consola de administración de PgBouncer

```bash
PGPASSWORD=un_password_seguro_local \
  psql -h localhost -p 5433 -U pgbouncer_admin pgbouncer

# Comandos útiles en la consola:
SHOW POOLS;      -- Estado del pool
SHOW CLIENTS;    -- Clientes conectados
SHOW SERVERS;    -- Conexiones reales a PostgreSQL
SHOW STATS;      -- Estadísticas de uso
SHOW VERSION;    -- Versión de PgBouncer
```

---

## 6. Cómo activar PgBouncer en producción

> [!WARNING]
> Completar el **Checklist de sección 10** antes de aplicar en producción.

### Opción A: Docker Compose en servidor único

```bash
docker compose \
  -f docker-compose.yml \
  -f docker-compose.prod.yml \
  -f docker-compose.pgbouncer.yml \
  up -d pgbouncer

# Verificar que PgBouncer está healthy antes de redeploy de la API
docker compose ps pgbouncer

# Redeploy la API para que use la nueva DATABASE_URL
docker compose \
  -f docker-compose.yml \
  -f docker-compose.prod.yml \
  -f docker-compose.pgbouncer.yml \
  up -d api
```

### Opción B: Migración sin downtime (Rolling)

1. Levantar PgBouncer sin reiniciar la API.
2. Verificar que PgBouncer puede conectarse a PostgreSQL (`SHOW SERVERS`).
3. Actualizar la `DATABASE_URL` de la API en el servicio de secrets.
4. Reiniciar las réplicas de la API de a una (rolling restart).
5. Monitorear errores en los logs durante el proceso.

### Rollback

Si la API experimenta errores de conexión:

```bash
# Revertir DATABASE_URL a apuntar directamente a PostgreSQL
# Reiniciar la API sin el overlay de PgBouncer
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d api
```

---

## 7. Variables de entorno

| Variable | Descripción | Valor por defecto | Requerida |
|---|---|---|---|
| `DB_USER` | Usuario de PostgreSQL | `postgres` | Sí (ya existía) |
| `DB_PASSWORD` | Contraseña de PostgreSQL | `postgres` | Sí (ya existía) |
| `DB_NAME` | Nombre de la base de datos | `identifikte` | Sí (ya existía) |
| `PGBOUNCER_ADMIN_PASSWORD` | Contraseña del usuario admin de PgBouncer | — | **Sí (nueva)** |
| `PGBOUNCER_STATS_PASSWORD` | Contraseña del usuario stats (monitoreo) | Igual a ADMIN | No (nueva) |

> [!NOTE]
> La `DATABASE_URL` de la API **no requiere cambio manual** en el `.env`. El overlay `docker-compose.pgbouncer.yml` la sobreescribe automáticamente mediante el override del servicio `api`.

---

## 8. Monitoreo y comandos de administración

### Conectar a la consola de PgBouncer

```bash
# Local (puerto 5433 expuesto en docker-compose.pgbouncer.yml)
PGPASSWORD=$PGBOUNCER_ADMIN_PASSWORD \
  psql -h localhost -p 5433 -U pgbouncer_admin pgbouncer

# Dentro de Docker Compose network (puerto 5432 interno)
docker exec -it <pgbouncer_container> \
  psql -U pgbouncer_admin pgbouncer
```

### Comandos esenciales

```sql
-- Estado general del pool
SHOW POOLS;

-- Conexiones de clientes activas
SHOW CLIENTS;

-- Conexiones reales a PostgreSQL
SHOW SERVERS;

-- Estadísticas de rendimiento (req/s, latencia, etc.)
SHOW STATS;

-- Estadísticas por base de datos
SHOW DATABASES;

-- Pausar el pool (para mantenimiento de PG sin reiniciar la app)
PAUSE identifikte;

-- Reanudar el pool
RESUME identifikte;

-- Forzar reconexión de todos los servidores
RECONNECT identifikte;

-- Recargar configuración sin reiniciar
RELOAD;
```

### Métricas de SHOW POOLS a observar

| Columna | Descripción | Alerta si... |
|---|---|---|
| `cl_active` | Clientes activos con query en curso | Cercano a `max_client_conn` |
| `cl_waiting` | Clientes esperando una conexión del pool | > 0 sostenido |
| `sv_active` | Conexiones reales a PG con query activa | — |
| `sv_idle` | Conexiones reales a PG disponibles | Debería ser > 0 |
| `sv_login` | Conexiones que se están estableciendo | Picos frecuentes = problema |
| `maxwait` | Tiempo máximo de espera en cola (s) | > 1s = pool saturado |

---

## 9. Tuning de parámetros

Los parámetros configurables en `infra/pgbouncer/pgbouncer.ini`:

### `default_pool_size`

```ini
default_pool_size = 50  ; Actual
```

Relación con PostgreSQL:
```
PG max_connections = 100 (default)
PgBouncer default_pool_size = 50
Direct admin connections reserved = ~5
Migration script connections = ~5
Total = 60  ← seguro bajo el límite de 100
```

Para aumentar el throughput, primero aumentar `max_connections` en `postgresql.conf` y luego ajustar `default_pool_size`.

### `max_client_conn`

```ini
max_client_conn = 400  ; Actual
```

Este es el número de conexiones simultáneas de la aplicación que PgBouncer acepta. Con 4 pods de API y un pool de 25 conexiones node.js cada uno, serían 100 conexiones. `400` deja amplio margen de crecimiento.

### `server_idle_timeout`

```ini
server_idle_timeout = 600  ; 10 minutos
```

Cierra conexiones ociosas a PostgreSQL. Evita que PG mantenga conexiones abiertas indefinidamente. Ajustar si los eventos duran horas y hay pocos usuarios entre ráfagas.

---

## 10. Checklist antes de activar en producción

- [ ] **Generar contraseñas seguras** para `PGBOUNCER_ADMIN_PASSWORD` y `PGBOUNCER_STATS_PASSWORD` con `openssl rand -base64 32`.
- [ ] **Configurar secretos** en el servicio de gestión de secretos (AWS Secrets Manager, Vault, etc.). No commitear en `.env` del servidor.
- [ ] **Verificar `pool_mode = session`** en `pgbouncer.ini`. No cambiar a `transaction`.
- [ ] **Probar localmente** con el overlay siguiendo la sección 5.
- [ ] **Ejecutar la migración `0023`** (`node scripts/migrate.js`) para que la constraint de `revoked_reason` esté actualizada.
- [ ] **Verificar `SHOW POOLS`** después del deploy para confirmar que `sv_idle > 0` y `cl_waiting = 0`.
- [ ] **Configurar alertas** en el sistema de monitoreo para `maxwait > 1s` y `cl_waiting > 0`.
- [ ] **Documentar el rollback** en el runbook del equipo de infraestructura.
- [ ] **No exponer el puerto 5433** (consola de PgBouncer) en producción. Usar solo dentro de la red privada Docker/VPC.

---

## 11. Preguntas frecuentes

### ¿Por qué no usar transaction pooling para mayor eficiencia?

La app usa `SET SESSION app.current_org_id` para RLS. En transaction mode, cada transacción podría recibir una conexión diferente sin esas variables configuradas, lo que rompería el aislamiento de tenants. Ver sección 3 para más detalle.

### ¿Debo cambiar el código de la API?

**No.** El overlay sobreescribe `DATABASE_URL` para apuntar a PgBouncer. La app (`pg-node`) no detecta ni distingue si el servidor al que se conecta es PgBouncer o PostgreSQL directamente. La interfaz es idéntica.

### ¿Qué pasa si PgBouncer se cae?

La API perderá todas las conexiones de base de datos. Para alta disponibilidad en producción, se recomienda:
1. Desplegar PgBouncer en un servicio separado con `restart: always`.
2. Configurar un health check en el load balancer que verifique PgBouncer.
3. Considerar dos instancias de PgBouncer con un balanceador (HAProxy).

### ¿Puedo usar PgBouncer con las migraciones?

Sí, pero el script `migrate.js` debe conectarse **directamente a PostgreSQL** (no a PgBouncer) para evitar problemas con timeouts durante migraciones largas. Usar la `DATABASE_URL` original que apunta al servicio `db`.

### ¿Qué imagen de PgBouncer se usa?

`edoburu/pgbouncer:1.23.1` — imagen oficial mantenida activamente, basada en Alpine, con soporte para SCRAM-SHA-256 y configuración vía variables de entorno.

---

*Generado como parte de la preparación para Release Candidate de IdentifiKte SaaS.*
