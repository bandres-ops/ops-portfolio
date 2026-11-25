# Phase 5: configuration

ConfigurationPage remains the public page facade (125 lines). Shared display controls, General, ticket configuration, billing, communication, integrations and scanner preferences are separate components/hooks. useEventConfiguration composes loading, saving, ticket settings and local scanner preferences. Setter/ref effect dependencies were audited by identity; no exhaustive-deps suppression was added.

Eight characterization/legacy tests pass before and after extraction, including four DOM snapshots and partial-save behavior. An expanded JSX comparison verifies ConfigurationPage, BillingPage, CommunicationPage, IntegrationsPage and the retained legacy Integrations view. Full panel suite: 382 tests passed. Full source lint and production build pass.

Enforced limits: files/components <200 lines (page <300), HTTP handlers <100 lines and function complexity <=20. Measured maximum file: 193; maximum complexity: 15; maximum function: 182. Scoped ESLint guards prevent regressions. No new suppressions.

No route/payload/status changes, redesign, migrations, participant changes, issued QR changes, production writes, merge or deployment. This PR is independent of the other Phase 5 blocks. Final CI evidence is recorded in the PR.
