# Payment-handler authorization regression tests

Run from the repository root with Node 24 or another Node version supporting TypeScript type stripping:

```powershell
node --test supabase/functions/tests/payment-auth.test.ts
```

The suite calls the actual exported handlers in `_shared/payment-handlers.ts`. Only external Auth lookup, Supabase query transport and Stripe transport are injected. It exercises header parsing, verified-user requirements, methods/body validation, collection containment, authenticated payer/lease/payment authorization, closed-state rejection, intent linkage and the permitted renter path. Rejected requests must not initialize Stripe or invoke database mutations; failed authentication must not initialize the privileged database client either. Pure gate tests permit collection only with explicit test mode and a test-secret prefix; they reject live keys. These checks do not establish that a supplied Stripe key is authentic or funded.

Lease-state cases reject closed, unknown, null and rejected states while preserving the existing pending, sent_for_signature and active workflows. This compatibility allowlist does not establish the final signing/payment activation rules; those remain a separate lease-state repair.

Invalid/expired/non-user-key cases simulate rejection by the authoritative Auth adapter. They do not prove that deployed Supabase Auth validates actual JWT signatures/expiry. Confirm that adapter and deployed function configuration with separately recorded cloud checks. Authorized paths use synthetic dependencies and do not establish Stripe integration success, real database behavior, idempotency, or settlement reconciliation.

No environment credentials, database fixtures, network access or Stripe keys are required. The Node module-type warning is harmless for this isolated test command; do not change the application's package module type merely to suppress it.

## Hosted disabled-collection checks

`node scripts/test-payment-functions.mjs` checks only the approved demo project `kcabxjlytexswalqdvut`. Supply `LCR_TEST_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and the three synthetic `LCR_TEST_PAYER_TOKEN`, `LCR_TEST_RECIPIENT_TOKEN`, `LCR_TEST_OUTSIDER_TOKEN` access tokens through secure environment configuration. The optional `SUPABASE_ANON_KEY` adds a legacy-key rejection check. The script verifies token identities, uses no service key, and refuses another destination. Do not print credentials or use existing accounts.

An operator must create the temporary Auth identities `10000000-0000-4000-8000-000000000001` through `...0003`, then verify complete public-table snapshots before/after and remove the identities, sessions and refresh tokens even if a check fails. No public-table fixtures are needed: collection is disabled before privileged reads. Account creation and cleanup are outside the script. The hosted suite requires the exact disabled response, so it cannot pass solely because configuration or authentication is broken.

The deployed functions require a verified user and default to disabled collection. Only explicit `PAYMENTS_MODE=test` plus a test `STRIPE_SECRET_KEY` can enable provider calls. Do not enable this branch in the shared demo before the full schema and payment integration gates are ready. A live key never enables collection. Positive Stripe processing remains a separate integration check; this suite deliberately performs no charges or settlement writes.
