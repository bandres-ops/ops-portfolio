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

`NOTIFY_COORDINATORS`, `CREATE_INCIDENT` y `CREATE_INTERNAL_NOTIFICATION` están disponibles para los triggers operativos compatibles.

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
multi-step, plataforma global, vehículos, rutas, incidentes, GPS restored
comercial ni integraciones externas.

## Condition Engine V2 (Advanced Automations Enterprise)

Las reglas conservan compatibilidad con `conditions`, una lista legacy que se
evalúa como un grupo implícito `AND`. Las reglas nuevas pueden persistir un
árbol tipado en `automation_rules.condition_tree` con grupos `AND`/`OR` y
predicados registrados. El evaluador es puro y determinista: no ejecuta
JavaScript, SQL, expresiones dinámicas, regex ni consultas a la base de datos.

El registry central valida campos, operadores, tipos, compatibilidad con el
trigger y valores de entidades. Las entidades (`event`, `vehicle`, `route`,
`staff`, `incident` y `checkpoint`) se validan además contra la organización y
el evento de la regla. El árbol está limitado a cinco niveles, 50 predicados y
25 grupos. Los contextos sin condiciones coinciden siempre; un resultado falso
se omite y no se considera una ejecución fallida.

`ADVANCED_AUTOMATIONS` es un entitlement independiente y Enterprise-only. Pro
mantiene las condiciones simples legacy; una regla avanzada conserva su
configuración durante un downgrade, pero no se programa mientras falte el
entitlement y vuelve a estar disponible al reactivarlo. No se transforma un
`OR` en `AND`. Las ejecuciones guardan snapshot de la condición y su versión
para preservar reproducibilidad histórica.

La API de automatizaciones expone únicamente capacidades seguras del registry
para que futuras interfaces no inventen campos ni operadores. No se expone
metadata de storage, rutas internas ni código ejecutable.

## Delays y acciones programadas

Las reglas avanzadas pueden persistir un `executionPlan` ordenado con pasos de
acción y espera. Las esperas admitidas son `RELATIVE` (minutos, horas o días)
y `EVENT_TIME_OFFSET` basado en `EVENT_START`; se normalizan a segundos o a un
timestamp absoluto. El plan está limitado a 25 pasos, 10 esperas y 30 días por
espera. No admite cron, expresiones de calendario, código del usuario ni
fechas libres.

La espera se guarda en `automation_executions` como `WAITING`, junto con
`resume_at`, `current_step`, el plan snapshot y el `event_start_snapshot`. El
worker existente reclama ejecuciones vencidas con `FOR UPDATE SKIP LOCKED` y
leases; por eso un reinicio o una caída temporal recupera ejecuciones vencidas
sin depender de `setTimeout`. Si el objetivo temporal ya pasó, el paso continúa
en el siguiente ciclo del worker.

Los retries de una acción siguen siendo independientes de una espera de negocio.
La acción se registra primero con su idempotency key y solo después se persiste
el siguiente paso. Deshabilitar o eliminar una regla cancela también sus
ejecuciones pendientes o `WAITING`; editarla no cambia el plan snapshot de una
ejecución ya iniciada. Los delays requieren `ADVANCED_AUTOMATIONS`, y la pérdida
del entitlement impide continuar ejecuciones delayed sin borrar su historial.
## Advanced Automations: ordered actions, recipients and webhooks

Advanced rules persist one ordered execution plan. Action steps execute serially and stop at the first permanent or retryable failure; delay steps resume through the existing durable automation worker. Each action is claimed with its own execution/action idempotency key, so retries do not repeat already completed steps.

Recipient selectors are typed and bounded. `EVENT_ADMINS`, `EVENT_STAFF`, `EVENT_COORDINATORS` and `SPECIFIC_STAFF` resolve against the tenant and event at execution time; `CUSTOM_EMAILS` is limited to email actions. Direct recipients are capped at 25 and total fan-out at 100, with case-insensitive email deduplication. Removed or inactive staff are skipped safely.

