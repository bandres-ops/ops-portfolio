# Post-Event Report Orchestration V1

## Alcance

La reconciliación interna descubre eventos con estado `finished` o
`completed`, y eventos `active` cuya fecha final ya pasó. Las fechas del evento
se guardan como UTC en columnas `TIMESTAMP`; las comparaciones de lifecycle
convierten explícitamente desde UTC. Un evento activo futuro no se finaliza.
No es una Automation Rule configurable y no envía correo. Su estado terminal
de esta fase es `READY_TO_SEND`.

## Flujo durable

`PENDING` → `WAITING_FOR_SETTLEMENT` → `CHECK_READINESS` → `COMPILE_DATA` →
`CREATE_SNAPSHOT` → `GENERATE_ARTIFACT` → `READY_TO_SEND`.

Los estados de espera y reintento se persisten en
`post_event_report_workflows`. El worker reconcilia en cada poll, así que un
reinicio descubre eventos elegibles que todavía no tenían workflow. Los fallos
terminales pueden reabrirse mediante la ruta autorizada de retry. El workflow
se identifica por
`organization_id + event_id + post-event-report-workflow.v1`; el constraint
único hace idempotentes los eventos de finalización duplicados y los handlers
concurrentes.

## Settlement y readiness

Se reutiliza `OPERATIONAL_ANALYTICS_FINALIZATION_DELAY_SECONDS` mediante
`operationalSummaryService.SETTLEMENT_DELAY_SECONDS`. Tras el settlement, el
worker reconcilia el Operational Summary llamando a su servicio canónico de
finalización si falta o falló. Si otro finalizador tiene un lease reciente,
espera y vuelve a comprobar. El worker no calcula métricas por su cuenta.
Finance parcial, cuando el contrato lo considera utilizable, permite continuar
con `qualityStatus = PARTIAL`.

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
