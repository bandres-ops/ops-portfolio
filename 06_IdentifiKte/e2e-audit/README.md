# Critical browser journey

`npm run test:critical` runs `tests/critical-flows.spec.js`; the Playwright
configuration also limits this project to that spec. The journey covers the
organizer login, event creation and publication, the public registration page,
the mocked Mercado Pago checkout and signed payment webhook, QR creation and
staff check-in, complimentary registration, plan entitlement, and tenant
isolation.

## Isolated runtime

The runner and API use the same `TEST_DATABASE_URL`. It must target a local
PostgreSQL database named `identifikte_ephemeral_<purpose>_test`, owned by
`testuser`; `DATABASE_URL`, when set, must be identical. The test refuses
production mode, remote hosts, non-test database names, and mismatched URLs.
The CI job provisions a fresh PostgreSQL 16 service for each run. It starts the
API, Vite admin, and the Mercado Pago HTTP mock locally; Redis and real payment,
email, and cloud services are disabled.

For a local run, provide a disposable PostgreSQL database and set both URL
variables to the same local target before running `npm ci`, `npm run test:config`,
`npm run test:install`, and `npm run test:critical`. Do not point these
variables at a shared, staging, or production database.

## CI evidence

The active check is `.github/workflows/ci.yml` at the repository root; nested
workflow YAML is not executed by GitHub Actions. The `critical-browser-e2e` job
installs Chromium from the Playwright version in the lockfile and invokes the
named critical spec. No `continue-on-error` or failure suppression is used.
On failure, CI retains the HTML report, screenshots, and video for seven days.
Playwright tracing is disabled to avoid recording authorization headers or
session tokens. All login and provider credentials are fixed test-only values;
the job uses no GitHub secrets.
