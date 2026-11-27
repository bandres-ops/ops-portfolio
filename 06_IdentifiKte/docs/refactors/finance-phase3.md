# Finance refactor, phase 3

This change extracts financial reporting without changing HTTP contracts, monetary
rules, workbook layouts, report markup, participants, credentials or QR codes.

## Boundaries

- `financeController` remains the HTTP entry point. Historical controller exports
  and the `FinanceExportService` module remain compatible facades.
- `financeReportService` loads report data. Pure calculations separately handle
  currency buckets, timelines, event/category rows, add-on projections and DTOs.
- `platformFinanceService` orchestrates platform queries and SaaS metrics. The
  repository preserves query order, filters and parameter values.
- `financeExportService` prepares artifacts. Workbook orchestration delegates to
  named sheet/section renderers; formatting stays separate from monetary math.
- `FinancialDashboardPage` coordinates navigation and loading. Existing summary
  and chart entry points remain facades. Components separate reconciliation,
  metrics, notices, chart controls, chart rendering and legacy report sections.
- Related scalar display calculations are grouped in `financialSummaryMetrics`.
  Timeline calculations are pure and tested independently of chart rendering.

## Measured limits

Physical lines include blank lines and comments. Complexity uses ESLint's
standard cyclomatic complexity rule, including optional chaining and defaults.

| Check | Required | Measured maximum |
| --- | --- | --- |
| Main page | <300 lines | 94 |
| Component file | <200 lines | 144 |
| HTTP handler | <100 lines | 13 |
| Function complexity | <=20 | 20 |
| Backend file in this refactor | <200 lines | 167 |

The scoped ESLint configuration enforces these limits in the normal CI lint
commands. Backend functions also have a 149-line ceiling. No new lint
suppression is introduced.

## Compatibility evidence

- Financial tests cover precision before presentation, multiple currencies,
  refunds, missing values, fee deductions and projections.
- Four markup snapshots were captured from the pre-split implementation for
  organization/event summary and sales views. The extracted implementation must
  match them; hidden legacy markup is retained.
- Interaction tests preserve report endpoints, export filenames, downloads,
  filters, report tab navigation, retries and dashboard request counts.
- A differential comparison against the previous controller/exporter covers 15
  scenarios, comparing DTOs, errors, SQL parameters/order, CSV and workbook models
  including styles. This comparison is a development check, not a second shipped
  implementation.
- Full API/frontend tests, builds, migration-chain checks in an isolated database,
  integration E2E, browser E2E and security checks remain release requirements.

No production migration or data repair is part of this PR.
