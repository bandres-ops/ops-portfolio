# Legacy migration compatibility: 038/039/040

## Qué pasó

El runner histórico aceptaba únicamente directorios con prefijo moderno de
cuatro dígitos (`NNNN_description`). Por eso los directorios desplegados
`038_financial_redesign`, `039_simplify_plans` y `040_registration_modes` no
formaban parte del catálogo normal.

Los nombres ya forman parte de la identidad histórica de la base de datos y
no deben renombrarse.

## Cómo funciona actualmente

`scripts/migrationCatalog.js` contiene el catálogo explícito
`LEGACY_MIGRATION_COMPATIBILITY`. La discovery acepta únicamente esos tres
nombres históricos de tres dígitos; las migraciones nuevas deben usar
`NNNN_description`.

El flujo es:

```text
filesystem → discovery → catálogo normalizado → orden determinista
→ migration history → checksum → disposición legacy → apply/supersede
```

El orden se calcula por secuencia numérica y nombre. En el repositorio actual,
la ventana relevante queda ordenada así:

```text
0037_cashless_wallets
038_financial_redesign
039_simplify_plans
040_registration_modes
0041_export_jobs
```

El catálogo permite compartir secuencia únicamente para las parejas históricas
conocidas `0038/038`, `0039/039` y `0040/040`. Una nueva colisión, por ejemplo
`0040_new_feature` junto a `040_registration_modes`, detiene el discovery con
un error explícito.

## Apply y supersede

| Migration | Comportamiento |
|---|---|
| `038_financial_redesign` | Se registra como `superseded`; su backfill financiero irreversible no se ejecuta automáticamente. |
| `039_simplify_plans` | Se aplica solo si faltan sus estructuras; si ya existen `event_entitlements`, `plan_code` y `billing_mode`, se registra como `superseded`. |
| `040_registration_modes` | Se registra como `superseded` si `events_base.registration_mode` existe; si faltan la columna y hay eventos, falla para revisión manual; en una base vacía puede aplicarse. |

### Rollback y registros `SUPERSEDED`

Un registro `SUPERSEDED` es evidencia histórica de que la migración fue
considerada deliberadamente no aplicada. Por eso nunca es elegible para
rollback: `migrate down` y `migrate reset` solo ejecutan `down.sql` de
migraciones con estado real `APPLIED`. Los registros superseded se conservan y
no cuentan dentro de `down N`.

Si el estado de un registro no puede determinarse, el runner falla de forma
segura antes de ejecutar SQL de rollback. No se deben eliminar ni modificar
manualmente filas de `schema_migrations`.

La decisión depende del estado concreto de la base y no solo de que exista una
migración posterior.

## Checksum e historial

Las tres migraciones usan la misma validación que las modernas:

```text
aplicada + checksum diferente → error de drift → deploy detenido
```

`db:migrate` no actualiza checksums. La reconciliación, si fuera legítima,
continúa siendo una operación manual explícita mediante
`reconcile-checksum`, con checksum esperado y motivo.

## Qué no hacer

- No renombrar `038/039/040`.
- No editar su `up.sql` o `down.sql` una vez desplegados.
- No copiar su DDL a una migration nueva.
- No alterar manualmente `schema_migrations`.
- No reaplicar su SQL a ciegas.
- No crear migrations vacías para rellenar huecos numéricos.

## Rollback canónico y checksum previo

El orden de rollback se deriva del catálogo canónico de migraciones, no de un
`ORDER BY` textual sobre `schema_migrations.version`. Si las migraciones legacy
están realmente `APPLIED`, el inverso de:

```text
0037 → 038 → 039 → 040 → 0041
```

es:

```text
0041 → 040 → 039 → 038 → 0037
```

Antes de ejecutar cualquier `down.sql`, el runner recalcula el checksum del
`up.sql` aplicado para todas las migrations seleccionadas. Si hay drift, falla
de forma segura y no ejecuta rollback. Una migration `APPLIED` que ya no existe
en el catálogo también detiene el rollback; no se ignora silenciosamente.
