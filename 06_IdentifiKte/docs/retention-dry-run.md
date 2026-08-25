# Retención de datos: infraestructura segura y dry-run

Esta fase agrega únicamente infraestructura de análisis. No ejecuta purgas ni anonimiza datos históricos.

## Configuración

Las variables se leen desde la configuración central del API:

| Variable | Default técnico | Uso |
|---|---:|---|
| `RETENTION_ENABLED` | `false` | El worker normal permanece desactivado. |
| `RETENTION_DRY_RUN` | `true` | Debe permanecer en `true`; las acciones reales aún no están implementadas. |
| `RETENTION_BATCH_SIZE` | `100` | Máximo de candidatos por consulta. |
| `RETENTION_GPS_DAYS` | `7` | Criterio técnico para analizar ubicaciones posteriores al evento. |
| `RETENTION_SCANS_DAYS` | `90` | Criterio técnico para analizar scans posteriores al evento. |
| `RETENTION_PRIVATE_FILES_DAYS` | `90` | Criterio técnico para archivos privados. |
| `RETENTION_REGISTRATION_PII_DAYS` | `180` | Criterio técnico para revisar PII de registrations. |
| `RETENTION_EXPORTS_HOURS` | `24` | Criterio técnico para exports temporales. |
| `RETENTION_AUDIT_DAYS` | `730` | Criterio técnico para revisar audit logs. |

Los defaults son configurables y no representan una obligación legal.

## Ejecución segura

```bash
npm run retention:dry-run
```

El comando usa un contexto global explícito del worker, consulta candidatos en batches y muestra solo identificadores técnicos y conteos. No inicia la aplicación, workers externos, pagos, emails ni Redis.

`npm run retention:worker` permanece desactivado mientras `RETENTION_ENABLED=false`. Aunque alguien cambie accidentalmente `RETENTION_DRY_RUN=false`, el worker falla: las acciones reales no existen todavía.

## Criterios

- GPS y scans se analizan usando `events.end_date` y la política configurada.
- Archivos `PUBLIC_ASSET` quedan fuera; los privados se reportan sin `object_key`, URLs firmadas ni nombres sensibles.
- Registrations se reportan con indicadores de PII, evidencia financiera, QR y archivos relacionados. La fila no se modifica.
- Medical/DNI dentro de `additional_data` no se detecta por nombres heurísticos. Como el schema actual de campos no contiene metadata de sensibilidad suficiente, el job queda en `requires review`.
- Audit logs se analizan por fecha sin borrar evidencia.
- Legal holds activos excluyen candidatos de la acción futura. Se soportan scopes de organización, evento, registration, attendee, payment y recurso.

## Persistencia de operación

La migración `0052_retention_infrastructure` agrega únicamente:

- `retention_legal_holds`, para holds activos/liberados;
- `retention_runs`, para conteos y estado de ejecuciones.

No agrega `retention_due_at` a todas las tablas: la fecha se calcula dinámicamente para evitar duplicación y migraciones masivas.

## Cloudflare R2 y datos históricos

Los archivos privados se identifican mediante `stored_files`, pero no se llama a ningún método de eliminación de R2 y no se elimina metadata. Los assets públicos no entran en las reglas privadas.

No se modifican organizaciones, eventos, registrations, pagos, QR, scans, GPS ni archivos existentes. La única escritura operativa del dry-run es el registro de la propia ejecución en `retention_runs` cuando la migración ya fue aplicada.

## Garantía de no escritura

El dry-run actual no escribe en `retention_runs` ni en tablas de dominio: solo consulta Neon y emite un reporte/log sanitizado. La tabla `retention_runs` queda preparada para una fase futura controlada, pero no se usa en esta fase.

## Fase futura

Antes de habilitar cualquier acción real se requiere una fase separada con aprobación explícita, pruebas de legal hold, política aprobada, idempotencia, estrategia de archivos R2, exportación/anonimización y un mecanismo de rollback o recuperación. Esta fase no contiene `DELETE`, anonimización ni invalidación de QR.
