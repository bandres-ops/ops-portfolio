# Tráfico cleartext en Android/Capacitor

La configuración normal de Capacitor (`capacitor.config.json`) usa:

- `server.url`: `https://admin.identifikte.app`;
- `server.cleartext`: `false`;
- Manifest principal: `android:usesCleartextTraffic="false"`.

La única excepción está separada en `capacitor.config.dev.json` y en el manifest de source set `debug`. Esa variante permite HTTP únicamente para desarrollo local (`10.0.2.2`, `localhost` y `127.0.0.1`) y no debe usarse para un APK release.

Ejemplo de sincronización local:

```bash
npx cap sync android --config capacitor.config.dev.json
```

Para producción debe usarse el config normal y un build release. El endpoint API se valida en `vite.config.js` y `src/services/apiBaseUrl.js`: en builds de producción, una `VITE_API_URL` HTTP hace fallar el build; además el cliente vuelve a validarlo al arrancar. Si no se define, el fallback es `https://api.identifikte.com`.

El cliente HTTP y Socket.IO comparten esta validación. Por lo tanto login, refresh, API y GPS/realtime no pueden enviar tokens por HTTP en una build de producción. `VITE_API_URL` tampoco puede contener usuario o contraseña.

Las URLs HTTP restantes en código corresponden a documentación, esquemas SVG, tests o defaults explícitos de desarrollo; no son endpoints autenticados de producción.
