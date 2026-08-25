# GPS en segundo plano de la APK de staff

## Arquitectura real

La APK se genera desde `identifikte-admin/android` con Capacitor y carga el
`dist` de `identifikte-admin`. El flujo de staff de la APK es
`StaffScannerPage` → `useStaffLocation` →
`@capacitor-community/background-geolocation` en Android. El backend recibe
los pings por `POST /api/events/:eventId/location` usando el bearer token.

`identifikte-admin/staff-mobile` es otra aplicación web/PWA y no es la fuente
de la APK. Su `LocationContext` usa Web Geolocation y Socket.IO, por lo que no
debe usarse para afirmar capacidades nativas de background.

## Cambios aplicados

- Se conserva el foreground service del plugin, con notificación persistente.
- Se habilitó `android.useLegacyBridge` en las configuraciones Capacitor; el
  plugin lo requiere para evitar que el watcher se detenga después de varios
  minutos en background.
- Se dejó de eliminar `ACCESS_BACKGROUND_LOCATION` del manifest.
- Se declararon `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION` y
  `POST_NOTIFICATIONS`.
- Se agregó `@capacitor/local-notifications` y se solicita permiso de
  notificación antes de iniciar el watcher Android.
- Los pings nativos usan `CapacitorHttp`, no Axios/WebView, para evitar el
  throttling de requests en background.
- Las ubicaciones offline se guardan en Preferences, se deduplican, tienen un
  límite de 500 elementos y solo se eliminan después de una respuesta exitosa.
- Las colas se intentan sincronizar al recuperar conectividad o al volver a la
  aplicación.

## Límites que no se prometen

- `Force stop` impide que Android reinicie el servicio; requiere abrir la app
  y volver a activar tracking.
- Un reinicio del dispositivo no inicia tracking automáticamente: se requiere
  consentimiento y activación del staff.
- Algunos fabricantes pueden terminar procesos por políticas agresivas de
  batería. Debe verificarse por modelo.
- El permiso de ubicación debe estar concedido por el usuario y la notificación
  persistente debe permanecer habilitada.

## Checklist de dispositivo real

Usar una APK debug/release no productiva, un staff Pro/Enterprise de test y un
evento de test. Confirmar en backend consultando filas recientes de
`staff_locations` por conteo y timestamp, sin imprimir coordenadas en logs.

1. Activar tracking con pantalla encendida durante 10 minutos; deben llegar
   pings con timestamps crecientes.
2. Bloquear la pantalla durante 10–20 minutos; verificar nuevos pings y la
   notificación persistente.
3. Minimizar y abrir otra app; verificar el mismo criterio.
4. Activar ahorro de batería razonable; registrar si el fabricante degrada la
   frecuencia.
5. Apagar red durante varios minutos y restaurarla; verificar que la cola se
   conserva, se reenvía y no repite elementos locales.
6. Finalizar el proceso desde el sistema; documentar si el plugin lo recupera.
7. Usar `Forzar detención`; confirmar que no se promete recuperación automática.
8. Reiniciar el dispositivo; confirmar que no se inicia tracking sin una nueva
   activación explícita.

## Clasificación actual

Por inspección de código, la APK está preparada para `BACKGROUND RELIABLE` en
el tramo GPS/foreground-service/HTTP nativo. Sin una ejecución en dispositivo
real no es válido certificarla como tal: el estado verificable en este entorno
es `BACKGROUND BEST EFFORT — pendiente de prueba física`. La PWA sigue siendo
`FOREGROUND ONLY`.
