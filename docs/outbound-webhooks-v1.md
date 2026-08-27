# Outbound Webhooks V1 — Parte 1

Esta primera entrega define la configuración segura de webhooks salientes a nivel de organización. No realiza entregas HTTP todavía; el worker, reintentos, firma HMAC y delivery logs pertenecen a las partes siguientes.

## Modelo y aislamiento

Los endpoints viven en `webhook_endpoints` y sus suscripciones en `webhook_endpoint_events`. Ambos son de una organización y tienen RLS forzado. Las rutas usan el tenant de la sesión autenticada; el cliente no puede seleccionar otra organización.

`outbound_webhook_events` es el registro durable, deduplicable y versionado de eventos públicos que el futuro dispatcher consumirá. No contiene intentos de entrega ni secretos.

## Eventos V1 disponibles

Solo se publican hechos que ya tienen una fuente operacional canónica: `incident.created`, `incident.resolved`, `checkpoint.reached` (staff) y `vehicle.offline`. Los eventos de pagos, registros, transferencias y umbrales de capacidad quedan fuera del registro activo hasta que exista un hecho de dominio durable inequívoco.

El envelope es versionado y los adaptadores publican únicamente identificadores y estado operacional necesario. Nunca se envían filas crudas, credenciales, URLs firmadas, evidencia, coordenadas GPS ni PII innecesaria.

## Secretos y URLs

Solo se aceptan URLs HTTPS sin userinfo ni fragmentos. El secreto se genera en el servidor, se cifra con el `cryptoService` existente y se devuelve una única vez al crear el endpoint. Nunca se devuelve en listados, detalle, auditoría o eventos.

## Entitlements y permisos

Webhooks requiere `OUTBOUND_WEBHOOKS`, habilitado únicamente para Enterprise en el catálogo de planes. El acceso además requiere el rol administrativo ya usado por las rutas de organización. No existe bypass por ser owner. La capacidad no depende de `LIVE_OPERATIONS` ni de una excepción por evento.

El límite inicial es de 10 endpoints por organización. La entrega HTTP, SSRF validation avanzada, rotación, retries y UI de deliveries se implementarán en fases posteriores.
