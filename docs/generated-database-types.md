# Generated database types — first Step 12b package

`src/types/database.generated.ts` records the real public catalog after a clean
replay of all 43 source migrations on disposable local Supabase. Supabase CLI
2.121.0 generated the output against PostgreSQL 17.11. Two independent invocations
produced identical output; Prettier formatting is the only transformation.
The [provenance record](generated-database-types-provenance.json) contains the
source revision, migration versions and LF-normalized SHA-256 hashes, provider
catalog, raw and formatted output hashes, and scope limitations.

This generated schema is separate from `src/types/database.ts`. The latter still
contains curated frontend/domain types and restricted client update payloads,
including profile privacy restrictions. Generated database update types describe
columns; they do not represent authorization or permission to write those columns.
Do not replace the curated types wholesale with raw generated types.

## First typed backend boundary

The cleanup/account-deletion adapter now uses `SupabaseClient<GeneratedDatabase>`
and typed Auth/client factories. Its five cleanup/account RPCs receive generated
argument and result checks. The unchecked claimed-job cast and handwritten path
row annotation are removed. Cleanup jobs retain their raw RPC shape until the
existing UUID, bucket and prefix guards validate them before Storage operations.
All runtime guards, retry behavior and account-deletion restrictions remain.
Argument objects also use `satisfies` with their generated function signature:
the SDK's generic inference alone can permit an extra argument alongside valid
optional arguments. A deliberate typo in the actual adapter is rejected.

The generator represents default-NULL UUID arguments as optional strings. The
adapter now omits absent arguments instead of sending explicit nulls; PostgreSQL
uses the existing NULL defaults. Native transport assertions cover user, worker
and account contexts, plus invalid bucket and failed Storage transport retries.

`tests/deletion-runtime.types.ts` derives its client from the production injection
boundary, then checks valid RPC calls/results and intentional invalid contracts.
These compile-only cases run in the Edge check task; they never invoke RPCs.
They catch a return to an untyped boundary as unused expected-error directives.

## Regeneration and staleness

Use a fresh disposable work directory as described in the
[migration replay guide](migration-replay.md). Verify its local project identity,
loopback ports, no remote linkage, seed disabled and exact migration copies before
starting it. Generate only from that reviewed local target:

```sh
npx supabase@2.121.0 gen types typescript --local --schema public --workdir <verified-disposable-directory>
```

Capture stdout only after a successful exit; format the generated output using
the repository's pinned Prettier. Repeat generation and compare it, then update
the provenance hashes from the actual catalog and source. Do not manually narrow
the generated schema or use `--linked`, a hosted project ID or a database URL.
Remove only that disposable stack after recording verification.

`npm run types:check` verifies the checked-in types and complete migration manifest
against their provenance without Docker, credentials or network access. The
frontend CI job runs it before typechecking. A changed migration or generated
artifact requires regeneration and a reviewed provenance update; this hash check
does not independently introspect a live database.

## Remaining work at the first package checkpoint

Later packages completed the frontend table alignment; see the
[remaining table types record](generated-remaining-table-types.md).

See the [engineering roadmap](engineering-roadmap.md) for merged packages and
the remaining frontend domains. Align each boundary with the generated schema
and retain narrower domain and permission payloads.
The historical catalog still contains the unused `Deposit Paid` lead-status enum
value; generation records it faithfully and adds no payment behavior.

No schema, hosted project, signing gate, billing, or account deletion policy was
changed. Local type generation does not certify hosted schema/ledger compatibility.

## Verification

The Edge check includes eight intentional negative type contracts derived from
the actual production client boundary. Scratch-copy checks verify that an actual
RPC argument typo and an untyped production client both fail; restored code
passes. Separate scratch changes to a migration and the generated output both
fail provenance validation, and restored artifacts pass.

The native adapter suite adds invalid-bucket and Storage transport rejection
cases. Together with authorization tests it runs 100 backend tests, covering
retry before any unauthorized Storage access and preserving account restrictions.
These tests use synthetic transports, not hosted requests.

## Lease-query alignment — second Step 12b package

The lease adapter's Auth/admin factories and the handler's injected `from` boundary
now use the generated database schema. Property/renter projections and the returned
lease row infer their actual fields; the lease insert uses an explicit generated
`Insert` check for required and unknown columns. Six compile-only contracts derive
from the actual production factory and reject invented fields/tables, incomplete
inserts, incorrect result types and invalid projections. These run in the existing
Edge check task alongside the cleanup contracts.

The SDK's generated row types do not enforce lease workflow states: the database
represents status as text. Existing runtime authorization, server-derived rent and
dates, signature workflow, generic errors and the disabled execution gate remain
unchanged. Frontend/domain/profile permission types and generated artifacts are
unchanged; no migration or regeneration is needed for this package.

Seven new native SDK transport tests cover owner/assigned-agent success, outsider
denial, the closed gate, missing property/renter and redacted insert failure. They
assert exact query projections/filters and insert keys, ignore forged client rent,
status and dates, and verify the response. They mock HTTP without network
permission and restore four named environment variables and fetch after every
case. An isolated-demo URL is used only to exercise the existing test-mode gate;
no real Auth lookup, database write or lease creation occurs.

The complete native backend suite now runs 107 tests: 90 authorization, 10 cleanup
adapter and seven lease adapter tests. Existing Node handler fixtures retain their
test-only query-builder cast; production clients and queries have no such cast.
