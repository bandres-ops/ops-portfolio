# Retención de datos: análisis y ejecución controlada

El worker mantiene el dry-run como modo predeterminado. La ejecución real sólo
está habilitada para categorías cuya política publicada define un plazo y una
acción inequívocos. Las demás categorías permanecen bloqueadas en `REVIEW`.

## Configuración

| Variable | Default | Uso |
|---|---:|---|
| `RETENTION_ENABLED` | `false` | El worker normal permanece desactivado. |
| `RETENTION_DRY_RUN` | `true` | `false` habilita únicamente acciones aprobadas cuando el worker también está habilitado. |
| `RETENTION_BATCH_SIZE` | `100` | Máximo de filas seleccionadas por lote. |
| `RETENTION_GPS_DAYS` | `7` | Criterio técnico de análisis; no autoriza borrado. |
| `RETENTION_SCANS_DAYS` | `730` | Mínimo publicado: dos años desde la finalización del evento. |
| `RETENTION_PRIVATE_FILES_DAYS` | `90` | Criterio técnico de revisión. |
| `RETENTION_REGISTRATION_PII_DAYS` | `180` | Criterio técnico de revisión. |
| `RETENTION_EXPORTS_HOURS` | `24` | Criterio técnico de revisión. |
| `RETENTION_AUDIT_DAYS` | `365` | Mínimo publicado: un año. |

Los mínimos de scans y auditoría reflejan
`docs/legal/retencion_datos.md` y no admiten configuraciones más cortas. GPS,
archivos, PII y exports mantienen criterios técnicos para estimar volumen, pero
no una autorización de eliminación.

## Matriz de decisión

| Categoría | Acción | Decisión |
|---|---|---|
| QR scans | `DELETE` | Política publicada: 730 días desde el fin del evento. |
| Audit logs | `DELETE` | Política publicada: 365 días. |
| GPS | `REVIEW` | No existe plazo aprobado; siete días es sólo criterio técnico. |
| Archivos privados / exports | `REVIEW` | Falta aprobar borrado coordinado de metadata y objeto R2. |
| PII de asistentes | `REVIEW` | Depende del estado de la organización y solicitudes verificadas. |
| Medical data | `REVIEW` | Falta metadata canónica de sensibilidad de campos. |

## Ejecución

El análisis seguro se ejecuta con:

```bash
npm run retention:dry-run
```

`npm run retention:worker` permanece desactivado mientras
`RETENTION_ENABLED=false`. Con `RETENTION_ENABLED=true` y
`RETENTION_DRY_RUN=false`, elimina en lotes únicamente scans y logs de auditoría
vencidos. Cada `DELETE` vuelve a comprobar el plazo y los legal holds, de modo
que una protección agregada entre selección y mutación prevalece.

El repositorio no determina dónde se agenda el worker productivo. La
configuración externa del cron debe permanecer pendiente hasta que el operador
confirme las variables anteriores en el entorno correspondiente.

## Cálculo y métricas

- GPS y scans parten de `events_base.end_date`: el evento debe haber cumplido
  el plazo completo. El timestamp individual no adelanta el vencimiento.
- El límite temporal es inclusivo: una fila entra exactamente al cumplirse el
  plazo.
- Los conteos usan IDs distintos y separan `candidates`, `selected`, `affected`
  y `processed`; joins y legal holds no duplican filas.
- `candidates` es el total elegible antes de procesar; `selected` suma las filas
  elegidas en lotes; `affected` es lo devuelto por la mutación revalidada; y
  `processed` confirma las filas cuya acción terminó.
- Una segunda ejecución no vuelve a procesar filas ya eliminadas.
- Legal holds activos excluyen organización, evento, registration, attendee o
  recurso según corresponda.

## Datos preservados

- No se eliminan GPS, registrations, evidencia financiera, QR, archivos ni PII
  mediante categorías `REVIEW`.
- Los assets `PUBLIC_ASSET` permanecen fuera del análisis de archivos privados.
- Medical/DNI no se infiere por nombres heurísticos en `additional_data`.
- El dry-run no modifica tablas de dominio.
- `retention_runs` sigue reservada; las métricas se emiten en el resultado y en
  logs estructurados del worker.

Antes de convertir cualquier categoría `REVIEW` en una acción real se requiere
una política publicada, aprobación explícita, pruebas de legal hold y una
estrategia de anonimización, objetos externos y recuperación. En particular,
GPS no se eliminará hasta definir su plazo.
