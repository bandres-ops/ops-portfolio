# Runbook de Recuperación ante Desastres (Disaster Recovery)

> HISTÓRICO: este runbook describe la infraestructura VPS/Compose retirada. No usarlo para producción actual. La arquitectura vigente es Cloudflare → Render → Neon PostgreSQL, Upstash Redis, Resend, Cloudflare R2 y Mercado Pago. Consultar `docs/deployment.md` y `docs/backups-and-restore.md`.

**Nivel:** Senior SRE
**Severidad:** Nivel 1 (Pérdida Total o Parcial Crítica)
**Objetivo:** Restauración completa del servicio IdentifiKte SaaS en el menor tiempo posible (RTO) con la menor pérdida de datos posible (RPO).

Este documento es el manual paso a paso que debe seguir el ingeniero de guardia (On-Call) ante un evento catastrófico.

---

## 🛑 Fase 0: Declaración de Incidente y Preparación

1.  **Notificación:** Avisar al equipo directivo y emitir un comunicado de *"Mantenimiento Crítico"* en las redes o página de estado (StatusPage).
2.  **Identificación del Desastre:**
    *   *¿Se quemó el servidor entero?* (Ir a Fase 1).
    *   *¿Se corrompió la base de datos?* (Ir a Fase 2).
    *   *¿Se comprometieron las contraseñas/APIs?* (Ir a Fase 7).

---

## 🌍 Fase 1: Restauración de Servidor Completo (Bare Metal / VPS)

Si el servidor físico/virtual original se perdió irremediablemente:

1.  **Provisionar nuevo servidor:** Levantar una nueva instancia (Ubuntu 22.04 LTS, mínimo 2 vCores, 4GB RAM) en tu proveedor Cloud (AWS/DigitalOcean).
2.  **Instalar dependencias base:**
    ```bash
    sudo apt update && sudo apt upgrade -y
    sudo apt install -y docker.io docker-compose git curl ufw nginx certbot python3-certbot-nginx
    ```
3.  **Clonar el repositorio:**
    ```bash
    git clone https://github.com/tu-organizacion/identifikte.git /opt/identifikte
    cd /opt/identifikte
    ```

---

## 🔑 Fase 2: Restauración de Variables de Entorno (.env)

El archivo `.env` **nunca** está en GitHub por seguridad.

1.  Obtener el backup de los secretos desde la bóveda de contraseñas de la empresa (Ej. 1Password, Bitwarden, AWS Secrets Manager).
2.  Crear el archivo en el servidor:
    ```bash
    nano /opt/identifikte/identifikte-events-api/.env
    ```
3.  Pegar las variables asegurando que los siguientes valores críticos estén intactos:
    *   `DATABASE_URL` (Contraseñas de la DB).
    *   `JWT_SECRET` y `JWT_REFRESH_SECRET` (Evitará invalidar todas las sesiones si se mantienen los mismos).
    *   Credenciales de Cloud Storage (`STORAGE_ACCESS_KEY`).

---

## 🐳 Fase 3: Restauración de Docker Completo

1.  Asegurar que los puertos de firewall estén cerrados al exterior temporalmente mientras se restaura (solo abrir SSH).
2.  Levantar la infraestructura vacía:
    ```bash
    cd /opt/identifikte
    docker-compose -f docker-compose.prod.yml up -d
    ```
3.  Verificar que los contenedores base (DB, Redis, API) estén corriendo: `docker ps`.

---

## 🐘 Fase 4: Restauración de PostgreSQL desde Backup

**Si la base de datos está corrupta o el servidor es nuevo:**

1.  **Obtener el Backup (SQL Dump):** Descargar el último `.sql` o `.dump` desde el almacenamiento off-site (S3/R2).
    *   *Ejemplo:* `identifikte_backup_20260702.dump`
2.  **Copiar el backup al contenedor de DB:**
    ```bash
    docker cp identifikte_backup_20260702.dump identifikte-db-1:/tmp/backup.dump
    ```
