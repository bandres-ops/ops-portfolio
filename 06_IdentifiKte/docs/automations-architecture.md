# Automations V1 — estado final

Automations V1 es un motor controlado, tenant-scoped y limitado al evento. No
es Zapier: no ejecuta código del cliente, SQL, HTTP arbitrario, webhooks,
integraciones externas ni condiciones AND/OR.

## Triggers activos

- Comunicación: `PAYMENT_PENDING_TOO_LONG`, `EVENT_STARTS_IN`, `EVENT_FINISHED`.
- Capacidad: `CAPACITY_THRESHOLD_REACHED`, `REMAINING_CAPACITY_THRESHOLD`.
- Operaciones: `CHECKPOINT_REACHED`, `STAFF_GPS_LOST`.
- Pagos: `REFUND_OR_CHARGEBACK`.

## Acciones activas

- `SEND_EMAIL`, usando `email_jobs` y el worker de email existente.
- `CREATE_INTERNAL_ALERT`, usando `internal_alerts`.
- `NOTIFY_ADMINS`, usando la misma persistencia de alertas.

`NOTIFY_COORDINATORS` continúa `PLANNED` y no es seleccionable en la UI.

## Runtime

```text
hecho de dominio / scheduler durable
        ↓
automationTriggerService
        ↓
automation_rules + idempotency key única
        ↓
automation_executions
        ↓
worker: FOR UPDATE SKIP LOCKED + lease recovery
        ↓
revalidación tenant/rule/event
        ↓
action executor fuera de la transacción de claim
        ↓
SUCCEEDED / RETRYING / FAILED / SKIPPED
```

La ejecución es at-least-once. La unicidad durable está protegida por
`(automation_rule_id, idempotency_key)` y cada side effect tiene su propia
idempotencia.

## Pagos y separación CORE

Refund y chargeback se emiten únicamente después de una transición financiera
válida. El flujo CORE siempre actualiza el estado, ledger y la invalidación de
QR/access, aunque Automations esté deshabilitado o el proveedor de email falle.

Los caminos manuales y de webhook escriben `automation_payment_events` dentro
de la transacción CORE mediante un outbox protegido por savepoint. El worker lo
reconcilia y programa `REFUND_OR_CHARGEBACK`; su clave lógica es
`payment:<payment_id>:<transition>`, por lo que webhooks duplicados no generan
otra occurrence.

Refund y chargeback conservan mensajes y severidades distintas. El email al
asistente es transaccional y controlado por templates; las alertas se limitan
al contexto de la organización y no contienen tokens, datos de tarjeta ni
coordenadas GPS.

## Operaciones

`CHECKPOINT_REACHED` requiere una transición real `OUTSIDE → INSIDE`; las
visitas se persisten en `checkpoint_visits` y los eventos en
`operational_events`. `STAFF_GPS_LOST` requiere tracking activo previo,
reconciliación durable, y persiste `TRACKING_OK → GPS_LOST → GPS_RESTORED` en
`staff_tracking_state`.

## Tenancy, RBAC y entitlements

Todas las reglas y ejecuciones están ligadas a `organization_id` y `event_id`,
con RLS. El worker usa contexto global explícito sólo para reclamar/listar
trabajo y luego cambia al tenant de la ejecución. Owner/Admin configuran reglas;
el backend aplica `AUTOMATIONS` y los features base `CHECKPOINTS`/
`GPS_TRACKING` cuando corresponden.

Sin `AUTOMATIONS`, los flujos CORE de pago aprobado, QR, refund, chargeback e
inventario siguen funcionando. Al reactivar el entitlement no se reprocesan
hechos históricos.

## Retry, volumen y recuperación

Los schedules viven en `scheduled_for`; no se usa `setTimeout`. Los retries de
Automation son independientes de los retries de email/provider. El worker
recupera ejecuciones `RUNNING` vencidas y limita a cuatro intentos, con demoras
centrales de 1, 5 y 15 minutos. Fan-out y email usan jobs durables, no un
`Promise.all` masivo.

## Fuera de V1

No incluye webhooks custom, HTTP arbitrario, builder libre, workflows
multi-step, automatizaciones de organización, vehículos, rutas, incidentes,
GPS restored comercial ni integraciones externas.
