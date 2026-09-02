# Android release productivo

La aplicación Android oficial de IdentifiKte es `06_IdentifiKte/identifikte-admin` con Capacitor y package ID `com.identifikte.scanner`. `staff-mobile` no genera una segunda APK.

## Producción y desarrollo

- Producción compila el frontend con `VITE_API_URL` HTTPS, conserva `webDir: dist` y ejecuta `npx cap sync android`. La configuración generada no puede contener `server.url`; los assets quedan dentro de la APK.
- Desarrollo puede usar `capacitor.config.dev.json` con live reload y cleartext únicamente para el entorno controlado de desarrollo.
- El workflow `Build Android release` (`.github/workflows/build-android-release.yml`) es manual o por tags `v*`. El workflow `Build Android debug` queda separado y es manual.

## Secrets de GitHub

Configurar en el repositorio (idealmente en un Environment protegido) estos secrets, sin subirlos al código:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`
- `FIREBASE_GOOGLE_SERVICES_JSON_BASE64`

El workflow valida que existan, decodifica temporalmente el keystore en `$RUNNER_TEMP`, compila, verifica y deja que el runner efímero lo elimine. Nunca imprime passwords, Base64 ni el JSON.

El pipeline está preparado para firma (`PIPELINE READY`). Esto no significa que exista una clave productiva configurada (`PRODUCTION KEY PROVIDED`) hasta cargar los secrets reales. No se debe generar una clave de producción silenciosamente en CI.

Para generar un keystore nuevo fuera del repositorio, usar un password administrado por el owner:

```bash
keytool -genkeypair -v -keystore identifikte-release.jks -alias identifikte-release \
  -keyalg RSA -keysize 2048 -validity 10000
base64 -w 0 identifikte-release.jks > identifikte-release.jks.base64
```

Guardar el `.jks` y sus passwords en un gestor seguro. Perder la clave impide actualizar una aplicación distribuida bajo esa misma firma.

## Versionado y artefacto

`versionName` proviene de `identifikte-admin/package.json` y puede sobrescribirse en CI con `version_name`. `versionCode` es un entero positivo y, si no se indica manualmente en el workflow, usa `github.run_number`; así cada ejecución normal produce un código creciente.

El resultado es `android/app/build/outputs/apk/release/app-release.apk`. CI también genera `app-release.apk.sha256`, verifica la firma con `apksigner`, el package ID, y que release no sea debuggable. El artefacto se conserva 3 días.

## Procedimiento

1. Actualizar `package.json` para un cambio de `versionName`, o proporcionar `version_name` y `version_code` al ejecutar el workflow.
2. Confirmar que los cinco secrets estén cargados y que Firebase corresponda a `com.identifikte.scanner`.
3. Ejecutar manualmente `Build Android release` o crear un tag `v*`.
4. Descargar el APK y su checksum desde Actions.
5. Verificar localmente:

```bash
sha256sum -c app-release.apk.sha256
apksigner verify --verbose app-release.apk
```

6. Instalar manualmente en un dispositivo de prueba autorizado. La entrega FCM real requiere una prueba con dispositivo, proyecto Firebase y servicio configurados; el código/build listo no constituye prueba de entrega real.

No se implementa todavía publicación en Google Play, staging completo, pagos reales ni backend productivo.

## Estado técnico revisado

- Capacitor Push Notifications está incluido y crea el canal `identifikte_incidents`; el registro envía el token al backend y el logout revoca el dispositivo.
- El manifest mantiene `INTERNET`, cámara, ubicación y notificaciones porque corresponden a las capacidades existentes. `usesCleartextTraffic` es falso en producción; el live reload queda en configuración dev.
- Java 21, Node 22 y las versiones Gradle/AGP existentes quedan fijadas en CI. Vite elimina `console` y `debugger` del bundle de producción; no se habilita source map público adicional.