3.  **Restaurar los datos (Usando scripts automatizados):**
    IdentifiKte provee scripts SRE automatizados que se encargan de validar parámetros, desconectar sesiones activas, recrear el esquema y restaurar los datos mostrando el progreso.
    
    *En Linux/macOS:*
    ```bash
    cd /opt/identifikte/identifikte-events-api/scripts
    chmod +x restore.sh
    ./restore.sh -f /tmp/backup.dump -h localhost -p 5432 -U postgres -d identifikte -W tu_password
    ```

    *En Windows (PowerShell):*
    ```powershell
    cd \ruta\a\identifikte\identifikte-events-api\scripts
    .\restore.ps1 -BackupFile "C:\temp\backup.dump" -DbHost "localhost" -DbPort "5432" -DbUser "postgres" -DbName "identifikte" -DbPass "tu_password"
    ```

    *Nota:* El script guardará los logs de la restauración en `restore_progress.log`.
4.  **Verificar el resultado:** Consulte el [Manual de Verificación de Restauración](manuals/RESTORE_VERIFICATION.md) para confirmar el éxito del proceso.

---

## 🔴 Fase 5: Restauración de Redis

Redis en este sistema opera como un mecanismo de estado volátil (Rate Limiting, Pub/Sub para WebSockets).

1.  **Pérdida Crítica:** La caída de Redis no causa pérdida de datos transaccionales, pero desconecta temporalmente a los WebSockets.
2.  **Restauración:**
    Si Redis fue corrompido, simplemente reinicie el contenedor. El archivo `.aof` podría borrarse sin peligro (a costa de perder la memoria temporal de Rate Limiting).
    ```bash
    docker-compose -f docker-compose.prod.yml restart redis
    ```

---

## 📁 Fase 6: Restauración de Uploads (Imágenes/QR)

IdentifiKte utiliza un Adapter Pattern para el Storage.

*   **Si se usa Local Storage (`STORAGE_PROVIDER=local`):**
    1. Descargar la carpeta de backups de uploads desde el almacenamiento off-site.
    2. Colocarla en `/opt/identifikte/identifikte-events-api/uploads`.
*   **Si se usa AWS S3 o Cloudflare R2 (`STORAGE_PROVIDER=r2|s3`):**
    1. No hay necesidad de restaurar localmente. Asegúrese de que las variables de entorno (`STORAGE_ENDPOINT`, credenciales) en la Fase 2 sean correctas. La API recuperará las imágenes automáticamente desde la nube.

---

## 🌐 Fase 7: Restauración de Dominio y SSL

Si el servidor cambió de IP Pública:

1.  **Dominio:** Ingresar al proveedor DNS (Cloudflare, Route53, GoDaddy) y cambiar el registro `A` de `api.identifikte.com` apuntando a la **nueva IP del servidor**.
2.  **Configurar Nginx (Reverse Proxy):**
    Asegurar que el bloque del servidor apunte al puerto 3000 local.
3.  **Renovar/Restaurar SSL (Certbot):**
    Si no tiene copia de los certificados antiguos, simplemente genere unos nuevos gratuitamente:
    ```bash
    sudo certbot --nginx -d api.identifikte.com -d www.identifikte.com
    ```
    *Nota: La propagación de DNS puede demorar minutos u horas.*

---

## 💸 Fase 8: Restauración de APIs de Terceros (MercadoPago y Resend)

Si la caída se debió a un hackeo o fuga de credenciales (`.env` expuesto):

1.  **Resend (Mailing):**
    *   Entrar al dashboard de Resend.
    *   Revocar el API Key comprometida.
    *   Generar un nuevo API Key.
    *   Actualizar `RESEND_API_KEY` en el `.env` del servidor.
2.  **MercadoPago (Cobros):**
    *   Entrar a la cuenta de desarrollador de MercadoPago.
    *   Renovar el `Access Token` y `Public Key`.
    *   Reconfigurar las URLs de **Webhooks** en el panel de MercadoPago para asegurarse que apunten al dominio actual (ej. `https://api.identifikte.com/api/public/payments/mercadopago/webhook`).
    *   Actualizar las variables en el `.env`.
3.  **Aplicar cambios:**
    ```bash
    docker-compose -f docker-compose.prod.yml restart api
    ```

---

## ✅ Fase 9: Verificación Final (Sanity Check)

1.  **Ping a la API:** Hacer una petición `GET` a `https://api.identifikte.com/api/public/health` (Esperado: 200 OK).
2.  **Logins:** Intentar loguearse como SuperAdmin y como Organizador.
3.  **Conectividad DB:** Crear un ticket de prueba para validar escrituras.
4.  **Emisión de Correos:** Enviar correo de prueba para confirmar conexión con Resend.
5.  **Abrir Tráfico:** Restablecer las reglas de UFW para habilitar 80 y 443 al público general y comunicar el "Fin de Incidente".
