# F06 — Dependencias de Expo: corrección parcial y riesgo pendiente

**Estado: F06 continúa abierto.** Se reducen de 10 a 3 las dependencias reportadas
HIGH, pero persiste una cadena vulnerable. No se silenciaron avisos, no se
agregaron exclusiones y no se utilizó `npm audit fix --force`.

## Gestor, base y actualización

Aplicación: `06_IdentifiKte/identifikte-attendee`. npm y package-lock.json v3.
La auditoría inicial se obtuvo con el lockfile original: 20 dependencias
reportadas (10 HIGH, 3 MODERATE, 7 LOW, 0 CRITICAL). Los avisos y sus rangos
exactos están en audit-before.json; las rutas en dependency-analysis.json y
paths-before.json. Los recuentos corresponden a dependencias reportadas por npm,
no a vulnerabilidades independientes: varios son avisos transitivos propagados.

Se leyó la documentación exacta exigida por AGENTS.md:
https://docs.expo.dev/versions/v57.0.0/ (consulta 30/10/2026).
Confirma RN 0.86 y React 19.2.3 para SDK 57. El paquete Expo 57.0.31 incluye
bundledNativeModules.json, utilizado para alinear sus paquetes nativos.

Cambios: Expo ~57.0.31, Router ~57.0.29, Axios ^1.21.0 y React Native 0.86.3.
React y React DOM permanecen 19.2.3. Node mínimo de este cliente se ajusta a
22.13.0, según la tabla oficial del SDK; validación ejecutada con Node 22.23.4.
Los peers nativos que npm resolvía fuera de la combinación del SDK se declaran
explícitamente con las versiones recomendadas: Reanimated 4.5.1, Worklets 0.10.1
y Gesture Handler ~2.32.0. Son paquetes ya presentes transitivamente, ahora
anclados al SDK en lugar de aceptar los peers más nuevos sin comprobarlos.

El override previo de Zod de @expo/cli se conserva; no se agregan overrides.
Se añaden scripts check:dependencies, audit:security y export:validate.

## Dependencias HIGH antes y después

| Paquete | Tipo en manifiesto | Antes | Después | Estado |
| --- | --- | --- | --- | --- | --- |
| `@xmldom/xmldom` | Transitiva | 0.8.13, 0.9.10 | 0.8.15, 0.9.12 | HIGH resuelto |
| `axios` | Directa | 1.18.1 | 1.21.0 | HIGH resuelto |
| `brace-expansion` | Transitiva | 5.0.8 | 5.0.12 | HIGH resuelto |
| `decode-uri-component` | Transitiva | 0.2.2 | 0.2.2 | Pendiente |
| `expo-router` | Directa | 57.0.8 | 57.0.29 | Pendiente |
| `image-size` | Transitiva | 1.2.1 | Retirada de la resolución actual | HIGH resuelto |
| `js-yaml` | Transitiva | 4.3.0 | 4.3.2 | HIGH resuelto |
| `nanoid` | Transitiva | 3.3.16 | 3.3.20 | HIGH resuelto |
| `node-forge` | Transitiva | 1.4.0 | 1.4.2 | HIGH resuelto |
| `query-string` | Transitiva | 7.1.3 | 7.1.3 | Pendiente |

### Rutas representativas

- `@xmldom/xmldom`: `expo → @expo/cli → @expo/plist → @xmldom/xmldom`; `expo → @expo/config-plugins → xcode → simple-plist → plist → @xmldom/xmldom`.
- `axios`: `axios`.
- `brace-expansion`: `expo → @expo/fingerprint → minimatch → brace-expansion`.
- `decode-uri-component`: `expo-router → query-string → decode-uri-component`.
- `expo-router`: `expo-router`.
- `image-size`: `expo → @expo/metro → metro → image-size`; `react-native → @react-native/community-cli-plugin → metro → image-size`.
- `js-yaml`: `expo → @expo/cli → @expo/xcpretty → js-yaml`.
- `nanoid`: `expo-router → nanoid`; `expo → @expo/metro-config → postcss → nanoid`.
- `node-forge`: `expo → @expo/cli → node-forge`.
- `query-string`: `expo-router → query-string`.

