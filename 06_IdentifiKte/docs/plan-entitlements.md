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
`WHITE_LABEL`, and `CUSTOM_INTEGRATIONS`. Their DB flags are enabled for Pro or
Enterprise as appropriate, but no API is exposed unless the corresponding product
capability exists.

The canonical resolver also keeps `GPS_TRACKING` independent from `LIVE_MAP` and
supports separate `OPERATION_GROUPS`, `CHECKPOINTS`, and `LIVE_OPERATIONS` keys.
The migration `0055_canonical_feature_entitlements` backfills those keys from
the legacy operational flags without changing historical event or payment data;
legacy fallback resolution remains in place for older plan rows.

## Not currently implemented

There are no dedicated product endpoints yet for vehicle/bus tracking, group
workflows, geolocated incidents, automated workflows, white-label delivery, or
custom integrations. These are entitlement-ready and remain roadmap items.
