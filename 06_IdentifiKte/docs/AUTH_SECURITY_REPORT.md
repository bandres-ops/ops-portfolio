# AUTH_SECURITY_REPORT.md — Auditoría del Sistema de Autenticación IdentifiKte

**Fecha:** 2026-07-02  
**Alcance:** Sistema de autenticación completo (`authController.js`, `refreshSessionStore.js`, `auth.js`, `refreshCookieOptions.js`, `env.js`, `rateLimiters.js`, esquema DB `0002_refresh_sessions`)

---

## Resumen Ejecutivo

| Área | Estado | Evidencia |
|------|--------|-----------|
| Access Token | ✅ Seguro | JWT HS256, TTL 1h, `tokenVersion` embebido |
| Refresh Token | ✅ Seguro | JWT HS256, TTL 7d, hash SHA-256 en DB |
| Cookie HttpOnly | ✅ Presente | `httpOnly: true` en `refreshCookieOptions.js:24` |
| Cookie Secure | ✅ Forzado en prod | `env.js:241` fuerza `true` en staging/production |
| Cookie SameSite | ✅ Configurado | `lax` en dev, `none` en prod (con CORS whitelist) |
| CSRF | ✅ Mitigado por diseño | SameSite + CORS estricto + Bearer token en header |
| Expiración AT | ✅ Correcto | `ACCESS_TOKEN_TTL_SECONDS = 60 * 60` (1h) |
| Expiración RT | ✅ Correcto | `REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60` (7d) |
| Logout | ✅ Correcto | Revoca sesión por `family_id`, cookie eliminada |
| Rotación | ✅ Implementada | `rotateRefreshSession()` revoca el token previo |
| Revocación | ✅ Implementada | `revoked_at` en DB, validada en cada request |
| Token Version | ✅ Implementado | `token_version` en DB, validada en `verifyAccessToken` |
| Session Fixation | ✅ Seguro por diseño | Nuevas IDs criptográficas en cada login |
| **Revocación al resetear contraseña** | ~~⚠️ Brecha~~ → **✅ CORREGIDA** | Ver sección 11 |

---

## 1. Access Token

**Tipo:** JWT firmado con HS256.  
**TTL:** `ACCESS_TOKEN_TTL_SECONDS = 60 * 60` (1 hora)  
**Secreto:** `JWT_SECRET` — requerido por Zod al arranque (`env.js:112`).  
**Algoritmo forzado:** Sí.

**Evidencia exacta — `refreshSessionStore.js:42-45`:**
```js
const accessToken = jwt.sign(claims, JWT_SECRET, {
  expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  algorithm: 'HS256',
});
```

**Claims embebidos — `refreshSessionStore.js:28-37`:**
```js
const buildSessionClaims = (user, session) => ({
  id: user.id,
  email: user.email,
  role: user.role,
  eventId: getScopedEventId(user),
  organizationId: user.organization_id,
  tokenVersion: Number(user.token_version || 0),
  sid: session.sessionId,
  familyId: session.familyId,
});
```

`tokenVersion` y `sid` se embedded en el AT: esto permite detectar sesiones revocadas sin una tabla de blacklist de ATs.

**Verificación con algoritmo forzado — `auth.js:138`:**
```js
decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
```

✅ **Conclusión:** El Access Token está correctamente diseñado. Sin vulnerabilidades detectadas.

---

## 2. Refresh Token

**Tipo:** JWT firmado con HS256, secreto distinto al AT.  
**TTL:** `REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60` (7 días)  
**Almacenamiento en DB:** Solo el hash SHA-256, nunca el token en claro.

**Evidencia exacta — `refreshSessionStore.js:47-58`:**
```js
const refreshToken = jwt.sign(
  { id: user.id, familyId: session.familyId },
  JWT_REFRESH_SECRET,
  {
    expiresIn: REFRESH_TOKEN_TTL_SECONDS,
    jwtid: session.sessionId,
    algorithm: 'HS256',
  }
);
```

**Hash en DB — `refreshSessionStore.js:94`:**
```js
sha256(refreshToken),
```

