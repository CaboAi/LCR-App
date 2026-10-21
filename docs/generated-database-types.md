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

## Remaining Step 12b work

Frontend/client modules still use their prior types. Lease alignment is separately
tracked in PR #17, verified open and unmerged on October 21, 2026. Future packages
should align each remaining boundary with the generated schema and
retain narrower domain/permission payloads. Known differences include nullable
listing arrays, lease consent fields, relationship metadata and enum definitions.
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

## Rate-limit query alignment

Both inline clients in `rate-limit-middleware/index.ts` now use
`GeneratedDatabase`; the usage insert also uses `satisfies` with the generated
`api_usage.Insert` type. The exact-count query, owner and timestamp filters,
insert payload, 50-request/24-hour limit, callback/serve wiring and responses are
unchanged. The file also follows repository Prettier formatting. Generated types,
provenance, migrations, dependencies and frontend permission types are unchanged.

Scratch copies of the actual production entrypoint reproduce acceptance of an
invented insert column before this repair, then reject that column, a missing
required user ID, an incorrect insert value and nonexistent tables through the
admin and Auth clients after it. Restored copies pass the existing frozen-lockfile
Edge check task. Removing types and formatting with the same compiler produces
identical minified runtime JavaScript before and after this repair.

The entrypoint starts `serve` on import, so this type-only slice does not import it
into a runtime test or refactor its handler. The compile probes execute no Auth
lookups, requests or inserts. Repository reference searches still find the README
invocation example and no application caller; this repair retains the endpoint.
This independent package is based on `main` at `06570dc` and excludes PR #17.
