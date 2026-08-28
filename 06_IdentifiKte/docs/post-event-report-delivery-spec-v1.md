# Post-Event Report Delivery v1

## Alcance

La Parte 4 entrega por correo electrónico un informe cuyo workflow ya alcanzó
`READY_TO_SEND`. La entrega consume el snapshot finalizado existente; no vuelve
a calcular métricas, no crea otro snapshot y no genera un artifact nuevo en cada
reintento. La UI completa de historial/configuración queda para la Parte 5.

## Infraestructura reutilizada

El envío usa `emailTransport.sendMail`, con el proveedor Resend/SMTP ya
configurado, sender verificado, branding canónico, tenant context,
idempotency-key y redacción de logs existentes. La cola durable existente
`email_jobs` y `emailWorker` ejecuta los jobs `post_event_report`; el payload de
cola contiene únicamente `deliveryId` y `recipientId`, nunca el informe ni el
cuerpo del correo. No se creó un segundo proveedor ni otro sistema de colas.

## Destinatarios

La resolución es server-side, event-scoped y acotada a diez destinatarios:

1. `events.settings.contact_email`, si es válido;
2. `organizations.email_settings.contact_email`, si es válido;
3. usuarios activos de la organización con rol `owner` o `admin`.

Se deduplica por email normalizado sin distinguir mayúsculas/minúsculas. No se
aceptan emails arbitrarios enviados por el frontend ni destinatarios normales
de staff. Cero destinatarios produce `BLOCKED_NO_RECIPIENT` y nunca `SENT`.

## Persistencia y ciclo de vida

`post_event_report_deliveries` guarda la ocurrencia, el snapshot/version, estado,
conteo, subject y errores seguros. `post_event_report_delivery_recipients`
conserva la fotografía de destinatarios y `post_event_report_delivery_attempts`
conserva cada intento. Hay unique keys para impedir duplicados automáticos y
duplicados de intento.

Los estados soportan `PENDING`, `SENDING`, `RETRYING`, `SENT`, `DELIVERED`,
`FAILED`, `DEAD`, `CANCELLED` y `BLOCKED_NO_RECIPIENT`. La aceptación del
proveedor se registra como `SENT`; no se afirma `DELIVERED` porque no existe
un webhook confiable de entrega implementado en esta parte. Los errores
permanentes no se reintentan indefinidamente y los transitorios reutilizan el
backoff de la cola existente, con máximo configurable.

El reenvío manual es un primitive backend para owner/admin: crea una nueva
delivery vinculada a la original, usa el mismo snapshot finalizado, no recompila
el informe y aplica cooldown. La UI de destinatarios/historial completo queda
para la Parte 5.

## Plantilla y acceso

El correo incluye un resumen agregado seguro, branding resuelto y un enlace a
la vista autenticada del informe en el admin. No se persisten URLs firmadas ni
URLs públicas permanentes. En el estado actual de Parte 2 no existe un renderer
PDF server-side aprobado ni artifact PDF persistido; por eso esta parte no
adjunta un PDF. El usuario ingresa al admin con sus permisos vigentes.

No se incluyen participantes individuales, GPS, credenciales, payloads de
proveedor, stacks, hostnames ni secretos. El HTML escapa contenido controlado
por organizadores.

## Seguridad, entitlement y ciclo de vida

Las rutas requieren autenticación, tenant/event scope, owner/admin,
`EVENT_STATS_READ` y `ADVANCED_ANALYTICS`. El worker vuelve a validar que la
organización esté activa y conserve el entitlement antes de enviar; si no,
marca la entrega como `CANCELLED` sin enviar externamente. Las filas nuevas
tienen RLS y forced RLS con `organization_id`; no se usa `rawPool`.

Una baja o downgrade no borra historial y no fuerza envíos posteriores. No se
crean alertas, incidentes, automations ni eventos por cada retry. El audit
existente registra el reenvío y el logging estructurado usa solo IDs, tipo,
estado y códigos seguros.

## Parte 5 pendiente

Quedan para el cierre: UX completa de historial/delivery, estados visibles en
el admin, configuración explícita de destinatarios si el producto la requiere,
validación E2E con el proveedor y cierre comercial/documental de Fase 17.
