# Arquitectura Multi-Tenant (Multi-Organización)

IdentifiKte ha evolucionado de un modelo *Single-Tenant* a un modelo SaaS *Multi-Tenant*, lo que significa que el sistema puede alojar múltiples organizaciones completamente aisladas dentro de la misma infraestructura y base de datos.

## Principios de Diseño
1. **Aislamiento a Nivel de Base de Datos (RLS)**: En lugar de depender exclusivamente de validaciones a nivel de aplicación (ej. `WHERE organization_id = ?`), hemos implementado *Row Level Security (RLS)* en PostgreSQL. Esto garantiza que una consulta defectuosa jamás pueda filtrar datos de otra organización.
2. **Contexto de Peticiones sin Fricción**: Modificar cada punto del código para inyectar explícitamente un `organization_id` habría sido propenso a errores. Utilizamos `AsyncLocalStorage` nativo de Node.js para propagar un *Tenant Context* durante el ciclo de vida de la petición HTTP o WebSocket.
3. **Interceptación del Pool de Conexiones**: El pool de conexiones de Postgres fue encapsulado. Cada vez que se obtiene un cliente con `pool.connect()`, se extrae el contexto de la petición y se ejecutan variables de sesión seguras (`SET SESSION app.current_org_id = ?`), las cuales son automáticamente evaluadas por RLS.
4. **Bypass del Superadmin**: El rol `superadmin` está diseñado para la administración global y opera completamente exento de las reglas de RLS mediante la variable de sesión `app.is_superadmin = '1'`.

## Jerarquía de Entidades
La nueva entidad raíz es **Organization**.
- Cada **User** (excepto superadmins si se requiere globalidad) pertenece a una Organization.
- Cada **Event** pertenece a una Organization.
- El resto de entidades (Registrations, Staff, Scans, Locations) heredan el aislamiento por medio de su pertenencia a un Event, que a su vez se correlaciona con la Organization.

## Flujo de Autenticación
1. **Login**: El flujo de login es de carácter "global" y funciona con `bypassRLS` para poder validar el email ingresado a lo largo de toda la base de datos (pues el usuario aún no está identificado y no conocemos a qué organización pertenece).
2. **JWT**: Una vez autenticado, el `organizationId` del usuario se incluye permanentemente en el payload del JSON Web Token (JWT).
3. **Middleware**: El middleware `requireAuth` en `auth.js` verifica el token y usa el `organizationId` del JWT para abrir el contexto usando `tenantStore.run()`.
4. **Queries**: Desde ese punto, cualquier `db.query` ejecutado por los controladores actuará exclusivamente sobre la organización del usuario sin necesidad de añadir explícitamente `organization_id` en las sentencias SQL.

## Consideraciones de Desarrollo
- Al crear **nuevas tablas** en la base de datos, siempre deben incluir la columna `organization_id`.
- Se debe habilitar `ENABLE ROW LEVEL SECURITY` en la nueva tabla.
- Se debe añadir la política estándar de aislamiento:
  ```sql
  CREATE POLICY tenant_isolation_mitabla ON mi_tabla
    USING (
      current_setting('app.is_superadmin', TRUE) = '1' 
      OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
    );
  ```
- Para operaciones background o scripts sueltos que requieran acceso global (ej. migraciones, cronjobs), asegúrate de envolver la lógica en `runWithTenantContext({ bypassRLS: true }, () => { ... })`.
