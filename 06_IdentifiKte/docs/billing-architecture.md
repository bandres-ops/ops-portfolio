# Arquitectura de billing

## Active flow

### Ticketing

El flujo productivo de entradas utiliza **Mercado Pago Marketplace** con el access token OAuth de la organización:

```text
checkout preference
→ Mercado Pago
→ webhook de pagos
→ payment_status / QR / ledger
```

Incluye pagos, refunds totales iniciados desde el admin, chargebacks recibidos por webhook y reconciliación financiera.

### Ticket Transfers — estado de auditoría

`Ticket Transfers` está implementado como una funcionalidad activa (`ACTIVE`). Existe un flujo real de
solicitud, invitación por email, aceptación/cancelación y consulta de historial
para una `registration`, con protección transaccional durante la aceptación.

La Parte 1 del trabajo separa de forma explícita el comprador original y el
titular actual. `registrations.email` se conserva temporalmente como el titular
actual por compatibilidad, mientras `registrations_base.original_purchaser_email`
queda inicializado de forma inmutable para nuevas registrations y backfills no
ambiguos. La aceptación actualiza solamente el titular dentro de la misma
transacción que marca la transferencia como aceptada.

La aceptación invalida/versiona el QR anterior, usa expiración durable,
protege la concurrencia, aplica la política de datos personales y conserva la
atribución financiera original. Esta clasificación no elimina ni modifica la
tabla histórica `ticket_transfers`.

### SaaS billing

La facturación de planes utiliza **Mercado Pago**:

```text
invoice
→ Checkout Pro preference o Preapproval
→ webhook SaaS
→ invoice/subscription actualizada
```

Los consumidores activos son `subscriptionService`, `billingService`, `mercadoPagoAdapter`, `saasWebhookController` y `saasBillingController`.

## Clasificación de componentes

| Archivo/service/route | Clasificación | Consumidores | Decisión |
|---|---|---|---|
| `src/controllers/mercadoPagoController.js` | ACTIVE | Checkout de tickets y webhook de pagos | Mantener como flujo de ticketing |
| `src/services/mercadoPagoService.js` | ACTIVE | Checkout, consulta de pago, refund y webhook | Mantener como cliente MP de ticketing |
| `src/controllers/oauthController.js` | ACTIVE | Conexión OAuth MP por organización | Mantener; es requisito Marketplace |
| `src/services/billing/mercadoPagoAdapter.js` | ACTIVE | `subscriptionService`, `billingService` | Mantener como adapter SaaS |
| `src/services/billing/billingService.js` | ACTIVE | `billingController` | Provider productivo único: `mercadopago` |
| `src/controllers/saasWebhookController.js` | ACTIVE | Webhook de Checkout/Preapproval SaaS | Mantener como finalización de invoice/subscription |
| `src/controllers/saasBillingController.js` | ACTIVE | Rutas/webhook SaaS legacy-compatible | Mantener por compatibilidad de invoices existentes |
| `src/services/billing/subscriptionService.js` | ACTIVE | Cambio/cancelación de planes | Mantener; crea Checkout Pro/Preapproval MP |
| `src/services/billing/gatewayAdapter.js` | LEGACY_COMPATIBILITY | Base de adapters | Mantener como contrato interno; no seleccionar providers por defecto |
| `src/services/billing/stripeAdapter.js` | FUTURE_ADAPTER | Sin consumidores productivos | Mantener aislado; todos sus métodos fallan explícitamente como no activos |
| `billingController.processPayment` | ACTIVE | `POST /api/billing/payments/process` | Solo acepta Mercado Pago; rechaza otros providers |
| `POST /api/payments/mercadopago/webhook` | ACTIVE | Mercado Pago ticketing | Mantener |
| `POST /api/organization/billing/mercadopago/webhook` | ACTIVE | Mercado Pago SaaS | Mantener |
| `POST /api/billing/payments/process` | ACTIVE | Billing SaaS admin | Usa Mercado Pago y confirma por webhook |

## Legacy preserved

Se preservan `gatewayAdapter` y las rutas/servicios que leen invoices, payments y subscriptions históricas. No se migran ni eliminan datos por esta limpieza.

Los métodos abstractos `charge`, `refund` y `getStatus` permanecen como compatibilidad del contrato antiguo, pero no son el camino productivo de Checkout Pro. El flujo moderno usa `createCheckout`, `createSubscriptionCheckout` y webhooks.

## Future stubs

Stripe no aparece como opción comercial ni en la resolución productiva. `billingService` ya no lo registra como adapter activo y rechaza cualquier `provider` distinto de Mercado Pago con `PROVIDER_NOT_ACTIVE`.

El `StripeAdapter` no simula pagos, refunds ni estados exitosos: responde `STRIPE_NOT_ACTIVE` hasta que exista una implementación real.

## Fallback behavior

```text
provider omitido → Mercado Pago
provider = mercadopago → Mercado Pago
provider = stripe/u otro → error PROVIDER_NOT_ACTIVE
```

No existe fallback automático a Stripe.

## Datos históricos

Esta clasificación no elimina ni modifica pagos históricos, subscriptions, invoices, registrations, QR ni ledger.

## Ticket Transfers V1 — Parte 3

La transferencia no hereda automáticamente respuestas personales o sensibles,
archivos privados ni consentimientos del titular anterior. Cuando el modelo de
formulario no permite clasificar un campo con seguridad, la política conserva
la respuesta histórica en `registrations_base.transfer_data_history`, retira
los datos holder-specific del estado efectivo y marca
`holder_profile_status = needs_completion` para que el nuevo titular aporte
sus datos cuando el flujo lo soporte. Los datos de compra y la atribución
financiera permanecen con el comprador original.

Refunds y chargebacks se resuelven por la relación de pago/inscripción, no por
el email del titular actual. El dinero vuelve al instrumento de pago original;
la inscripción del titular vigente queda invalidada y no puede revivir mediante
otra transferencia. La misma inscripción y capacidad se conservan.

Las transiciones emiten hechos idempotentes `TICKET_TRANSFER_INITIATED` y
`TICKET_TRANSFERRED` en `operational_events`, con referencias enmascaradas y
sin tokens, secretos QR, respuestas de formulario ni payloads del proveedor.
El preview público tampoco expone datos financieros o personales sensibles.
El hecho `TICKET_TRANSFERRED` está disponible para el registro de Outbound
Webhooks como `ticket.transferred`; no se agrega un trigger de Automation.
## Ticket Transfers V1 — cierre comercial y de integraciones

Ticket Transfers usa el entitlement canónico `TICKET_TRANSFERS`, persistido como
`allows_ticket_transfers`. La capacidad está habilitada para Standard, Pro y
Enterprise; no requiere Automations ni Outbound Webhooks. El backend exige el
entitlement al iniciar nuevas transferencias. Aceptar o cancelar una pendiente
ya creada sigue permitido durante un downgrade seguro, y el historial aceptado
no se borra ni revierte.

El hecho durable `TICKET_TRANSFERRED` se publica como `ticket.transferred` a
través del motor existente de Outbound Webhooks. Se genera una sola vez por
transferencia aceptada desde `operational_events`; la reconciliación es
idempotente, no hace backfill de transferencias históricas y reutiliza los
reintentos y el historial de entregas existentes. El payload contiene solo
referencias mínimas de la inscripción/titular enmascaradas: nunca tokens, QR,
pagos, respuestas de formularios, archivos ni notas internas.

Ticket Transfers no agrega endpoints de escritura a `/api/v1`; el API público
de transferencias de asistentes continúa siendo el contrato de aceptación y
preview, separado del API de integraciones read-only.