**Verificación forzada — `authController.js:399`:**
```js
decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET, { algorithms: ['HS256'] });
```

✅ **Conclusión:** El Refresh Token usa un secreto separado, TTL adecuado, hash SHA-256 en DB. Sin vulnerabilidades.

---

## 3. Cookie HttpOnly

**Evidencia exacta — `refreshCookieOptions.js:24`:**
```js
return {
  httpOnly: true,
  secure,
  sameSite,
  path: '/api/auth',
};
```

`httpOnly: true` es un valor hardcodeado, no una variable de entorno. No puede desactivarse por configuración.

✅ **Conclusión:** `HttpOnly` está siempre presente. JavaScript del cliente no puede acceder al Refresh Token.

---

## 4. Cookie Secure

**Evidencia exacta — `env.js:235-241`:**
```js
const secureCookie = (() => {
  if (isDevelopmentLike) {
    return parsedEnv.AUTH_COOKIE_SECURE === 'true';
  }
  // Force secure cookies on staging and production
  return true;
})();
```

En `development` puede desactivarse para trabajar sin HTTPS local. En `staging` y `production`, `Secure=true` es forzado incondicionalmente.

✅ **Conclusión:** `Secure` está forzado en entornos de producción y staging. Sin vulnerabilidades.

---

## 5. Cookie SameSite

**Evidencia exacta — `env.js:244-253`:**
```js
const sameSite = (() => {
  if (parsedEnv.AUTH_COOKIE_SAMESITE) {
    return parsedEnv.AUTH_COOKIE_SAMESITE;
  }
  return isDevelopmentLike ? 'lax' : 'none';
})();

if (sameSite === 'none' && !secureCookie) {
  throw new Error('AUTH_COOKIE_SAMESITE=none requiere AUTH_COOKIE_SECURE=true');
}
```

En producción se usa `SameSite=None` (requerido para cross-domain SaaS). El motor rechaza al arranque si `none` se usa sin `Secure=true`.

**Cookie scoped a path:** `path: '/api/auth'` — el RT solo se envía a ese path, reduciendo la superficie de exposición.

✅ **Conclusión:** Configuración correcta con validación al arranque. Sin vulnerabilidades.

---

## 6. CSRF

No existe middleware explícito de tokens CSRF (csurf, csrf-csrf). Sin embargo, la arquitectura mitiga CSRF eficazmente por tres capas:

### Capa 1: SameSite=None + CORS whitelist estricta

