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

## Prepared in configuration

The resolver recognizes `VEHICLE_TRACKING`, `LIVE_OPERATIONS`, `AUTOMATIONS`,
`WHITE_LABEL`, and `CUSTOM_INTEGRATIONS`. These are entitlement-ready reserved
capabilities; their database flags do not constitute a customer-facing product
claim and no API is exposed unless the corresponding capability exists.

The canonical resolver also keeps `GPS_TRACKING` independent from `LIVE_MAP` and
supports separate `OPERATION_GROUPS`, `CHECKPOINTS`, and `LIVE_OPERATIONS` keys.
The migration `0055_canonical_feature_entitlements` backfills those keys from
the legacy operational flags without changing historical event or payment data;
legacy fallback resolution remains in place for older plan rows.

## Not currently implemented

There are no dedicated product endpoints yet for vehicle/bus tracking, a separate
Live Operations product, group workflows, geolocated incidents, automated
workflows, white-label delivery, or custom integrations. These remain roadmap
items. The currently active operational experience is the event map/GPS flow,
using `LIVE_MAP`, `GPS_TRACKING`, and the independent `CHECKPOINTS` entitlement.

`WHITE_LABEL` is reserved for a future Enterprise capability. Current organization
branding (name, logo, colors), advanced sender/domain settings, and the public
event fallback are not a complete white-label product: there is no verified custom
domain lifecycle, host-safe branded shell propagation, or consistent removal of
IdentifiKTe identity across public pages, emails, attendee views, and staff tools.
The entitlement remains available to the resolver for forward compatibility, but
must not be advertised as active or used to grant access to the existing branding
endpoints.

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
