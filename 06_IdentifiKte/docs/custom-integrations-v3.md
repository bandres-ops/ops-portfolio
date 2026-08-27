# Custom Integrations V3 — Connector Framework Core

## Alcance

La Parte 1 incorpora el marco base para conectores organizacionales. No incorpora proveedores productivos, OAuth, credenciales, sincronización, workers, reintentos ni ejecución de código externo. El registry de producción queda vacío hasta que exista un adaptador revisado y una fuente real.

## Modelo

`organization_connector_installations` es la instalación canónica y está ligada a una organización. Guarda únicamente `connector_key`, versión, nombre, estado y configuración no sensible. La configuración se valida en el registry de código, rechaza campos desconocidos según cada definición y tiene un límite de tamaño. Nunca contiene secretos, tokens ni código ejecutable.

Se permiten múltiples instalaciones del mismo conector. Los estados son `PENDING_CONFIGURATION`, `CONNECTED`, `DEGRADED`, `ERROR`, `DISCONNECTED` y `DISABLED`; la Parte 1 solo crea instalaciones en estado pendiente porque todavía no hay proveedores ni flujo de autenticación.

## Registry y capacidades

Las definiciones son code-owned y pueden declarar versión, tipo de autenticación, capacidades y validador estricto. La base de datos solo referencia una definición existente. Las capacidades son un catálogo cerrado; el cliente no puede inventar proveedores, capabilities ni adapters.

## API y UI

La API organizacional expone definiciones e instalaciones, además de operaciones seguras de actualización, habilitación y deshabilitación. No existe endpoint de ejecución ni de eliminación destructiva. La UI vive en Workspace → Integraciones → Conectores; si no hay definiciones reales muestra un estado vacío y permite solicitar una integración sin enviar credenciales.

## Seguridad

El acceso usa `CUSTOM_INTEGRATIONS`, el mismo RBAC organizacional y el contexto tenant/RLS existente. Las solicitudes tienen rate limit centralizado. Las instalaciones se conservan ante downgrade; las operaciones futuras deberán volver a comprobar entitlement y organización activa. No se exponen errores técnicos, stacks ni secretos.

## Próximas partes

Las credenciales de la Parte 2 usan `connector_credentials` y AES-256-GCM con envelope versionado, clave dedicada de entorno y AAD formada por organización, instalación y estrategia. La UI recibe únicamente metadata segura. OAuth state es aleatorio, de un solo uso, con TTL corto, ligado a organización/instalación/actor/provider y PKCE S256; las URLs OAuth solo pueden venir de una definición backend HTTPS.

La clave `CONNECTOR_CREDENTIALS_ENCRYPTION_KEY` es un secreto del servidor de exactamente 32 bytes (hex de 64 caracteres o Base64 equivalente); no existe fallback productivo. `CONNECTOR_CREDENTIALS_KEY_VERSION` acompaña al envelope para una futura rotación controlada. Si la clave maestra se pierde, las credenciales no pueden recuperarse y será necesario reconectar.

Una parte posterior puede agregar un proveedor concreto con adapter validado, health checks, ejecución y UI específica. Cada provider debe justificar sus capacidades, permisos, retención y límites antes de registrarse. El refresh distribuido, ejecución, retries y sincronización quedan para la Parte 3.
## Connector execution and sync engine

Connector executions are durable records in `connector_executions`, claimed by the existing database worker pattern (`FOR UPDATE SKIP LOCKED`). The queue is at-least-once: a provider adapter must be idempotent, and the platform never claims exactly-once delivery to an external system.

The Workspace Integraciones surface is organized into separate Webhooks, API Keys, and Conectores sections. Conectores uses the controlled backend registry as its only source of available providers. With the current empty registry it shows a truthful empty state and a real `Solicitar integración` flow backed by `organization_integration_requests`; submitting a request never creates an installation or asks for credentials. When a reviewed provider is registered later, the same UI can list its persisted installations and expose only the actions supported by their actual lifecycle.

Executions are created only for a code-owned connector operation. Inputs are validated and bounded before enqueueing; credentials, arbitrary URLs, HTTP methods, and provider payloads are never accepted from the client. The idempotency key is unique and retries keep the same execution ID. Attempt diagnostics are stored separately in `connector_execution_attempts` with redacted, bounded metadata.

The lifecycle is `PENDING → RUNNING → SUCCEEDED`, or `RUNNING → RETRYING → RUNNING`, ending in `FAILED`, `DEAD`, or `CANCELLED`. Backoff and bounded jitter are centralized. Worker leases recover abandoned `RUNNING` records after a restart. Before every provider call, the worker revalidates organization status, `CUSTOM_INTEGRATIONS`, installation status/version, provider registration, operation, and server-side credentials. An auth failure is terminal for that execution and marks the credential for reauthentication when applicable.

Sync cursors live in `connector_sync_state` and are advanced only after a provider batch succeeds, in the same short database transaction as the checkpoint update. There are no provider implementations in this release, so no external synchronization is claimed or simulated. Execution history is read-only through the organization-scoped API and never exposes credentials or raw provider responses.

Connector management remains Enterprise-gated through the canonical `CUSTOM_INTEGRATIONS` entitlement. Requests can remain available as a commercial lead flow for organizations without access, while installation, configuration, execution, retry, and enablement remain backend-enforced. Credential disconnect/revocation continues to use the secure Part 2 lifecycle, including during downgrade or suspension where the authorization model permits security cleanup.
