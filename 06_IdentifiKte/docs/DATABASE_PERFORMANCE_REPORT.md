# Database Performance Report
**IdentifiKte SaaS Multi-Tenant**

## Introducción
Este documento detalla la auditoría final de las consultas PostgreSQL (vía `pg`) dentro de los middlewares, controladores y servicios de IdentifiKte. El objetivo principal ha sido localizar cuellos de botella teóricos que degradarían el rendimiento a gran escala (miles de organizaciones y millones de registros) y aplicar mitigaciones exactas en la migración `0022_saas_performance_tuning`.

## Decisiones Arquitectónicas por Área

### 1. Resolución de Tenants (Middleware `domainTenantResolver`)
**Consulta:** `SELECT id FROM organizations WHERE custom_domain = $1 OR slug = $1 LIMIT 1`
- **Problema Detectado:** Búsqueda continua de subdominios sin índices B-Tree en `custom_domain` ni `slug`. Esto obligaría a PostgreSQL a hacer un *Sequential Scan* en todas las peticiones públicas HTTP.
- **Acción:** `CREATE UNIQUE INDEX idx_organizations_custom_domain` y `idx_organizations_slug`.
- **Justificación:** Se escogió `UNIQUE` porque ningún dominio o slug puede pertenecer a dos organizaciones distintas por regla de negocio. Esto garantiza un tiempo de búsqueda `O(log N)` y previene colisiones a nivel motor.

### 2. Tablas Transaccionales de Alto Volumen
Las tablas con mayor expectativa de crecimiento (Volume Growth) son `registrations_base` y `audit_logs`.

**Consulta de Límites (checkLimits.js):** `SELECT COUNT(*) FROM registrations_base WHERE organization_id = $1`
- **Problema Detectado:** Aunque la tabla `registrations_base` tiene índices `(event_id, created_at)` para paginación por evento, carecía de un índice de primer nivel sobre `organization_id`. Al contar cuotas del SaaS, la BD ejecutaría un escaneo masivo.
- **Acción:** `CREATE INDEX idx_registrations_base_org_id ON registrations_base(organization_id)`.
- **Justificación:** Un simple índice B-Tree es ideal para agregaciones `COUNT(*)` por el campo particionador (el Tenant ID). Lo mismo se aplicó para `events_base`.

### 3. Filtros Compuestos en Dashboards (SuperAdmin & Billing)
**Consulta de Dashboards:** `SELECT * FROM audit_logs WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 50`
- **Problema Detectado:** Filtrar por `organization_id` y luego ordenar por `created_at` obliga a Postgres a crear un nodo `Sort` en memoria RAM durante el plan de ejecución (`EXPLAIN ANALYZE`).
- **Acción:** `CREATE INDEX idx_audit_logs_org_created_at ON audit_logs(organization_id, created_at DESC)`.
- **Justificación:** Al incrustar el sentido de ordenamiento `DESC` dentro del índice B-Tree, PostgreSQL extrae las filas ya ordenadas sin usar memoria adicional. Esto se replicó en `email_logs`, `invoices` y `payments`.

### 4. Consultas con Filtros de Estado Constante
**Consulta (checkLimits.js):** `SELECT COUNT(*) FROM staff WHERE organization_id = $1 AND status = 'active'`
- **Problema Detectado:** El estatus inactivo o baneado distorsiona el conteo de límites de uso del SaaS.
- **Acción:** `CREATE INDEX idx_staff_org_status_active ON staff(organization_id) WHERE status = 'active'`.
- **Justificación:** Se optó por un **Índice Parcial** (`WHERE status = 'active'`). Esto excluye completamente del árbol binario a todo el staff inactivo o eliminado. El índice ocupará menos disco, se actualizará más rápido y acelerará la consulta exponencialmente.

### 5. Índices de Búsqueda (Admin Search)
**Consulta:** Búsquedas por nombre, email, DNI usando `ILIKE %search%`.
- **Decisión de Omitir:** El archivo `0010_search_indexes` ya implementa la extensión `pg_trgm` con índices `GIN (full_name gin_trgm_ops)`. Esta solución es la óptima de PostgreSQL para *fuzzy matching*, por lo que **no se añadieron nuevos índices** para este flujo. Todo funciona según el estándar.

## Conclusión
La base de datos cuenta ahora con la estructura óptima para soportar una topología *Shared-Database, Isolated-Schema* gracias al Row Level Security, respaldado por índices que mitigan los Sequential Scans en la verificación de límites multicliente.
