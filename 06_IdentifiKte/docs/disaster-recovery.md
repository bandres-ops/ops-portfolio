# Disaster Recovery - PostgreSQL

## Objetivo

La estrategia de recuperacion para PostgreSQL busca mantener:

- backup diario
- retencion de 30 dias
- compresion nativa
- restauracion reproducible y documentada

Los backups se generan con `pg_dump` en formato custom y se restauran con `pg_restore`.

## Variables por entorno

| Variable | Descripcion | Valor sugerido |
| --- | --- | --- |
| `BACKUP_DATABASE_URL` | Conexion usada para extraer el backup. Puede apuntar a una replica o a un usuario dedicado. | Si no se define, se usa `DATABASE_URL`. |
| `RESTORE_DATABASE_URL` | Conexion destino para la restauracion. | Si no se define, se usa `DATABASE_URL`. |
| `BACKUP_DIR` | Directorio donde se guardan los archivos `.dump`. | `./backups/<entorno>` |
| `BACKUP_RETENTION_DAYS` | Dias a conservar antes de limpiar backups antiguos. | `30` |
| `BACKUP_COMPRESSION_LEVEL` | Nivel de compresion de `pg_dump` entre `0` y `9`. | `6` |
| `BACKUP_NAME_PREFIX` | Prefijo del archivo de backup. | `identifikte-<entorno>` |
| `PG_DUMP_PATH` | Binario usado para generar el backup. | `pg_dump` |
| `PG_RESTORE_PATH` | Binario usado para restaurar el backup. | `pg_restore` |

## Scripts automaticos

El backend expone estos comandos:

```bash
npm run db:backup
npm run db:backup:list
npm run db:backup:prune
npm run db:restore -- backups/identifikte-production-2026-06-20T02-00-00Z.dump
```

`npm run db:backup` crea un backup nuevo y luego elimina los archivos que superan el periodo de retencion.
Ese comando es el que se debe programar para ejecutarse una vez por dia.

### Ejemplo en cron

```cron
0 2 * * * cd /srv/identifikte/identifikte-events-api && npm run db:backup >> /var/log/identifikte-db-backup.log 2>&1
```

### Ejemplo en Task Scheduler

- Programa una tarea diaria que ejecute `cmd /c npm run db:backup` dentro de `identifikte-events-api`.
- Configura la tarea para usar el entorno correcto (`development`, `staging` o `production`).
- Asegurate de que `pg_dump.exe` y `pg_restore.exe` esten disponibles en `PATH` o definidos por variable de entorno.

## Restauracion

### Restaurar en un entorno limpio

1. Detener la API y cualquier proceso que escriba en la base.
2. Crear una base vacia de destino.
3. Definir `RESTORE_DATABASE_URL` o dejar `DATABASE_URL` apuntando al destino.
4. Ejecutar el restore:

```bash
npm run db:restore -- backups/identifikte-production-2026-06-20T02-00-00Z.dump
```

5. Verificar que la restauracion finalizo sin errores.
6. Ejecutar `npm run db:migrate:status` y, si hay migraciones pendientes para la version actual de la aplicacion, aplicar `npm run db:migrate`.
7. Levantar la API y hacer una verificacion funcional basica.

### Restaurar sobre una base nueva

Si la base de destino no existe, crearla antes de correr `pg_restore`. El comando de restauracion usa `--clean` e `--if-exists`, por lo que espera un destino preparado para recibir el contenido del backup.

## Procedimiento ante desastre

### Caida completa de la base

1. Congelar escrituras en la aplicacion.
2. Aprovisionar una instancia PostgreSQL nueva o vacia.
3. Restaurar el ultimo backup disponible.
4. Aplicar migraciones pendientes si corresponde.
5. Validar login, flujo principal y exportaciones.
6. Reabrir el trafico hacia la API.

### Corrupcion o borrado accidental

1. Identificar la hora exacta del incidente.
2. Elegir el backup mas reciente anterior al evento.
3. Restaurar en una base vacia.
4. Confirmar integridad funcional antes de cambiar produccion.

### Objetivos operativos

- `RPO`: hasta 24 horas, porque el backup corre una vez por dia.
- `RTO`: depende del tamano de la base y del tiempo de restauracion de PostgreSQL en el entorno de destino.

## Buenas practicas

- Guardar los backups fuera del arbol de despliegue cuando sea posible.
- Verificar periodicamente una restauracion en un entorno de prueba.
- Mantener `pg_dump` y `pg_restore` en versiones compatibles con el servidor PostgreSQL.
- Usar `BACKUP_DATABASE_URL` con permisos de solo lectura cuando el proveedor lo permita.
- Supervisar el log del job diario para detectar backups fallidos antes de necesitar restauracion.
