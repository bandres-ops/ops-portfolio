# Mercado Pago: dos bounded contexts financieros

Mercado Pago es el mismo proveedor externo, pero IdentifiKTe lo utiliza en dos
flujos independientes. Un identificador, token, webhook o refund de un flujo no
debe resolverse dentro del otro.

## 1. Ticketing / Marketplace

```text
Buyer
  ↓
Event checkout
  ↓
Organizer Mercado Pago account (OAuth)
  ↓
Ticketing webhook
  ↓
Payment/registration/ledger/QR/email
```

Responsabilidad: vender entradas de eventos de una organización. El comprador
paga el ticket; la cuenta conectada del organizador es el contexto del cobro y
el marketplace/platform fee se calcula con el contexto financiero del evento.
IdentifiKTe no debe usar aquí la credencial global de su billing SaaS.

Componentes actuales:

| Capa | Ticketing / Marketplace |
|---|---|
| Checkout | `mercadoPagoController.createRegistrationCheckout` |
| Provider client | `services/mercadoPagoService.js` |
| Token | `billing_details.mp_access_token`, obtenido por OAuth de la organización; el evento puede tener una configuración explícita existente |
| Webhook | `POST /api/public/payments/mercadopago/webhook` |
| Reference | registration ID; wallet top-ups usan el namespace `WALLET_` |
| Metadata | `event_id`, `event_slug`, datos propios del checkout y wallet cuando aplica |
| Persistencia principal | `registrations`, `registrations_base`, `billing_details`, `financial_ledger_entries` |
| Resultado | estado de registration, QR, email y ledger |
| Refund | pertenece al payment/registration del evento y no al billing SaaS |
| Receipt domain | `ticket_sales` |

El webhook valida firma, consulta el payment en Mercado Pago con el contexto de
la organización cuando corresponde, valida reference/event/amount/currency y
actualiza únicamente el dominio de ticketing. No actualiza subscriptions ni
entitlements.

El OAuth de organizador está en `oauthController.js` y usa state persistido,
TTL, binding a organización/actor/sesión y consumo único. Sus tokens se guardan
en `billing_details` de esa organización.

## 2. SaaS Billing / Suscripciones

```text
Organization
  ↓
Plan/invoice checkout
  ↓
IdentifiKTe Mercado Pago account (platform credential)
  ↓
SaaS billing webhook
  ↓
SaaS payment/invoice/subscription/entitlements
```

Responsabilidad: cobrar a la organización por su plan o suscripción de
IdentifiKTe. El payer es la organización y el merchant es la cuenta/plataforma
de IdentifiKTe, no la cuenta Mercado Pago conectada del organizador.

Componentes actuales:

| Capa | SaaS Billing |
|---|---|
| Checkout | `billingService.processPayment` → `MercadoPagoBillingAdapter.createCheckout` / `createSubscriptionCheckout` |
| Provider client | `services/billing/mercadoPagoAdapter.js` y servicios SaaS heredados documentados como compatibilidad |
| Token | `MERCADOPAGO_ACCESS_TOKEN` o `system_settings.global_billing` cifrado |
| Webhook | `POST /api/organization/billing/mercadopago/webhook` |
| Reference | invoice ID para checkout one-off; subscription ID para renovaciones/preapproval |
| Metadata | `invoice_id`, `organization_id`, `is_saas_billing` |
| Persistencia principal | `invoices`, `payments`, `subscriptions`, `subscription_history` |
| Resultado | invoice/payment/subscription y resolución de entitlements |
| Refund | solo si existe un flujo SaaS específico; nunca usa el refund de un ticket |
| Receipt domain | `saas_billing` |

El webhook SaaS consulta el payment con la credencial de plataforma, exige el
namespace de billing mediante metadata/reference, valida la organización contra
la invoice/subscription y no toca registrations, QR, asistencia ni ledger de
ventas de eventos.

## Credenciales

| Credencial | Ticketing | SaaS Billing |
|---|---:|---:|
| OAuth client ID/secret | Sí, para conectar organizadores | No es un login SaaS |
| Access token de organizador | Sí, scoped a la organización vendedora | No |
| `billing_details.mp_access_token` | Sí | No |
| `MERCADOPAGO_ACCESS_TOKEN` / `global_billing` | No | Sí, credencial de plataforma |
| Webhook signature secret | Validación de webhook MP | Validación de webhook MP |

Los nombres de environment variables actuales se mantienen para no romper
Render. Su significado es contextual: `MERCADOPAGO_ACCESS_TOKEN` es la
credencial global del billing SaaS; los tokens de ticketing viven en
`billing_details` y no deben copiarse a variables globales.

## Webhooks y aislamiento

| Endpoint | Contexto | Receipt domain | Puede actualizar |
|---|---|---|---|
| `/api/public/payments/mercadopago/webhook` | Ticketing | `ticket_sales` | registration/payment de evento, QR, ledger de ticketing |
| `/api/organization/billing/mercadopago/webhook` | SaaS Billing | `saas_billing` | payments SaaS, invoices, subscriptions, entitlements |

Los dominios son explícitos en `paymentContexts.js` y en cada llamada a
`claimWebhookReceipt`. La unicidad de receipts incluye provider, domain,
request/event y payload, evitando que la idempotencia de un contexto absorba la
del otro.

## Persistencia y reporting

| Entidad | Contexto |
|---|---|
| `registrations` / `registrations_base` | Ticketing |
| `financial_ledger_entries` | Ticketing/event revenue |
| `billing_details` | Conexión MP del organizador para ticketing |
| `invoices` | SaaS Billing |
| `payments` con `invoice_id` | SaaS Billing |
| `subscriptions` / `subscription_history` | SaaS Billing |
| `provider_webhook_receipts` | Compartida físicamente, separada por `domain` |

El dashboard financiero de un evento/organización representa ventas, pagos,
refunds y asistencia de eventos. No debe incluir pagos de suscripciones SaaS.
El billing SaaS se muestra únicamente en la sección de facturación del panel.

## Reglas de diagnóstico

Para un ticket payment revisar: webhook de ticketing, conexión OAuth del
organizador, metadata de evento/registration, registration, QR y ledger.

Para un upgrade o renovación revisar: checkout SaaS, webhook SaaS, payment con
invoice, invoice, subscription y resolver de entitlements.

Nunca usar un payment ID aislado para decidir el contexto sin consultar su
namespace, endpoint y entidad local asociada.

## Providers futuros

Mercado Pago es el único provider activo para billing SaaS. `StripeAdapter`
permanece como adapter futuro/no activo y no existe fallback automático hacia
Stripe.

