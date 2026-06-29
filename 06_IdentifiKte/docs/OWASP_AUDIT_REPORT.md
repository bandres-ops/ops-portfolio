# Reporte de Auditoría OWASP (IdentifiKte)

He realizado una auditoría exhaustiva de seguridad sobre la arquitectura del backend de IdentifiKte (API Node.js/Express) focalizada en los vectores de ataque descritos en el Top 10 de OWASP.

**Conclusión General:** El sistema posee un nivel de seguridad y madurez excepcional. No se detectaron vulnerabilidades activas que requieran intervención inmediata. Se han aplicado mitigaciones robustas por defecto en todas las capas.

A continuación, se detalla el análisis punto por punto:

## 1. XSS (Cross-Site Scripting)
✅ **Seguro.**
*   **Mitigación:** La API es estrictamente JSON y no renderiza HTML directamente, lo que delega la mitigación principal al frontend (ej. React, que escapa automáticamente el DOM).
*   **Uploads:** Se prohíbe explícitamente la subida de SVG (los cuales pueden contener `<script>`) en `upload.js` (`// SVG removed: can contain embedded JavaScript`).
*   **Cabeceras:** Se envía la cabecera `X-XSS-Protection: 0` a través de Helmet (buena práctica moderna que previene vulnerabilidades introducidas por los filtros XSS antiguos de los navegadores).

## 2. CSRF (Cross-Site Request Forgery)
✅ **Seguro.**
*   **API Principal:** Utiliza esquemas de autenticación basados en el header `Authorization: Bearer <token>`, los cuales son inherentemente inmunes a CSRF (el navegador no adjunta este header automáticamente como lo hace con las cookies).
*   **Refresh Token:** Emplea cookies para el refresh token. Está mitigado correctamente utilizando `SameSite=none` pero requiriendo estrictamente `Secure=true` en entornos productivos (`env.js`), lo que impide su uso en contextos HTTP no seguros, protegiéndolo de lectura.

## 3. SQL Injection (SQLi)
✅ **Seguro.**
*   **Mitigación:** Absolutamente todas las consultas analizadas (`pg`) utilizan **Consultas Parametrizadas** (ej. `$1, $2`).
*   **Dynamic Queries:** En lugares donde se arman cláusulas dinámicas como el `ORDER BY` en `adminController.js`, se valida la entrada contra un diccionario de mapeo cerrado y estricto (`sortMap`). No hay concatenación directa de inputs de usuario con sentencias SQL.

## 4. SSRF (Server-Side Request Forgery)
✅ **Seguro.**
*   **Análisis:** El sistema no recibe URLs del usuario para ser procesadas en el backend (ej. no hay funcionalidades de *webhooks de salida definidos por el usuario* ni parseo de imágenes remotas por URL). El único webhook presente es la integración con MercadoPago, el cual es estrictamente validado a través de firmas criptográficas en `mercadoPagoController.js` y `mercadoPagoService.js`.

## 5. JWT (JSON Web Tokens)
✅ **Seguro.**
*   **Secretos:** Validados estrictamente con `zod` al arrancar la aplicación (`JWT_SECRET` y `JWT_REFRESH_SECRET` no pueden estar vacíos).
*   **Algoritmo:** La verificación (`jwt.verify`) en `auth.js` fuerza de forma explícita el uso de `{ algorithms: ['HS256'] }`, previniendo ataques de degradación de algoritmo (ej. ataques `none` o asimetría `RS256` a `HS256`).

## 6. Session Fixation
✅ **Seguro.**
*   **Mecanismo:** El sistema previene de facto la fijación de sesión mediante la implementación de un robusto mecanismo de **Rotación de Refresh Tokens** (`rotateRefreshSession` en `refreshSessionStore.js`).
*   Cada vez que se solicita un nuevo par de tokens, el refresh token anterior se marca explícitamente como utilizado e invalidado.

## 7. File Upload (Subida de Archivos)
✅ **Seguro (con advertencias sobre escalabilidad, no de seguridad).**
*   **Path Traversal:** Imposible. Multer renombra todos los archivos con un sufijo seguro autogenerado (`Date.now() + Math.random() + ext`) y descarta el path original, impidiendo saltos de directorio (`../../`).
*   **Ejecución de Código:** Se validan no solo las extensiones de archivo y su tipo MIME (`file.mimetype`), sino también las firmas de los *Magic Bytes* reales del archivo (función `validateMagicBytes`), asegurando que archivos camuflados sean interceptados y destruidos.

## 8. Headers
✅ **Seguro.**
*   Manejado impecablemente por el paquete `helmet` en `app.js`.
*   Desactiva `X-Powered-By` (anti-reconocimiento de Node/Express).
*   Incluye políticas estrictas de HSTS (`Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`).
*   Aplica `X-Content-Type-Options: nosniff`.

## 9. CSP (Content Security Policy)
✅ **Seguro.**
*   Configurado explícitamente a través de Helmet (`contentSecurityPolicy`).
*   Restricción de directivas (`defaultSrc: ["'self'"]`, `objectSrc: ["'none'"]`).
*   Fuerza `upgradeInsecureRequests: []`.

## 10. Cookies
✅ **Seguro.**
*   El *Refresh Token* está fuertemente configurado: `httpOnly: true` (inaccesible a scripts de cliente), `secure: !isDevelopment` (fuerza HTTPS), `path: '/api/auth'` (minimiza la exposición a toda la aplicación) y `sameSite` gestionado.

## 11. Rate Limits
✅ **Seguro.**
*   Las configuraciones de limitación de tasa (rate limiting) diferencian el comportamiento protegiendo endpoints sensibles.
*   Enrutamiento inteligente: utiliza una base por `user_id` para rutas autenticadas y no solo la dirección IP, previniendo el bloqueo masivo accidental del equipo de *staff* compartiendo el mismo Wi-Fi del recinto (soluciona el problema de IP compartida en recintos grandes).
*   Cuenta con límites dedicados (`loginRateLimiter`, `webhookRateLimiter`).

## 12. RBAC (Role-Based Access Control)
✅ **Seguro.**
*   Sistema granular y jerárquico por roles (`checker`, `lead`, `coordinator`, `admin`, `superadmin`).
*   Lógica bien dividida que fusiona permisos heredados por base (ej. `ROLE_DEFAULT_PERMISSIONS`) e intersecciones a nivel de evento o scope general.
*   Los controladores filtran la información retornada basándose en los scopes de acceso del rol para mitigar la exfiltración de PII (Información Personal Identificable). Por ejemplo, el `selectColumns` en `adminController.js` remueve columnas no relevantes si el token proviene del equipo de staff (checkers).
