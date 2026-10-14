# Backups y restore seguro de IdentifiKTe

## Arquitectura actual

IdentifiKTe mantiene dos capas:

1. Recuperación propia de Neon para la base PostgreSQL productiva.
2. Un `pg_dump` independiente diario almacenado en un bucket privado de Cloudflare R2.

No se restaura sobre Neon productivo desde estos workflows y no se inicia la aplicación durante una prueba de restore.

## Backup diario

El workflow `.github/workflows/postgres-backup-r2.yml` corre diariamente a las 02:00 UTC y también puede ejecutarse manualmente.

El flujo es:

```text
BACKUP_DATABASE_URL (Neon)
        ↓
pg_dump --format=custom --no-owner --no-privileges
        ↓
validación de archivo + pg_restore --list
        ↓
SHA-256 sidecar
        ↓
Cloudflare R2 mediante S3 API privada
```

Cada backup usa un nombre UTC único:

```text
identifikte-backup-YYYY-MM-DDTHH-MM-SSZ.dump
identifikte-backup-YYYY-MM-DDTHH-MM-SSZ.dump.sha256
```

El workflow falla si `pg_dump`, la validación, el checksum o cualquiera de los uploads/`head-object` falla. No usa `continue-on-error`.

## Variables y secretos

El workflow usa únicamente secrets de GitHub Actions:

- `BACKUP_DATABASE_URL`
- `R2_ACCOUNT_ID`
- `R2_BUCKET_NAME`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`

No se imprimen URLs de base, tokens ni credenciales. El bucket R2 debe permanecer sin acceso público.

## Verificación local de un dump

Con `pg_restore` instalado:

```bash
cd 06_IdentifiKte/identifikte-events-api
sha256sum backup.dump > backup.dump.sha256
npm run db:backup:verify -- backup.dump backup.dump.sha256
```

La salida exitosa es `BACKUP_VALID`. La verificación comprueba:

- archivo existente y no vacío;
- SHA-256 coincidente;
- dump legible mediante `pg_restore --list`.

## Restore test

El restore debe apuntar a una base temporal o de testing ya preparada. El script exige simultáneamente:

```text
RESTORE_TARGET_ENV=test
RESTORE_CONFIRMATION=RESTORE_TO_TEMPORARY_DB
RESTORE_DATABASE_URL explícita en PostgreSQL, loopback, puerto explícito
usuario testuser o postgres_test
nombre exacto: identifikte_ephemeral_restore_<purpose>_test
```

Ejemplo:

```bash
cd 06_IdentifiKte/identifikte-events-api
set RESTORE_DATABASE_URL=postgresql://testuser:REPLACE_ME@127.0.0.1:5433/identifikte_ephemeral_restore_local_test
set RESTORE_TARGET_ENV=test
set RESTORE_CONFIRMATION=RESTORE_TO_TEMPORARY_DB
npm run db:restore:test -- --backup C:\backups\backup.dump --checksum C:\backups\backup.dump.sha256
```

En Linux/macOS se usan `export` en lugar de `set`.

El workflow de GitHub crea un PostgreSQL efímero para cada ejecución. El guard
rechaza destinos remotos y compara host, puerto, base y usuario normalizados
contra DATABASE_URL, PRODUCTION_DATABASE_URL, STAGING_DATABASE_URL,
PRIMARY_DATABASE_URL y RENDER_DATABASE_URL cuando estén definidas. Nunca usar
un destino compartido o existente.

El proceso ejecuta `pg_restore` con `--clean --if-exists --no-owner --no-privileges` únicamente contra ese destino permitido y valida, sin imprimir datos, que existan:

```text
organizations
events
registrations
users
plans
schema_migrations
```

La prueba no arranca Render, la API, workers, Redis, Resend, Mercado Pago ni jobs.

## Workflow manual

`.github/workflows/postgres-restore-test.yml` permite seleccionar un object key de R2 o usar el backup más reciente.

Requiere el secret:

```text
RESTORE_TEST_DATABASE_URL
```

Ese secret debe apuntar a una base temporal/disposable, nunca a producción. El workflow descarga el dump y su checksum desde R2, valida ambos, restaura y comprueba el schema.

## Retención

El workflow no borra objetos manualmente ni guarda una segunda copia local. La
retención debe resolverse con una regla Lifecycle privada de R2, limitada al
prefijo de backups, por ejemplo:

```text
prefijo: identifikte-backup-
acción: expiración configurable (por ejemplo 90 días)
```

La regla debe conservar también los sidecars `.sha256` durante el mismo período
y no debe aplicarse al resto del bucket. La duración exacta no está fijada por
el repositorio: debe aprobarse y configurarse en Cloudflare. Hasta que exista
esa regla, la retención productiva es `NOT DETERMINABLE FROM REPOSITORY` y no se
debe afirmar que hay borrado automático.

## RPO/RTO orientativo

- RPO externo: hasta aproximadamente 24 horas, porque el backup es diario. La recuperación propia de Neon puede ofrecer un punto más reciente según el plan y la configuración activa.
- RTO: no está medido en este repositorio. Incluye descargar el dump, verificar checksum, restaurar con `pg_restore` y validar el schema; debe medirse con un backup real en la base temporal.

## Advertencia crítica

**NUNCA ejecutar un restore de prueba contra Neon productivo ni contra `DATABASE_URL`.**

El script rechaza esos casos y exige confirmación explícita de destino temporal, pero la responsabilidad final sigue siendo del operador que configura `RESTORE_TEST_DATABASE_URL`.
