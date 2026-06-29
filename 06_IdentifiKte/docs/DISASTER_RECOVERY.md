# Plan de Recuperación ante Desastres (Disaster Recovery)

Este documento describe los procedimientos operativos estándar para la protección de datos, mitigación y recuperación manual de los servicios clave del sistema **IdentifiKte** en caso de caídas catastróficas.

---

## 1. Backups de Base de Datos (PostgreSQL)

La API cuenta con una suite completa de scripts integrados para respaldar la base de datos de manera automatizada o manual. Soporta compresión nativa, retención cíclica y validación con sumas criptográficas (SHA-256).

> [!NOTE]
> Durante la auditoría, se detectó y corrigió el `Dockerfile` de la API para incluir `postgresql-client`, permitiendo que los comandos de backup se ejecuten de manera aislada y segura dentro del contenedor Node sin depender del host físico.

### Generar un Respaldo Manual
Para tomar un snapshot (snapshot comprimido tipo custom, `.dump`) en el momento:
```bash
docker compose exec api npm run db:backup
```
*Salida esperada:* El sistema reportará el peso del archivo, el checksum generado y si se eliminaron backups antiguos por política de retención (default: 30 días).

### Consultar Backups Disponibles e Integridad
Para ver el listado de archivos disponibles para restaurar:
```bash
docker compose exec api npm run db:backup:list
```

Para forzar la validación (checksum e integridad `pg_restore --list`) del último backup:
```bash
docker compose exec api npm run db:backup:verify
```

---

## 2. Restauración de Datos (Restore)

> [!WARNING]
> La restauración de una base de datos sobrescribirá los datos actuales. Asegúrate de ejecutar un backup de precaución antes de restaurar estados previos, incluso si el entorno está fallando.

### Pasos para Restaurar:
1. **Identificar el archivo objetivo:** Ejecuta `npm run db:backup:list` para copiar la ruta o nombre del `.dump`.
2. **Ejecutar la restauración:** 
   ```bash
   docker compose exec api npm run db:restore backups/nombre_del_backup.dump
   ```
3. **Comportamiento Seguro:** El script utiliza la bandera `--single-transaction`, por lo que si hay un error a mitad de la importación, PostgreSQL descartará los cambios parciales manteniendo la BD intacta.

---

## 3. Reinicio de Servicios Individuales

La infraestructura es tolerante a reinicios individuales. Puedes reiniciar contenedores en producción sin afectar la lógica de los demás servicios.

### Reinicio de la API (Node.js)
El servicio API carece de estado (Stateless), por lo que un reinicio no provoca pérdida de sesión.
```bash
docker compose restart api
```
*Impacto:* Las peticiones en tránsito fallarán momentáneamente. Los clientes (Ej. Panel de Administrador) se reconectarán automáticamente cuando el servicio esté en línea.

### Reinicio de Caché y Rate Limits (Redis)
Redis almacena limitadores de tráfico y el puente del Socket.IO.
```bash
docker compose restart redis
```
*Impacto:*
*   Los bloqueos de **Rate Limiting** se resetearán, permitiendo un flujo virgen de tráfico.
*   Los clientes conectados por código QR (Socket.IO) se desconectarán brevemente y se auto-reconectarán tras ~2-5 segundos sin intervención del usuario.

### Reinicio de PostgreSQL
Si la DB se encuentra bloqueada por operaciones infinitas, puedes forzar su reinicio.
```bash
docker compose restart db
```
*Impacto:* 
*   Todas las consultas en curso serán abortadas (`ECONNREFUSED` / `500 Internal Error`).
*   La API de Node.js atrapará el error de desconexión sin hacer *crash* de memoria, recuperando el pool de conexiones de forma natural tan pronto como PostgreSQL acepte peticiones en el puerto 5432.
