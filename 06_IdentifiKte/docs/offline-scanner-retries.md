# Reintentos durables del escáner offline (F04)

## Causa reproducida

`StaffScannerPage` convertía cualquier excepción con `error.response` en
`sync_status = 'conflict'`. La cola SQLite conserva las filas históricas, pero
`getPendingOfflineScans` sólo selecciona `pending`: un HTTP 500 excluía el escaneo
de todos los reintentos futuros. La prueba de regresión de la página falla antes
del cambio con una llamada a `settleOfflineScan(id, 'conflict', ...)` ante 500.
Además, una respuesta 2xx vacía o desconocida se clasificaba como conflicto.

## Clasificación y persistencia

El procesador `offlineScannerSync` usa la cola cifrada existente y sólo confirma:

| Respuesta | Resolución local |
| --- | --- |
| 2xx, `success: true`, `status: valid` y `registration.id` no vacío | `synced` |
| 2xx, `success: true` y `invalid`, `unpaid`, `already_used` o `no_registration` | `conflict` explícito |
| 400, `success: false` y código `INVALID_QR_FORMAT`, `INVALID_QR_PAYLOAD` o `INVALID_OFFLINE_SCAN_TIME` | `conflict` explícito |
| Red, cancelación, 5xx, 408, 425, 429, 401/403, falta de configuración, respuesta desconocida o incompleta | Sigue `pending` |

Una resolución terminal se conserva como fila histórica con su mensaje; no se
borra físicamente. El almacenamiento sólo admite `synced`/`conflict` y sólo
actualiza filas pendientes. Si falla la escritura local de una confirmación,
el error se propaga y el escaneo queda disponible para el próximo intento.

Se conserva el disparador existente al iniciar y al recuperar conexión, el
orden secuencial por creación y la ausencia de un límite de intentos. La primera
respuesta recuperable interrumpe esa pasada; no agrega bucles ni temporizadores.
Una pasada posterior vuelve a intentar desde la primera fila pendiente. Las
llamadas simultáneas dentro del mismo proceso comparten una única sincronización
por evento, además del bloqueo que ya tiene la página.

## Idempotencia

El UUID generado al encolar y el instante original se persisten en SQLite. Cada
reintento manda exactamente el mismo `clientScanId`, código y `offlineScannedAt`.
El servidor existente resuelve repeticiones por `(event_id, client_scan_id)` y el
índice único de `scans` impide duplicados. El check-in y su registro de escaneo
comparten una transacción. No se cambió ese contrato ni el esquema de datos.

## Pruebas y límites

La regresión de la página reproduce el 500 original. Las pruebas del servicio
usan SQLite real en archivo, con un adaptador de prueba del puente Capacitor:
cierran el archivo, reinician los módulos y reabren la misma base. Cubren 500,
502/503/504, red, estados transitorios, éxitos, rechazos permanentes, respuestas
ambiguas, escritura local fallida y sincronización simultánea.

Las pruebas del API usan PostgreSQL 16 aislado: un trigger genera un 500 real,
se verifica rollback y se reintenta el mismo UUID. También se reproduce la
reentrega después de una confirmación cuya respuesta se pierde y la entrega
simultánea: queda un único registro de escaneo.

No se ejecutó un APK ni un emulador Android/iOS: la reapertura de SQLite y el
reinicio de módulos no validan el plugin nativo ni su cifrado. Se preservó la
configuración cifrada existente. El API sigue pudiendo rechazar explícitamente
escaneos con fechas fuera de su ventana de 48 horas. Las filas antiguas que ya
fueron marcadas `conflict` no se reclasifican automáticamente: el historial no
conserva el HTTP original y no permite distinguir esos errores de conflictos
legítimos con seguridad.
