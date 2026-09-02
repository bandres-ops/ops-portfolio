# IdentifiKTe — Runbooks operativos

Estos procedimientos son deliberadamente cortos y ejecutables. Siempre registrar operador, hora UTC, release y evidencia del resultado. No copiar secretos en tickets ni en logs.

## API caída o degradada

1. Consultar `/health/live`, `/health/ready` y `/version`.
2. Si `live` falla, revisar reinicios y logs estructurados por `request_id`/`correlation_id`.
3. Si `ready` falla, revisar primero PostgreSQL y Redis; retirar el proceso del balanceador y reiniciar solo después de identificar la causa.
4. Confirmar recuperación con dos lecturas consecutivas de readiness y una operación autenticada de staging.

## PostgreSQL: backup

1. Ejecutar `BACKUP_TARGET_ENV=staging BACKUP_CONFIRMATION=CREATE_NONPROD_BACKUP npm run db:backup:nonprod`.
2. Conservar `.dump`, `.sha256` y `.json` juntos. El metadata no contiene credenciales.
3. Verificar con `npm run db:backup:verify` y guardar checksum, tamaño, release y versión de migración.

## PostgreSQL: restore

1. Crear una base temporal separada; nunca reutilizar la primaria.
2. Definir `RESTORE_TARGET_ENV=test`, `RESTORE_DATABASE_URL` y `RESTORE_CONFIRMATION=RESTORE_TO_TEMPORARY_DB`.
3. Ejecutar `npm run db:restore:test` con el dump verificado.
4. Aplicar migraciones pendientes, validar tablas/dataset conocido y ejecutar smoke autenticado.
5. Registrar duración completa. El script bloquea destinos productivos o ambiguos.

## Redis

1. Confirmar `/health/ready` y `PONG` en la instancia objetivo.
2. Tratar Redis como caché/cola reconstruible salvo que el runbook del componente indique retención explícita.
3. Si se perdió una cola, pausar productores, revisar jobs pendientes/fallidos, reencolar solo jobs idempotentes y observar duplicados.

## Workers y jobs fallidos

1. Revisar `workers` en `/health` y métricas `identifikte_worker_*` cuando estén disponibles.
2. Pausar el worker afectado si el error es permanente; corregir causa antes de reintentar.
3. Reprocesar por backoff/lease, respetando idempotencia y dead-letter. No borrar fallos como forma de recuperación.

## Mercado Pago, email y R2

- **Mercado Pago:** validar firma, idempotencia y estado persistido antes de reintentar. Usar únicamente smoke de staging con credenciales de prueba.
- **Email:** revisar cola, intentos y proveedor; en staging los destinatarios reales están bloqueados salvo allowlist explícita.
- **R2:** conservar versionado/retención configurados en el proveedor, verificar checksum y mantener referencia de objeto en DB. Restaurar primero a un prefijo temporal y reconciliar antes de promover.

## Deploy y secretos

1. Verificar build, migraciones y health antes de habilitar tráfico.
2. Para un secreto comprometido: revocar, rotar, actualizar el proveedor, reiniciar workloads y verificar que el valor anterior no aparezca en logs.
3. No imprimir `.env`, tokens, URLs firmadas ni payloads personales.

## Alertas

Alertar por readiness down, error rate 5xx, p95/p99 de latencia, worker crítico detenido/degradado, crecimiento de cola, backup ausente o checksum inválido. Cada alerta debe enlazar a este runbook y exigir evidencia de cierre.
