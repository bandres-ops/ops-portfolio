# IdentifiKTe commercial plan model

The customer-facing catalog has exactly three plans. Values and feature flags
are stored in `plans` and resolved through the backend entitlement services.

| Plan | Fixed/monthly | Platform fee | Capacity | Free events |
|---|---:|---:|---:|---|
| Standard | $0 | 8% | 1,000 attendees/event | No |
| Pro | DB-configured monthly subscription | 5% | 10,000 attendees/event | Yes |
| Enterprise | Custom | Negotiated | Custom | Contract/configuration |

Standard allows unlimited paid events and includes the normal ticketing flow,
forms, QR/scanner and essential event analytics. Pro adds live map/GPS,
advanced operations, files and advanced analytics. Enterprise uses organization
overrides and does not promise a universal capacity or fee.

Starter and Business are legacy compatibility values. They are detected and
snapshotted before canonicalization, remain queryable for historical
organizations, and are excluded from customer-facing plan lists.

## Implemented

- Standard: paid ticketing, Mercado Pago, QR/scanner, basic forms, basic branding,
  coupons, basic staff, transactional email, event metrics, CSV export.
- Pro: Standard plus live map/GPS, checkpoints and operational/cashless tools,
  file uploads, advanced forms and XLSX/advanced exports.
- Enterprise: custom plan overrides, custom fee/capacity, and all Pro entitlement
  flags when enabled by contract.

## Implemented and entitlement-gated

The resolver recognizes `VEHICLE_TRACKING`, `LIVE_OPERATIONS`, `AUTOMATIONS`,
`WHITE_LABEL`, and `CUSTOM_INTEGRATIONS`. `WHITE_LABEL` is an active Enterprise
capability backed by the canonical resolver and is applied only to public
event-facing surfaces. `VEHICLE_TRACKING`, `AUTOMATIONS`, and
`CUSTOM_INTEGRATIONS` remain separately gated by their own catalog flags.

The canonical resolver also keeps `GPS_TRACKING` independent from `LIVE_MAP` and
supports separate `OPERATION_GROUPS`, `CHECKPOINTS`, and `LIVE_OPERATIONS` keys.
The migration `0055_canonical_feature_entitlements` backfills those keys from
the legacy operational flags without changing historical event or payment data;
legacy fallback resolution remains in place for older plan rows.

## White Label Enterprise

White Label is implemented for Enterprise as a controlled identity layer. Branding
is resolved once through the hierarchy event → organization → IdentifiKTe, with
field-level fallback and validated theme tokens. Public registration, success,
ticket, QR, attendee, public-event metadata, verified custom domains, and event
transactional emails consume that resolved contract. Admin, superadmin, staff,
security, legal, and support contexts retain IdentifiKTe identity.

Custom web domains and custom email senders are independent verification systems:
a verified web domain never verifies an email domain. `CUSTOM_EMAIL_SENDER` is
Enterprise-only and uses the canonical Resend domain status; custom senders are
used only when the provider/domain state is currently verified, otherwise the
platform sender is used. Configuration is preserved across Enterprise → Pro
downgrade, but runtime resolution removes Enterprise-only behavior until
re-upgrade.

The public attribution policy is centralized (`FULL`, `REDUCED`, `HIDDEN`). Only
Enterprise may use the reduced/hidden modes, and hidden attribution never removes
IdentifiKTe identity from admin, system, security, legal, support, or compliance
contexts. No customer CSS, JavaScript, HTML head, SMTP infrastructure, or separate
tenant storage is supported.

The currently active operational experience continues to use `LIVE_MAP`,
`GPS_TRACKING`, and independent `CHECKPOINTS` entitlements.

`AUTOMATIONS` is reserved for future customer-configurable workflows. The
email, finance, retention, backup, and reconciliation workers are internal
system automation and do not represent a customer-facing Automations product.
There is currently no automation rule schema, trigger/action catalog, execution
history, or administration UI; the entitlement must not be presented as an
available feature until that complete flow exists.

`CUSTOM_INTEGRATIONS` is also reserved for a future Enterprise capability. The
Mercado Pago, Resend, Cloudflare, Sentry, Neon, and Upstash integrations found
in this repository are platform dependencies, not customer-configurable
integrations. There is currently no organization-scoped integration model,
outbound webhook subscription, scoped external API key, connector executor,
secret rotation flow, delivery history, or active administration UI. The
entitlement must not be advertised as available until those controls and their
security boundaries exist.
