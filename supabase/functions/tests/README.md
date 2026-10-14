# Lease execution tests

`npm test` exercises the real lease-execution handler with injected Auth and database transports: authentication, owner/current-agent authorization, server-derived terms and the default-disabled release gate. It performs no hosted writes.

`LEASE_EXECUTION_MODE` remains unset by default. Existing deployment gates are unchanged. The handler returns `{message, lease}` and does not activate leases; the signing RPC does that after personal renter and landlord signatures.

## Deletion controls

`npm test` also runs the deletion handlers and listing-client transport regressions. `npm run test:cleanup` exercises the forward migration with local PostgreSQL, including rollback, retained records, retry/claim recovery and trusted scheduling configuration.

With Deno 2 installed, run `deno test --allow-env supabase/functions/tests/deletion-runtime.deno.ts` to test the production adapters and Supabase SDK with synthetic HTTP transports. These tests restore their temporary environment/fetch overrides and make no hosted requests. They are separate from the Node test runner because production adapters import Deno npm specifiers.

See [Step 8](../../../docs/trusted-photo-cleanup.md) for the pending hosted acceptance and operator rollout. Local tests do not establish provider cron behavior or genuine Auth/Storage deletion.
