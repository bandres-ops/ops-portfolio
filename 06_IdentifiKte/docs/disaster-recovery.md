# Disaster Recovery - PostgreSQL

## Objetivo

La estrategia de recuperacion para PostgreSQL busca mantener:

- backup diario
- retencion de 30 dias
- compresion nativa
- restauracion reproducible y documentada
- verificacion automatica de integridad y restore de prueba

Los backups se generan con `pg_dump` en formato custom y se restauran con `pg_restore`.
Cada backup nuevo genera ademas un checksum `sha256` y un manifiesto JSON para trazabilidad.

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
npm run db:backup:verify
npm run db:backup:list
npm run db:backup:prune
npm run db:restore -- backups/identifikte-production-2026-06-20T02-00-00Z.dump
```

`npm run db:backup` crea un backup nuevo, escribe `sha256` y manifiesto, verifica la legibilidad del archivo y luego elimina los archivos que superan el periodo de retencion.
`npm run db:backup:verify` valida checksum y legibilidad de un backup existente, o del mas reciente si no se pasa ruta.
Ese comando es el que se debe programar para ejecutarse una vez por dia.

## Automatizacion en GitHub Actions

El workflow [`.github/workflows/postgres-backup.yml`](../.github/workflows/postgres-backup.yml) ejecuta la rutina de backups de forma programada:

- corre todos los dias a las `02:00 UTC`
- acepta ejecucion manual con `workflow_dispatch`
- usa `BACKUP_DATABASE_URL` como origen y `RESTORE_DATABASE_URL` para la verificacion de restauracion
- aplica retencion configurable con `BACKUP_RETENTION_DAYS`
- guarda el backup, el checksum, el manifiesto y los logs como artifact
- restaura el dump en una base temporal para comprobar que el archivo se puede recuperar de punta a punta

Configuracion esperada en GitHub:

- `secrets.BACKUP_DATABASE_URL`: conexion al origen real del backup
- `vars.BACKUP_RETENTION_DAYS`: retencion local y del flujo, opcional
- `vars.BACKUP_COMPRESSION_LEVEL`: compresion nativa, opcional
- `vars.BACKUP_NAME_PREFIX`: prefijo personalizado, opcional

Los logs de ejecucion quedan en la pestaña de Actions y tambien dentro del artifact en `logs/`.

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
4. Si queres validar integridad antes de restaurar, ejecuta:

```bash
npm run db:backup:verify -- backups/identifikte-production-2026-06-20T02-00-00Z.dump
```

5. Ejecutar el restore:

```bash
npm run db:restore -- backups/identifikte-production-2026-06-20T02-00-00Z.dump
```

6. Verificar que la restauracion finalizo sin errores.
7. Ejecutar `npm run db:migrate:status` y, si hay migraciones pendientes para la version actual de la aplicacion, aplicar `npm run db:migrate`.
8. Levantar la API y hacer una verificacion funcional basica.

### Restaurar sobre una base nueva

Si la base de destino no existe, crearla antes de correr `pg_restore`. El comando de restauracion usa `--clean` e `--if-exists`, por lo que espera un destino preparado para recibir el contenido del backup.

### Restaurar desde el artifact de Actions

1. Abrir la ejecucion diaria en GitHub Actions.
2. Descargar el artifact `postgres-backup-<entorno>-<run-id>`.
3. Ubicar el archivo `.dump` dentro del artifact descargado.
4. Definir `RESTORE_DATABASE_URL` apuntando a la base destino.
5. Ejecutar `npm run db:restore -- <archivo.dump>`.
6. Repetir el chequeo de migraciones y validacion funcional.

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
- Mantener una copia del workflow y del artifact fuera de GitHub si necesitas retencion mas larga que la disponible en Actions.