Las versiones resueltas corregidas eliminan los avisos de Axios, xmldom,
brace-expansion, js-yaml, nanoid y node-forge. image-size 1.2.1 ya no forma parte
de la resolución actual del SDK/Metro, por lo que tampoco permanece su aviso.
Los JSON de auditoría conservan cada GHSA, título, rango afectado y severidad.

## Bloqueo: Router 57 → query-string 7 → decode-uri-component 0.2.2

`query-string@7.1.3` requiere `decode-uri-component@^0.2.2`. El decodificador
corregido actual es 0.5.1 (GHSA-qr28-fpjm-wq7f afecta hasta 0.5.0), pero es ESM.
query-string 7 lo consume con require y espera una función CommonJS. Una prueba
aislada con ambos paquetes publicados confirma `decodeComponent is not a
function` al parsear una URL codificada; el override incompatible fue rechazado
y no forma parte de la implementación.

La auditoría recomienda expo-router 58.0.28, fuera de ~57.0.29. Sus metadatos
requieren Expo Constants/Linking/Metro Runtime/Log Box de SDK 58 y Screens
^4.30.0 o superior; no es una actualización aislada compatible con el SDK 57.
Cambiarlo exigiría una migración del SDK y validar nuevos binarios nativos. Esa
migración no se aplicó a ciegas ni se presenta como validada.

**Riesgo pendiente:** denegación de servicio al procesar secuencias percent-encoded
malformadas por la ruta de parseo de URLs de Router. npm sigue señalando HIGH en
decode-uri-component, query-string y expo-router (misma cadena). Permanecen
además 7 LOW derivados de deepmerge en herramientas de Expo; npm propone un
cambio incompatible/downgrade de Expo para esa cadena y no se aplicó.

No se considera cerrado F06 ni se recomienda promover esta resolución como
libre de HIGH. El siguiente paso es una migración probada del SDK, o un parche
upstream compatible de Router/query-string para SDK 57. La auditoría de seguridad
continúa devolviendo código no cero por estos avisos.

## Validaciones

Los logs finales adjuntos son los resultados reales. Expo install --check,
Expo Doctor y la exportación no sustituyen una prueba de ejecución en dispositivos.
Se ejecuta npm ci para comprobar que el lockfile permite una instalación limpia,
npm ls para revisar peers y auditoría completa sin omitir dependencias.
No hay suite de tests configurada en el manifiesto original; auth_test.js usa
jest.mock sin un runner Jest instalado/configurado, por lo que no se contabiliza
como una suite aprobada. No se ejecutaron compilaciones APK/IPA ni dispositivos.

Se restauraron los PNG originales omitidos en la copia de trabajo y se verificó
su SHA de blob contra GitHub para poder validar assets y exportar. No se cambian
ni se incluyen como nuevos assets en el patch.

La documentación y evidencia no contienen excepciones de auditoría. Cambios
locales únicamente, sin push ni despliegue.

### Resultado final registrado

| Comprobación | Resultado |
| --- | --- |
| npm ci con Node 22.23.4 | Aprobada, instalación limpia de 643 paquetes |
| npm ls --all | Sin problemas de dependencias/peers |
| expo install --check online, tras instalación limpia | Falló por timeout del proxy HTTP; no se registra como aprobada |
| EXPO_OFFLINE=1 expo install --check | Dependencias al día según bundledNativeModules del SDK; el CLI advierte menor fiabilidad offline |
| expo-doctor, sin exclusiones | 21/21 comprobaciones aprobadas |
| expo export --platform all --max-workers 2 | Exportación web y bundles Hermes de iOS/Android aprobados |
| npm audit completo tras npm ci | 3 HIGH, 7 LOW, 0 MODERATE, 0 CRITICAL |
| npm run audit:security | Exit 1, como corresponde al riesgo HIGH pendiente |
| Override experimental del decodificador | Incompatible; descartado, sin modificación del proyecto |

La exportación genera bundles, no compila APK/IPA ni comprueba ejecución en
hardware. No se realizó migración a SDK 58. F06 sigue abierto por los HIGH
pendientes, aunque la parte compatible con SDK 57 queda implementada y validada.
