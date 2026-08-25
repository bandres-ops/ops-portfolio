# Manual del Propietario (SuperAdmin) — IdentifiKte SaaS

Este documento es la guía operativa para el dueño de la plataforma (SuperAdmin). Contiene tanto tareas comerciales (gestión de clientes) como responsabilidades de infraestructura (SRE/DevOps) para mantener la plataforma funcionando sin interrupciones.

---

## 🏢 1. Gestión de Organizaciones (Clientes)

Como SuperAdmin, tú eres el único con los permisos globales para dar de alta o dar de baja a tus clientes B2B.

### Crear una Organización
1. Ingresa a la ruta `/saas-panel` (o tu ruta configurada de SuperAdmin) con tu correo maestro.
2. Ve a la sección **Organizaciones**.
3. Haz clic en **Nueva Organización**.
4. Define el Nombre de la Productora (ej. *Sunset Events*), el límite mensual de tickets y el email del cliente (quien será el Owner de esa organización).
5. El sistema le enviará un correo automático para que el cliente configure su contraseña.

### Cambiar Planes (Upgrades/Límites)
Si un cliente te contacta porque no puede emitir más tickets (alcanzó su límite mensual):
1. Ve a la vista de **Organizaciones**.
2. Haz clic en el botón de edición (`lápiz`) de la organización respectiva.
3. Modifica los límites (`max_events`, `max_tickets_per_month`).
4. Guarda los cambios. El límite se actualiza en tiempo real sin requerir que el cliente cierre sesión.

### Suspender Organizaciones (Falta de Pago o Fraude)
Si un cliente incumple los Términos y Condiciones o adeuda comisiones:
1. En la lista de **Organizaciones**, haz clic en **Suspender** (Icono de 🚫).
2. Se requerirá confirmación. Al suspenderla:
   * Todos los administradores y staff de esa empresa perderán su sesión instantáneamente.
   * Los códigos QR emitidos seguirán siendo válidos (para no perjudicar al comprador final), pero la organización no podrá crear más eventos ni vender tickets nuevos.

### Recuperar Cuentas
Si un Owner (dueño de la organización) pierde acceso a su cuenta o renuncia a la productora y debes transferir la propiedad:
1. Como SuperAdmin, no puedes ver las contraseñas, pero sí puedes forzar un blanqueo.
2. Ingresa al panel de la organización, ve a su pestaña de **Usuarios**.
3. Elimina al usuario viejo, o envíale un link de recuperación manual para resetear el acceso.

---

## 🛠️ 2. Mantenimiento y DevOps

### Restaurar Backups (PostgreSQL)
**Procedimiento actualizado:** los backups productivos se generan desde Neon
mediante GitHub Actions y se almacenan en R2 privado. No usar SSH, Docker ni
este manual para restaurar producción. Seguir únicamente
[`docs/backups-and-restore.md`](../backups-and-restore.md), que exige una base
temporal y rechaza `DATABASE_URL`.
<!-- El bloque histórico de comandos VPS que sigue no es operativo. -->
Consultar el procedimiento canónico enlazado arriba. El restore de prueba
siempre debe apuntar a una DB temporal y nunca arranca la aplicación, workers,
jobs, emails ni pagos.
No ingresar por SSH ni restaurar sobre producción.
No identificar backups en rutas VPS. Usar R2 y el procedimiento temporal de
`docs/backups-and-restore.md`.

### Ver Logs del Servidor
Si un cliente reporta que "algo falla", lo primero es revisar los logs de la API.
```bash
# Ver los últimos 100 eventos en vivo
docker-compose -f docker-compose.prod.yml logs --tail=100 -f api
```
Busca alertas categorizadas como `ERROR` o `FATAL` por el framework de logging (Pino).

---

## 📊 3. Monitoreo de Infraestructura

### Monitorear Sentry (APM y Errores)
No necesitas ver los servidores a mano todo el día.
1. Ingresa a `sentry.io` (o tu instancia de Sentry self-hosted).
2. Mantente atento a la pestaña **Issues**. Sentry agrupa errores repetidos.
3. Si la API se vuelve lenta, revisa la pestaña **Performance / Tracing** para detectar si una consulta a la base de datos se estancó (ej. demora > 2 segundos).

### Monitorear Redis
Redis guarda las sesiones activas, los rate limits y conecta los WebSockets.
1. Para ver el estado de salud de Redis en producción:
   ```bash
   docker exec -it identifikte-redis-1 redis-cli info memory
   ```
2. Si `used_memory_human` se acerca a `256M`, Redis empezará a borrar datos viejos (LRU). Es normal, pero si pasa muy rápido, considera aumentar la RAM en tu `docker-compose.prod.yml`.

### Monitorear PostgreSQL
Si la aplicación se vuelve lenta repentinamente, es posible que el pool de conexiones esté saturado.
1. Revisa el estado de **PgBouncer** (el intermediario de tu base de datos):
   ```bash
   docker exec -it pgbouncer psql -U postgres -p 6432 -c "SHOW POOLS;"
   ```
2. Si la columna `cl_waiting` (clientes esperando conexión) es mayor a 0 constantemente, necesitas aumentar el recurso de tu servidor VPS.

---

## 🚨 4. Respuestas a Incidentes y Ataques

### Resolver Incidencias en Vivo (Downtime)
1. **Caída total (Timeout):** Revisa si la base de datos o Nginx colapsaron: `docker ps`. Si Nginx está abajo, reinícialo.
2. **"Too Many Requests" (429):** Significa que el Rate Limiter actuó. Revisa los logs.
3. **El escáner de QR no funciona:**
   * Pregunta al Staff: "¿Están conectados al Wi-Fi o datos móviles?"
   * Verifica los logs de WebSockets en el backend. Sin Internet, la PWA funciona pero requiere re-sincronizarse.

### Procedimiento ante Ataques (DDoS / Fuerza Bruta)
Si detectas un tráfico anormal (miles de peticiones por segundo tratando de tumbar la API o probar contraseñas de SuperAdmin):
1. **Activar "Under Attack Mode" en Cloudflare:** Ingresa a tu panel de DNS en Cloudflare y activa el modo bajo ataque. Esto exigirá un CAPTCHA invisible a toda petición, frenando los bots de golpe.
2. **Bloquear IPs maliciosas:** Si detectaste la IP atacante en los logs de Nginx, bloquéala desde el firewall de Ubuntu:
   ```bash
   sudo ufw deny from 192.168.1.100
   ```
3. **Reset de Tokens:** Si sospechas que algún cliente filtró su JWT o claves, cambia la variable `JWT_SECRET` en el `.env` y reinicia la API. **Atención:** Esto deslogueará a todas las personas instantáneamente (SuperAdmins, Admins, y Staff). Hazlo solo en extrema emergencia.