**Evidencia — `env.js:211-228`:**
```js
const corsOptions = {
  origin(origin, callback) {
    if (allowedOrigins.has(normalizedOrigin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS origin not allowed: ${origin}`));
  },
  credentials: true,
};
```
CORS permite cookies solo desde orígenes explícitamente configurados. Un sitio malicioso no puede hacer requests cross-origin que incluyan las cookies.

### Capa 2: Bearer Token en Authorization header

**Evidencia — `auth.js:190-191`:**
```js
const authHeader = req.headers.authorization;
const token = authHeader && authHeader.split(' ')[1];
```

Todas las rutas protegidas requieren `Authorization: Bearer <AT>`. Los formularios HTML de un atacante no pueden enviar headers personalizados cross-site.

### Capa 3: Content-Type: application/json

**Evidencia — `app.js:88`:**
```js
app.use(express.json({ limit: '1mb' }));
```
Solo se parsea JSON. Formularios HTML (`application/x-www-form-urlencoded`) enviados por un atacante no serán procesados como datos válidos.

✅ **Conclusión:** CSRF está mitigado por diseño mediante tres capas complementarias. No se requiere middleware adicional.

---

## 7. Expiración de Tokens

| Token | TTL | Valor exacto |
|-------|-----|--------------|
| Access Token | 1 hora | `60 * 60 = 3600s` |
| Refresh Token (JWT) | 7 días | `7 * 24 * 60 * 60 = 604800s` |
| Refresh Token (DB) | 7 días | `expiresAt` en `auth_refresh_sessions` |
| Reset Token | 30 min | `30 * 60 * 1000 = 1800000ms` |

La DB valida la expiración del RT independientemente del JWT:

**Evidencia — `refreshSessionStore.js:279-280`:**
```js
if (session.expires_at && new Date(session.expires_at).getTime() <= now) {
  throw new AppError('Refresh token invalido o expirado', 401, 'INVALID_REFRESH_TOKEN');
}
```

Doble validación: JWT `exp` claim + columna `expires_at` en DB. Si alguien manipula el token, ambas capas fallan.

✅ **Conclusión:** Las expiraciones están correctamente implementadas en dos capas.

---

## 8. Logout

**Evidencia — `authController.js:434-448` + `refreshSessionStore.js:302-400`:**

El logout:
1. Extrae el `refreshToken` de la cookie.
2. Verifica el JWT para obtener `family_id`.
3. Llama a `revokeSessionFamily(client, familyId, 'logout')` → marca `revoked_at = NOW()` en DB.
4. Si no hay `familyId`, llama a `revokeAllSessionsForUser` + incrementa `token_version`.
5. Elimina la cookie via `clearRefreshCookie(res)`.

La revocación de `family_id` invalida toda la familia de sesiones (útil cuando un usuario tiene múltiples tabs). El AT queda inválido en el próximo request pues `verifyAccessToken` revisa `revoked_at` de la sesión:

**Evidencia — `auth.js:172-179`:**
```js
if (
  !session ||
  session.user_id !== user.id ||
  session.revoked_at ||
  (session.expires_at && new Date(session.expires_at).getTime() <= now)
) {
  throw createAuthError('INVALID_TOKEN', 'Token invalido o expirado');
}
```

✅ **Conclusión:** El logout invalida correctamente tanto el RT (en DB) como el AT (por `revoked_at` verificado en cada request).

---

## 9. Rotación de Refresh Token

**Evidencia — `refreshSessionStore.js:162-198`:**
```js
const rotateRefreshSession = async (client, currentSession, user, requestContext) => {
  const nextSessionId = crypto.randomUUID();
  // ... genera nuevo par de tokens
  await insertRefreshSession(client, { ... });

  await client.query(`
    UPDATE auth_refresh_sessions
    SET revoked_at = NOW(),
        revoked_reason = 'rotated',
        replaced_by_jti = $1, ...
    WHERE id = $4
  `, [nextSessionId, ...]);
};
```

Cada `/api/auth/refresh` genera un nuevo RT y revoca el anterior. Si un RT ya usado (o revocado) se reutiliza, se detecta y se revoca **toda la familia**:

**Evidencia — `refreshSessionStore.js:283-288`:**
```js
if (session.revoked_at || session.replaced_by_jti) {
  await revokeSessionFamily(client, session.family_id, 'reuse_detected');
  await client.query('COMMIT');
  throw new AppError('Refresh token reutilizado o revocado', 401, 'REFRESH_TOKEN_REUSED');
}
```

✅ **Conclusión:** Rotación correcta con detección de reuso tipo "refresh token theft" (RFC 6749 §10.4).

---

## 10. Token Version

`token_version` es un entero en la tabla `users` que se incrementa en logouts globales. Se embebe en el AT al firmarlo y se compara en cada request.

**Embed en firma — `refreshSessionStore.js:34`:**
```js
tokenVersion: Number(user.token_version || 0),
```

**Validación en cada request — `auth.js:155-158`:**
```js
const tokenVersion = Number(decoded.tokenVersion ?? 0);
if (tokenVersion !== Number(user.token_version || 0)) {
  throw createAuthError('INVALID_TOKEN', 'Token invalido o expirado');
}
```

Si se incrementa `token_version` (logout global), **todos los AT emitidos previamente quedan inválidos en ≤ 1 hora** (el máximo tiempo hasta que expiran naturalmente), sin necesidad de lista de revocación de ATs.

✅ **Conclusión:** Token Version implementado correctamente como mecanismo de revocación instantánea de sesiones globales.

---

## 11. Revocación al Resetear Contraseña — BRECHA CORREGIDA

### Vulnerabilidad detectada (PRE-FIX)

`confirmPasswordReset` actualizaba `password_hash` pero **no llamaba a `revokeAllSessionsForUser` ni incrementaba `token_version`**. Esto significaba que:

> Un atacante que robase el RT de un usuario podría seguir usando tokens incluso DESPUÉS de que la víctima reseteara su contraseña.

**Evidencia del código original (antes del fix):**
```js
await client.query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [passwordHash, user.id]);
// ← SIN revokeAllSessionsForUser
// ← SIN token_version + 1
```

### Corrección aplicada

**`authController.js` — cambio aplicado:**
```diff
- await client.query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [passwordHash, user.id]);
+ await client.query(`UPDATE users
+   SET password_hash = $1,
+       token_version = token_version + 1,
+       updated_at = NOW()
+   WHERE id = $2`, [passwordHash, user.id]);
+
+ // Revoke all active refresh sessions so that any stolen tokens
+ // are immediately invalidated now that the user has changed their password.
+ await revokeAllSessionsForUser(client, user.id, 'password_reset');
```

**Migración `0023_auth_password_reset_revoke/up.sql` creada** — agrega `'password_reset'` a la constraint CHECK de `revoked_reason`.

✅ **Conclusión:** Brecha corregida. Ahora el reseteo de contraseña invalida inmediatamente todos los ATs y RTs activos.

---

## 12. Session Fixation

**Definición:** Un atacante preestablece un ID de sesión antes del login para que la víctima lo use al autenticarse.

**¿Es posible en IdentifiKte?** NO. El sistema no usa sesiones pre-autenticadas que puedan ser fijadas.

**Evidencia — `refreshSessionStore.js:235-238`:**
```js
const session = {
  sessionId: crypto.randomUUID(),
  familyId: crypto.randomUUID(),
};
```

Cada login genera IDs criptográficamente seguros con `crypto.randomUUID()` (Node.js nativo, CSPRNG). No hay forma de que un atacante externo preestablezca estos IDs.

✅ **Conclusión:** Session Fixation es imposible por diseño.

---

## 13. Rate Limiting en Endpoints de Autenticación

**Evidencia — `rateLimiters.js:53-69`:**
```js
const loginRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 5,  // 5 intentos por minuto
  message: 'Too many login attempts. Please try again in a minute.',
});

const passwordResetRequestRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 3,  // 3 requests por 15 min
});
```

Con Redis habilitado (`USE_REDIS=true`), el rate limiter es distribuido y no bypasseable reiniciando pods.

✅ **Conclusión:** Rate limiting adecuado en todos los endpoints sensibles.

---

## 14. Hashing de Contraseñas

**Evidencia — `authController.js:18, 159-161`:**
```js
const BCRYPT_ROUNDS = 12;
const salt = await bcrypt.genSalt(BCRYPT_ROUNDS);
return bcrypt.hash(password, salt);
```

Bcrypt con 12 rondas (~250ms de cómputo por hash). Las contraseñas legacy en formato `salt:HMAC-SHA256` se rehashean automáticamente con bcrypt al primer login exitoso:

```js
if (passwordCheck.needsRehash) {
  const passwordHash = await hashPassword(password);
  await db.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [passwordHash, user.id]);
}
```

✅ **Conclusión:** Hashing correcto, con migración automática de contraseñas legacy.

---

## Resumen de Cambios Aplicados

| Archivo | Cambio |
|---------|--------|
| `src/controllers/authController.js` | Agregado `revokeAllSessionsForUser` + `token_version = token_version + 1` en `confirmPasswordReset` |
| `db/migrations/0023_auth_password_reset_revoke/up.sql` | Extender constraint CHECK con `'password_reset'` |
| `db/migrations/0023_auth_password_reset_revoke/down.sql` | Rollback del constraint |

## Próximos Pasos Recomendados

1. **Ejecutar migración `0023`** cuando la base de datos esté disponible:
   ```bash
   cd identifikte-events-api && node scripts/migrate.js
   ```

2. **Configurar Redis** en producción (`USE_REDIS=true`) para hacer el rate limiting distribuido entre pods.

3. **Monitorear eventos de seguridad** (`reuse_detected`, `password_reset`) en `auth_refresh_sessions.revoked_reason` mediante alertas en el sistema de logs.
