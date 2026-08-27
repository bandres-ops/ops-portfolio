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
