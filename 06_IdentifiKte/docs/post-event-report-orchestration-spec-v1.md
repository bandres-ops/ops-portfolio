# Post-Event Report Orchestration V1

## Alcance

La orquestación interna comienza cuando el estado canónico del evento pasa a
`finished` o `completed`. No es una Automation Rule configurable y no envía
correo. Su estado terminal de esta fase es `READY_TO_SEND`.

## Flujo durable

`PENDING` → `WAITING_FOR_SETTLEMENT` → `CHECK_READINESS` → `COMPILE_DATA` →
`CREATE_SNAPSHOT` → `GENERATE_ARTIFACT` → `READY_TO_SEND`.

Los estados de espera y reintento se persisten en
`post_event_report_workflows`. El workflow se identifica por
`organization_id + event_id + post-event-report-workflow.v1`; el constraint
único hace idempotentes los eventos de finalización duplicados y los handlers
concurrentes.

## Settlement y readiness

Se reutiliza `OPERATIONAL_ANALYTICS_FINALIZATION_DELAY_SECONDS` mediante
`operationalSummaryService.SETTLEMENT_DELAY_SECONDS`. El worker nunca calcula
métricas por su cuenta: consulta el contrato/readiness de Parte 1 y espera el
Operational Summary finalizado cuando corresponde. Finance parcial, cuando el
contrato lo considera utilizable, permite continuar con
`qualityStatus = PARTIAL`.

La espera tiene un límite configurable por
`POST_EVENT_REPORT_MAX_WAIT_HOURS` (48 horas por defecto). Al vencer, el
workflow falla con un código seguro; nunca fabrica datos.

## Snapshot y artifact

La compilación delega en `postEventReportContractService` y la creación del
snapshot en `postEventReportSnapshotService`. Los reintentos reutilizan el
snapshot actual. El renderer HTML de Parte 2 es el artifact canónico de esta
implementación y se genera bajo demanda desde el snapshot; por eso
`artifact_id` permanece nulo y no se escribe un archivo público ni se inventa
un PDF. Parte 4 podrá consumir `report_snapshot_id` y el estado
`READY_TO_SEND` sin recompilar.

## Lease, retries y recuperación

`postEventReportWorker` reclama filas vencidas con `FOR UPDATE SKIP LOCKED`,
lease de 15 minutos y payload compuesto únicamente por IDs. Un lease vencido
es recuperable después de un crash. Fallos técnicos usan backoff exponencial
acotado; la espera por dependencia incrementa un contador separado y no
consume los intentos técnicos. Los errores se guardan como códigos seguros,
no stacks ni datos del informe.

## Seguridad y operación

Las rutas de consulta están protegidas por el mismo RBAC, entitlement
`ADVANCED_ANALYTICS`, tenant context y RLS usados por los informes. La
revalidación ocurre antes de generar el snapshot. No se envían emails, no se
crean alertas públicas, no se agregan triggers de Automations V2 y no se
escriben reportes o PII en Redis/colas.