`SEND_WEBHOOK` accepts only an existing organization-owned webhook endpoint ID. It creates an `automation.triggered` outbound event and durable delivery in the existing Outbound Webhooks V1 tables. HTTP retries, HMAC signing, endpoint validation and SSRF protections remain owned by the outbound webhook worker; automations never accept arbitrary URLs or perform direct HTTP calls. The action requires `OUTBOUND_WEBHOOKS` in addition to `ADVANCED_AUTOMATIONS`.

## Organization-scoped rules

`automation_rules.scope` is `EVENT` or `ORGANIZATION`. Existing rules are backfilled by the database default as `EVENT` and retain their event foreign key. Organization rules have one durable row with `event_id = NULL`; they are never copied into individual events. The event trigger dispatcher performs an indexed lookup for both the source event and the same organization, then evaluates the same Condition Engine tree.

Every execution remains event-scoped: an organization rule is scheduled with the event that produced the fact. This preserves source-event context for emails, event coordinators, incidents, webhooks and delays. `event.id` conditions on organization rules are validated against the same organization, while specific staff and webhook endpoints are tenant-checked.

Organization-scoped management is Enterprise-only through `ADVANCED_AUTOMATIONS`. Event-scoped rules continue using their existing route and permissions. Event and organization rules that match the same fact execute independently; neither silently overrides or suppresses the other. Downgraded organizations retain their rules, while the worker skips queued organization executions when the capability is no longer available; re-upgrade does not replay missed facts.

“Todos los eventos” is represented by one `ORGANIZATION` rule without an
`event.id` restriction. “Eventos seleccionados” uses the canonical
`event.id IN (...)` condition and is validated against the organization. The
dispatcher uses the source event already present in each canonical fact; it
does not iterate through every event or clone the rule. A newly created event
is therefore covered automatically when it emits a compatible fact.

Capacity threshold crossings continue to belong to the canonical capacity
detector. Its baseline is keyed by `(automation_rule_id, event_id)`, so an
organization rule has independent 89% → 90% crossing state for each event.
The automation engine consumes the crossing snapshot and never recounts
registrations independently. Replays use the existing rule/event/fact
idempotency keys, while event and organization rules may both execute for the
same fact.

## Advanced Automation Builder

Event and organization rules use the same admin builder. The UI presents a vertical `CUANDO / SI / ENTONCES` workflow with trigger and registry metadata, bounded nested condition groups, ordered actions and durable delays, typed recipients, and existing webhook endpoint selection. Organization scope is fixed by its workspace context and may filter `event.id` through the condition tree; rules are never copied into individual events.

Simple event automations remain usable for Pro organizations while advanced groups, delays, multiple steps, webhooks, and organization scope follow the canonical entitlement response. Downgraded advanced rules remain inspectable and are not silently converted or deleted. Execution history keeps source event and safe status information without exposing webhook secrets or technical payloads.

## Organization recipients and presets

Organization rules reuse the same recipient resolver at execution time. In addition to event-relative audiences, email and internal notification actions can target organization owners, organization administrators, or a bounded list of active organization members. Member IDs are validated against the organization when the rule is saved, and the current email is resolved when it runs; membership removal and email changes therefore take effect without rewriting automation rules. Custom emails remain supported only where the action permits them, with CR/LF-safe validation, case-insensitive deduplication, and the existing direct-recipient and fan-out limits.

The organization automation workspace exposes a paginated, tenant-scoped member search and a static set of supported presets. Presets are drafts only: they never execute or persist until the normal rule validator accepts the edited trigger, conditions, actions, recipients, and entitlements. Preset availability is filtered by the canonical trigger/action registry and feature resolver; vehicle and GPS presets are not offered without their required capabilities. There is no organization contact entity or second recipient engine.

## Custom Integrations V2: API key core

