# Release integration test groups

The API integration suites need different payment settings and the RLS and
historical QR cases are guarded to fixed local databases. Run them together
with `npm run test:integration:release`; the command validates each target,
runs each group serially, records every result, and exits nonzero if any group
fails. It only accepts loopback PostgreSQL URLs using the test role and the
fixed disposable database names below.

Start the local disposable PostgreSQL service with `npm run test:db:up`, then
set these test-only URLs:

```sh
export RELEASE_TEST_DATABASE_URL='postgresql://testuser:testpassword@127.0.0.1:5433/identifikte_ephemeral_release_fix_test'
export PAYMENTS_DISABLED_TEST_DATABASE_URL='postgresql://testuser:testpassword@127.0.0.1:5433/identifikte_ephemeral_release_disabled_test'
export RLS_TEST_DATABASE_URL='postgresql://testuser:testpassword@127.0.0.1:5433/identifikte_ephemeral_phase4_validation_test'
export HISTORICAL_QR_TEST_DATABASE_URL='postgresql://testuser:testpassword@127.0.0.1:5434/identifikte_ephemeral_phase3_history_fixture_test'
npm run test:integration:release
```

The first group uses only fake Mercado Pago credentials and mocks provider
requests. The disabled-payment group removes those credentials. The RLS group
uses its exact database guard. The original QR-history group also requires
`/tmp/identifikte-phase3-historical-fixture.json`; the runner deliberately
fails that group if the artifact is absent. Do not synthesize data into that
path. `participantCredentials.integration.test.js` contains a separate
synthetic legacy-registration/QR compatibility check, but it does not replace
the missing pre-0116 historical fixture.

The test role/database credentials above belong only to the checked-in local
Docker Compose test service; never point these variables at staging or
production.
