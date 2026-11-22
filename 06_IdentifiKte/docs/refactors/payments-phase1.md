# Mercado Pago refactor boundaries

The existing HTTP controller and checkout/webhook entry points remain compatible.
Request extraction and response mapping stay in the controller. Checkout
validation, coupons, pricing, locking, persistence, access delivery and provider
preference construction have separate, bounded responsibilities.

`createRegistrationCheckout` owns the checkout connection, transaction lifecycle,
release flag and existing post-checkout transaction wrappers.
`executeWebhookUseCase`, called by the original webhook facade, owns the receipt,
dispute and payment transaction lifetimes, rollback and connection release.
New helper modules receive the existing client and do not begin, commit, roll
back or release it. Provider HTTP requests remain outside the corresponding
database transactions. Wallet lock order and receipt idempotency are retained.

The normal lint command enforces complexity <=20, files below 200 lines and HTTP
handlers below 100 lines in this scope, without new lint suppressions. The largest
production file is the 178-line checkout use case; the largest handler is 52 lines.

Compatibility verification compares 25 scenarios against the pre-refactor
controller: HTTP responses/errors, SQL parameters, transaction order and effects
on identity, QR and email. Splitting the synthetic test support was also checked
against its original version for those same traces. Local validation includes
103 payment-related tests and 24 kit/card/identity regressions.

No routes, monetary policies, migrations or production data are changed. Full CI,
integration and browser E2E remain required before merging this independent PR.
