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

Cada backup usa fecha UTC, GitHub run ID e intento para evitar colisiones entre ejecuciones:

```text
identifikte-backup-YYYY-MM-DDTHH-MM-SSZ-RUN_ID-ATTEMPT.dump
identifikte-backup-YYYY-MM-DDTHH-MM-SSZ-RUN_ID-ATTEMPT.dump.sha256
```

El workflow falla si `pg_dump`, la validación, el checksum o cualquiera de los uploads/`head-object` falla. No usa `continue-on-error`.

## Variables y secretos

Los jobs se restringen a `bandres-ops/ops-portfolio`, rama `main`. No hay
triggers de PR/push en los jobs operativos. El cron sólo pertenece al backup;
el restore sigue siendo exclusivamente manual. Los YAML activos están en la
raíz del repositorio; las copias anidadas anteriores se retiraron.

Crear los GitHub Environments `identifikte-backups` e
`identifikte-restore-test`, con despliegues permitidos sólo desde `main`.
Configurar los siguientes secrets con valores del proyecto Identifikte:

| Secret | Environment | Uso |
| --- | --- | --- |
| `IDENTIFIKTE_BACKUP_DATABASE_URL` | identifikte-backups | PostgreSQL remoto de Identifikte, conexión directa Neon, TLS `sslmode=require` o más estricto; rol con permisos de lectura suficientes para pg_dump |
| `IDENTIFIKTE_R2_ACCOUNT_ID` | ambos | Cuenta Cloudflare que contiene el bucket privado designado |
| `IDENTIFIKTE_R2_BUCKET_NAME` | ambos | Bucket privado de backups de Identifikte; el mismo en ambos entornos |
| `IDENTIFIKTE_R2_BACKUP_ACCESS_KEY_ID` y `IDENTIFIKTE_R2_BACKUP_SECRET_ACCESS_KEY` | identifikte-backups | Credencial R2 limitada a escritura de objetos nuevos y lectura de metadatos en ese bucket |
| `IDENTIFIKTE_R2_RESTORE_ACCESS_KEY_ID` y `IDENTIFIKTE_R2_RESTORE_SECRET_ACCESS_KEY` | identifikte-restore-test | Credencial independiente, sólo lectura/listado para el bucket de Identifikte |

Los nombres genéricos anteriores (`R2_*`, `BACKUP_DATABASE_URL`) no se reutilizan
como fallback: en un monorepo podrían corresponder a otro proyecto. El script
valida formato y coherencia del endpoint; no puede demostrar que un bucket o una
base pertenezcan al proyecto sin comprobar la configuración externa.

`workflow_dispatch` ofrece `validation_only=true` por defecto en ambos workflows.
Ese modo verifica la configuración y los guards locales, sin conectarse a Neon,
sin descargar/subir objetos y sin ejecutar pg_dump ni restaurar. Para una
operación real un operador debe seleccionar explícitamente `false`; el cron
habilita el backup real. El servicio PostgreSQL efímero del restore se provisiona
por GitHub incluso en modo validación, pero no se restaura ni consulta.

Se conserva `contents: read`, checkout sin credenciales persistentes y el guard
existente de destino de restore. Las ejecuciones tienen timeout y concurrencia
sin cancelar una operación en curso. Los uploads usan `put-object` con
`--if-none-match '*'`, además de claves únicas: ante una colisión fallan en vez
de sobrescribir. Si falla el sidecar puede quedar un objeto incompleto; no se
borra ni se sobrescribe para reintentar. La siguiente ejecución usa otra clave.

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

`.github/workflows/postgres-restore-test.yml` permite seleccionar un object key
de R2 o usar el backup más reciente. Cada job crea un servicio PostgreSQL
efímero local y fija `RESTORE_DATABASE_URL` a ese servicio. No requiere un
secret de URL de destino. El workflow descarga el dump y su checksum, valida
ambos, restaura y comprueba el schema.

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

El script rechaza esos casos y exige confirmación explícita de destino temporal, pero la responsabilidad final sigue siendo del operador que configura `RESTORE_DATABASE_URL`.


## Configuración externa pendiente y alcance de la validación F07

- Publicar los workflows en la rama `main` para que GitHub los descubra; no se
  realizó push ni dispatch durante esta corrección.
- Habilitar GitHub Actions y permitir acciones checkout/setup-node, runners
  ubuntu-24.04, acceso a Neon/R2 y descargas de herramientas. Revisar restricciones
  de red/organización y de rama/environment.
- Crear los Environments y secrets anteriores. Confirmar que la URL es la base
  correcta de Identifikte, que el account ID y bucket designados son correctos,
  que el bucket es privado y que las credenciales tienen los permisos mínimos.
  Los valores reales no están en el repositorio y no se inspeccionaron.
- Configurar aprobaciones para el restore. Si se agregan revisores obligatorios
  al environment de backup, cada backup programado quedará esperando aprobación;
  decidirlo de acuerdo con la operación diaria requerida.
- Confirmar versión de PostgreSQL en Neon frente al cliente 16 y comprobar la
  disponibilidad de AWS CLI v2 del runner con soporte de `--if-none-match` y de
  esa precondición en R2. No se probó el destino remoto.
- Configurar Lifecycle, monitoreo de fallos, notificaciones, retención y alertas
  por ausencia de backups. El cron de Actions puede retrasarse y depende de que
  el workflow esté habilitado en la rama por defecto; no garantiza RPO exacto.

La validación local de F07 analiza YAML/expresiones con actionlint, sintaxis de
los fragmentos Bash y pruebas de guards/configuración con datos sintéticos. El
workflow adicional `identifikte-backup-validation.yml` conserva esas pruebas en
PR/push y ofrece disparador manual, sin secretos ni acceso a servicios.
No se ejecutó pg_dump, upload, download ni restore para validar esta corrección.
**Workflow validado no equivale a backup real comprobado.** Tampoco se comprobó
un restore real, ni se midió RTO. La pertenencia de los recursos y los permisos
remotos quedan pendientes de comprobación operativa por un operador autorizado.
