# Reparación segura del historial de migraciones

El runner reconoce las migraciones actuales de cuatro dígitos y, de forma
explícita, las tres migraciones históricas `038_financial_redesign`,
`039_simplify_plans` y `040_registration_modes`. El orden se calcula por el
número inicial, no por orden lexicográfico: `038`, `039`, `040`, `0041`, …;
los sufijos como `0026b` se ordenan después de `0026`.

## Tratamiento histórico

- `038` se registra como `superseded` y nunca se ejecuta automáticamente. Su
  backfill financiero fue reemplazado por la migración aditiva `0057`, y su
  `UPDATE registrations_base` no debe correr sobre Neon existente.
- `039` se ejecuta únicamente si faltan `event_entitlements` o las columnas
  estructurales de `plans`. Si esos objetos ya existen, se registra como
  superseded sin ejecutar SQL.
- `040` se registra como superseded si `registration_mode` ya existe. Si falta
  en una base con eventos, el runner detiene el proceso para revisión manual;
  no realiza automáticamente el backfill. En un schema vacío puede aplicarse.

Registrar una migración como superseded solo agrega una fila a
`schema_migrations`; no altera tablas de producto ni datos de negocio.

La reparación no renombra directorios, no hace reset, no ejecuta `down.sql` y
no borra eventos, registrations, pagos, subscriptions ni QR.

## Checksums inmutables

`db:migrate` ahora detiene el deploy si una migration aplicada tiene un checksum
distinto al del filesystem. Nunca actualiza `schema_migrations` de forma
automatica.

Para un drift historico ya auditado, la reconciliacion es manual y explicita:

```text
node scripts/migrate.js reconcile-checksum <version> \
  --db-checksum=<checksum-observado-en-produccion> \
  --reason="motivo y evidencia del cambio historico" --confirm
```

El comando muestra ambos checksums y exige que el checksum de DB coincida con
el observado por el operador. `db:migrate` nunca ejecuta esta reconciliacion.

### Rollout de produccion

1. Ejecutar `db:migrate:status` en cada entorno y guardar el inventario de
   migrations con drift.
2. Revisar cada drift contra el historial de deploy y el contenido real de la
   migration; no asumir que todo cambio es seguro.
3. Para cada caso aprobado, ejecutar el comando manual con checksum DB,
   motivo y `--confirm` durante una ventana controlada.
4. Verificar nuevamente `db:migrate:status` y recien entonces activar el
   runner fail-fast en el deploy.

No se debe editar `schema_migrations` directamente ni reescribir migrations
historicas como parte de este proceso.