Organization API keys are separate integration credentials, never user sessions or refresh tokens. They are Enterprise-gated through the canonical `CUSTOM_INTEGRATIONS` entitlement and belong to exactly one organization. The Integrations workspace manages creation, list/detail, safe metadata updates, two-step rotation, and irreversible revocation. Lower plans retain historical metadata and may revoke existing credentials for incident response, but cannot create or rotate new credentials.

The generated format is versioned as `idk_live_<public-prefix>_<secret>`. The server returns the complete value only in the successful creation response. It stores only the organization, label, non-secret prefix, HMAC-SHA256 digest, hash version, scopes, and lifecycle timestamps. The HMAC key comes from the `API_KEY_HASH_SECRET` environment secret and is never stored in source code or the database.

The initial canonical read-only scopes are `events:read`, `registrations:read`, `checkins:read`, `reports:read`, and `incidents:read`; arbitrary or write scopes are rejected. Active credentials are bounded per organization by `MAX_ACTIVE_API_KEYS_PER_ORG` (default 20), revoked records are retained, and downgrade preserves records while future authentication will be entitlement-gated. List/detail DTOs never expose plaintext or hashes, and audit metadata contains only safe metadata, never the secret or hash.

The dashboard displays the full credential only in the immediate create/rotate response. The value is held in component memory, is never put in local/session storage or a URL, and is cleared when the one-time reveal closes. Metadata updates allow renaming, scope reduction, and shortening expiry; scope expansion and expiry extension require rotation. Expired or revoked keys cannot be revived. Rotation creates a completely new credential and leaves the old key active until the operator updates the external integration and revokes it, avoiding an outage if the one-time response is lost. Revoke is an idempotent durable lifecycle update and remains available after downgrade.

## API key authentication boundary

The integration authentication middleware is intentionally separate from browser/session authentication and powers the versioned read-only integration router. It accepts exactly `Authorization: Bearer <key>`, parses the versioned format before querying, looks up one candidate by unique prefix, verifies the HMAC digest with constant-time comparison, then checks revocation, expiry, organization status, and `CUSTOM_INTEGRATIONS` entitlement.

On success it attaches only an `API_KEY` principal containing `organizationId`, `apiKeyId`, `scopes`, and `prefix`; it never impersonates the creating user or carries plaintext/hash material. The tenant context comes from the key record. Scope checks are explicit and deny by default through `requireApiScope`; request headers, query parameters, cookies, and body values cannot grant scopes. `last_used_at` is throttled to at most one write per five minutes and is best-effort observability, not an authentication dependency. The public V1 router remains read-only, bounded, privacy-minimized, and separate from organization management endpoints.

The final public API hardening uses the existing Redis-backed rate-limit factory: invalid authentication is limited by source IP before database lookup, then authenticated traffic is limited independently by opaque API-key ID and organization ID. Defaults are 300 requests/minute per key, 1,000/minute per organization, and 30 invalid-auth attempts/minute per IP; each is configurable through environment variables. Limited responses use HTTP 429, the stable `rate_limited` code, and `Retry-After` when available. No raw credential is used as a counter key, and the public router no longer inherits the generic browser `/api` bucket.

## Organization automation hardening

Organization rules are bounded at save time without truncation: the default limit is 100 active rules per organization and 50 distinct `event.id` values per rule. These limits are centralized and can be adjusted through `MAX_ORGANIZATION_AUTOMATION_RULES` and `MAX_ORGANIZATION_AUTOMATION_EVENT_IDS` when deployment policy requires it.

Overlap detection is advisory only. It is scoped to the tenant and active rules with matching trigger types, so it does not scan unrelated tenants or the full automation catalog. It never merges, disables, reprioritizes, or executes rules. Existing execution fan-out and recipient limits remain the final runtime safety boundary.

Entitlements continue to be enforced both when a rule is saved and when an execution is dispatched. A downgrade preserves configuration and history but skips newly ineligible organization executions; a later upgrade does not replay missed facts. No historical migrations or operational data are rewritten by these protections.
