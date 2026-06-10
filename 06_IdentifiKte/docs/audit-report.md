Hallazgos críticos
SQL injection en el listado de inscripciones: sort llega desde req.query y se inserta directamente en ORDER BY r.${sort} DESC en adminController.js (line 35). Un atacante puede forzar SQL arbitrario, exfiltrar datos o provocar fallos graves en la consulta.
Socket.IO está abierto sin autenticación real y con room join controlado por el cliente en index.js (line 40). Cualquier origen puede conectar por el CORS *, unirse a event:${eventId} y emitir staff:update-location para falsificar ubicaciones o escuchar datos sensibles de un evento.
El RBAC de eventos está incompleto y permite escalada de privilegios dentro del evento. En routes/admin.js (line 7) solo se valida pertenencia al evento, no permisos por acción, y en middleware/auth.js (line 37) requireEventAccess solo comprueba staff activo. Resultado: cualquier staff activo puede listar, modificar y desactivar recursos de ese evento, aunque la tabla staff.permissions exista.
Hallazgos importantes
Los usuarios admin están mal modelados en el login y pueden quedar bloqueados de sus eventos. En authController.js (line 46) el token solo hereda event_id desde staff; un admin puro recibe eventId: null, y luego requireEventAccess lo rechaza en middleware/auth.js (line 43). Esto rompe el flujo esperado de administración.
El almacenamiento de contraseñas es débil. En authController.js (line 10) se usa HMAC-SHA256 de una sola pasada con sal aleatoria, no un hash adaptativo como bcrypt/argon2. Si la base se filtra, el cracking offline será mucho más viable de lo debido.
No hay revocación real de refresh tokens. logout es un no-op en authController.js (line 112) y refresh acepta cualquier token válido hasta que expire en authController.js (line 85). Un refresh token robado sigue sirviendo durante 7 días.
Falta validación estructurada de entrada y límites de tamaño. En adminController.js (line 8), superadminController.js (line 94) y staffController.js (line 38) solo se comprueba presencia de campos, no tipos, rangos ni enums. Además, page y limit no están acotados, lo que abre la puerta a consultas pesadas y datos inconsistentes.
La migración depende de gen_random_uuid() pero no veo inicialización de la extensión requerida. En 001_initial_schema.sql (line 3) se usa gen_random_uuid() en varias tablas, pero no aparece CREATE EXTENSION pgcrypto;. En una base nueva, el despliegue puede fallar.
El modelo de datos acepta valores libres donde deberían existir restricciones fuertes. En 001_initial_schema.sql (line 7) role, status y otros campos críticos son VARCHAR sin CHECK ni ENUM. Si la validación de app falla, la base puede quedar con estados inválidos.
Hallazgos menores
El manejador global de errores expone err.message al cliente y loguea stacks completos con console.error en errorHandler.js (line 3). Eso puede filtrar detalles internos cuando ocurre un error no previsto.
Varios endpoints mutantes devuelven éxito aunque no hayan modificado nada. Por ejemplo, cancelRegistration en adminController.js (line 98) y removeStaff en staffController.js (line 106) no verifican rowCount.
Hay deuda operativa visible: no hay rate limiting, no hay logging estructurado, no hay .env.example y no hay validación de variables obligatorias al arrancar. Eso encaja con el estado pendiente indicado en PROJECT_STATE.md y deja el backend más frágil en despliegue y observabilidad.
Prioridad recomendada
Corregir ya el SQL injection del sort y cerrar Socket.IO con autenticación y autorización real.
Reparar el modelo de autorización de eventos para que staff.permissions y los roles se hagan cumplir por endpoint.
Arreglar el flujo de admin para que pueda acceder a sus eventos sin depender de un staff row.
Sustituir el hash de contraseñas por bcrypt o argon2 y añadir revocación/rotación de refresh tokens.
Añadir validación de entrada, límites de paginación y restricciones de esquema en PostgreSQL.
Cerrar la deuda de despliegue: extensión pgcrypto, rate limiting, pino, .env.example y validación de env al boot.