# Outbound Webhooks V1 — Parte 1

Esta primera entrega define la configuración segura de webhooks salientes a nivel de organización. No realiza entregas HTTP todavía; el worker, reintentos, firma HMAC y delivery logs pertenecen a las partes siguientes.

## Modelo y aislamiento

Los endpoints viven en `webhook_endpoints` y sus suscripciones en `webhook_endpoint_events`. Ambos son de una organización y tienen RLS forzado. Las rutas usan el tenant de la sesión autenticada; el cliente no puede seleccionar otra organización.

`outbound_webhook_events` es el registro durable, deduplicable y versionado de eventos públicos que el futuro dispatcher consumirá. No contiene intentos de entrega ni secretos.

## Eventos V1 disponibles

Solo se publican hechos que ya tienen una fuente operacional canónica: `incident.created`, `incident.resolved`, `checkpoint.reached` (staff), `vehicle.offline` y `ticket.transferred`. Los eventos de pagos, registros y umbrales de capacidad quedan fuera del registro activo hasta que exista un hecho de dominio durable inequívoco.

El envelope es versionado y los adaptadores publican únicamente identificadores y estado operacional necesario. Nunca se envían filas crudas, credenciales, URLs firmadas, evidencia, coordenadas GPS ni PII innecesaria.

## Secretos y URLs

Solo se aceptan URLs HTTPS sin userinfo ni fragmentos. El secreto se genera en el servidor, se cifra con el `cryptoService` existente y se devuelve una única vez al crear el endpoint. Nunca se devuelve en listados, detalle, auditoría o eventos.

## Entitlements y permisos

Webhooks requiere `OUTBOUND_WEBHOOKS`, habilitado únicamente para Enterprise en el catálogo de planes. El acceso además requiere el rol administrativo ya usado por las rutas de organización. No existe bypass por ser owner. La capacidad no depende de `LIVE_OPERATIONS` ni de una excepción por evento.

El límite inicial es de 10 endpoints por organización. La entrega HTTP, SSRF validation avanzada, rotación, retries y UI de deliveries se implementarán en fases posteriores.

## Delivery engine — Parte 2

Cada evento lógico genera como máximo una delivery por endpoint suscripto. La delivery guarda snapshots de URL, secreto cifrado y payload, por lo que cambios posteriores del endpoint no alteran entregas ya creadas. Los intentos son independientes y quedan registrados sin almacenar secretos ni respuestas binarias.

El worker reconcilia de forma acotada los `operational_events` canónicos soportados antes de reclamar deliveries. La clave `operational:<event-id>` evita perder o duplicar eventos si el proceso se reinicia durante el fan-out.

El worker usa leases y `FOR UPDATE SKIP LOCKED`, timeout total de 10 segundos, JSON, redirects deshabilitados y hasta 6 intentos (`0`, 1 minuto, 5 minutos, 15 minutos, 1 hora y 6 horas). `2xx` es `DELIVERED`; `429`, `408`, `5xx` y errores temporales se reintentan; el resto termina en `DEAD`. `Retry-After` se respeta con un máximo acotado. La semántica externa es at-least-once: el `delivery id` permanece estable y los receptores deben deduplicar.

Las deliveries pendientes o en retry no se envían mientras el endpoint está deshabilitado y pueden continuar si se reactiva. Todavía no existe retry manual ni UI completa de entregas.

La Parte 3 agrega HMAC-SHA256 sobre `timestamp.deliveryId.rawBody`, con headers de firma, timestamp y delivery ID. El body se serializa una sola vez y esa misma cadena se firma y envía. El worker no sigue redirects y bloquea localhost, loopback, link-local, rangos privados y resoluciones DNS que solo devuelvan direcciones privadas. La resolución se valida al conectar para reducir el riesgo de DNS rebinding. El secreto nunca aparece en logs ni payloads.

La Parte 4 expone historial de deliveries y attempts con DTOs seguros, permite retry manual conservando la misma delivery y la historia previa, y permite rotar el secreto entregando el nuevo valor una sola vez. Las deliveries existentes conservan su snapshot cifrado; la rotación solo afecta nuevas deliveries.

## Cierre V1

La pantalla de Integraciones permite crear, editar, activar/desactivar y probar endpoints. El historial tiene filtros por estado, detalle bajo demanda, payload público escapado, extracto de respuesta acotado, intentos y retry manual. `webhook.test` se crea como delivery durable y se procesa por el mismo worker firmado y protegido contra SSRF que los eventos reales; no es una suscripción seleccionable ni un evento de negocio. La rotación muestra el secreto nuevo una sola vez y nunca permite revelar el secreto vigente.
