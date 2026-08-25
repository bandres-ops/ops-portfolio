# Ledger financiero interno

`financial_ledger_entries` es un registro append-only de lo que IdentifiKTe
observó en el flujo de ticketing. Mercado Pago continúa siendo la fuente de
verdad externa. El ledger no custodia fondos, no calcula processor fees que el
proveedor no entregue y una conciliación nunca corrige automáticamente dinero,
QR, pagos o estados.

## Ticketing

La tabla `financial_ledger_entries` relaciona una operación con:

- `organization_id`, `event_id`, `registration_id` y `order_id` futuro;
- provider y provider payment/event ID;
- currency, `base_amount`, `buyer_total`, `amount` y `platform_fee`;
- tipo, estado, timestamp e idempotency key.

Los tipos incluyen checkout, aprobación, fee, pago manual, refund, chargeback,
cancelación y `reconciliation_adjustment`. Los ajustes son eventos nuevos; no
se edita una entrada histórica.

## SaaS billing

Las tablas `subscriptions`, `invoices`, `payments`, `billing_details` y
`subscription_history` representan la facturación de la suscripción de la
organización a IdentifiKTe. No deben mezclarse con el ticketing de un evento.

Por ejemplo, el pago mensual de Pro pertenece a SaaS billing; la entrada de un
asistente y su fee de plataforma pertenecen a `financial_ledger_entries` de
ticketing. El ledger actual no convierte automáticamente una factura SaaS en
un movimiento de ticketing.

## Conciliación

`reconcileLedgerAgainstProvider()` es de solo lectura. Compara el importe y la
moneda observados en Mercado Pago con la suma neta de eventos internos del
provider/payment ID y devuelve `matched`, `mismatches`, importes y fee interno.
Un resultado distinto requiere revisión explícita; no muta la base.
