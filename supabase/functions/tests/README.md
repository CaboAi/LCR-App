# Lease execution tests

`npm test` exercises the real lease-execution handler with injected Auth and database transports: authentication, owner/current-agent authorization, server-derived terms and the default-disabled release gate. It performs no hosted writes.

`LEASE_EXECUTION_MODE` remains unset by default. Existing deployment gates are unchanged. The handler returns `{message, lease}` and does not activate leases; the signing RPC does that after personal renter and landlord signatures.

## Deletion controls

`npm test` also runs the deletion handlers and listing-client transport regressions. `npm run test:cleanup` exercises the forward migration with local PostgreSQL, including rollback, retained records, retry/claim recovery and trusted scheduling configuration.

With Deno 2.9.6 installed, run `npm run typecheck:edge` and `npm run test:edge` from the repository root. The frozen Deno lockfile and explicit test list cover all four entrypoints, authorization tests and the production adapters. Adapter tests permit only their four named environment variables and use synthetic HTTP transports without network permission. They restore their temporary environment/fetch overrides and are separate from the Node test runner because production adapters import Deno npm specifiers. See [checks and CI](../../../docs/checks-and-ci.md) for setup and scopes.

See [Step 8](../../../docs/trusted-photo-cleanup.md) for the pending hosted acceptance and operator rollout. Local tests do not establish provider cron behavior or genuine Auth/Storage deletion.

## Generated lease-query contracts and native SDK transport

The Edge check task includes `lease-runtime.types.ts`, which derives its client
from the production lease factory and checks generated projections, inserts and
result fields. `npm run test:edge` also runs `lease-runtime.deno.ts` with four
named environment permissions and no network permission. It uses synthetic Auth
and PostgREST responses, verifies exact server-derived lease payloads, and preserves
the closed execution gate. No hosted lease, signature or contract is created.
