# Tráfico cleartext en Android/Capacitor

La configuración normal de Capacitor (`capacitor.config.json`) carga el frontend empaquetado localmente desde `webDir: "dist"`. No contiene `server.url`, por lo que la APK de producción no depende de la web remota para iniciar.

- Manifest principal: `android:usesCleartextTraffic="false"`;
- La API sigue siendo remota y HTTPS mediante `VITE_API_URL`.

La única excepción está separada en `capacitor.config.dev.json` y en el build `debug` local. Ese build permite HTTP para desarrollo local (`10.0.2.2`, `localhost` y `127.0.0.1`); el workflow CI pasa `-PallowCleartextTraffic=false` aunque construya `assembleDebug`, por lo que la APK distribuida mantiene cleartext deshabilitado.

Para desarrollo con recarga desde el servidor local:

```bash
npx cap sync android --config capacitor.config.dev.json
```

Para producción se usa el config normal y un build release; `npx cap sync android` toma automáticamente `capacitor.config.json`. El endpoint API se valida en `vite.config.js` y `src/services/apiBaseUrl.js`: en builds de producción, una `VITE_API_URL` HTTP hace fallar el build; además el cliente vuelve a validarlo al arrancar. Si no se define, el fallback es `https://api.identifikte.com`.

El cliente HTTP y Socket.IO comparten esta validación. Por lo tanto login, refresh, API y GPS/realtime no pueden enviar tokens por HTTP en una build de producción. `VITE_API_URL` tampoco puede contener usuario o contraseña.

Las URLs HTTP restantes en código corresponden a documentación, esquemas SVG, tests o defaults explícitos de desarrollo; no son endpoints autenticados de producción.
