# Phase 5: auth

The original authController remains a facade with the same exports and route bindings. Handlers are separated by functional responsibility. Longer operations use reply/failure ports supplied by HTTP adapters: status/json delivery, error propagation and response-before-release timing remain in the original positions. SQL/query helpers, DTO construction and validation are separate bounded modules. Existing transactions and connections stay inside their owning operation; helper functions never begin/commit/rollback or release its client.

Sessions, MFA, passwords, verification/profile email and onboarding are separate. Cookies, token hashing, claims, expiry, session revocation and transaction ordering remain intact.

15 public-handler/facade characterization tests were captured from the original controller and pass after extraction. The complete multiset of original SQL templates and literal values is unchanged. Existing API tests and release integration/browser checks run on the final PR revision. Windows baseline has four failures in two unrelated suites (local-port/symlink restrictions); those files are excluded only for local repeated validation and are included in CI. Node 24 is used locally because the available older Node 22 ICU data disagrees on COP minor units; CI uses the repository-supported Node 22. No product behavior is changed for these environment differences.

Enforced limits: files/components <200 lines (page <300), HTTP handlers <100 lines and function complexity <=20. Measured maximum file: 111; maximum complexity: 16; maximum function: 102; maximum HTTP handler: 90. Scoped ESLint guards prevent regressions. No new suppressions.

No route/payload/status changes, redesign, migrations, participant changes, issued QR changes, production writes, merge or deployment. This PR is independent of the other Phase 5 blocks. Final CI evidence is recorded in the PR.

Trailing spaces inside retained SQL templates are intentional: their exact original literal content is preserved.
