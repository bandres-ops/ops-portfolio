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

`Ticket Transfers` está implementado parcialmente (`PARTIAL`), pero no debe
considerarse una funcionalidad activa/completa. Existe un flujo real de
solicitud, invitación por email, aceptación/cancelación y consulta de historial
para una `registration`, con protección transaccional durante la aceptación.

La Parte 1 del trabajo separa de forma explícita el comprador original y el
titular actual. `registrations.email` se conserva temporalmente como el titular
actual por compatibilidad, mientras `registrations_base.original_purchaser_email`
queda inicializado de forma inmutable para nuevas registrations y backfills no
ambiguos. La aceptación actualiza solamente el titular dentro de la misma
transacción que marca la transferencia como aceptada.

Quedan pendientes antes de declararlo `ACTIVE`: invalidar/versionar el QR
anterior, hacer durable la
expiración, blindar la creación concurrente de transferencias pendientes,
incorporar auditoría/tenant scope propio y definir la política de datos
personales transferidos, refunds y chargebacks. La transferencia actual no
reescribe el historial de pago ni crea una venta adicional.

No existe un entitlement comercial propio ni un trigger/webhook público
`ticket.transferred` activo. Esta clasificación no elimina ni modifica la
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
