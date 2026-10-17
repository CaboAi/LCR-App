# Step 11 — migration replay and safe forward rollout

October 17, 2026 source checkpoint on
`fix/migration-replay`, based on main `b91c245`.
This work prepares local reproducibility and reviewed forward changes. It does not
apply hosted migrations, repair hosted history, deploy functions, or change any hosted project.

## What was broken

The original chronological replay stopped after 14 files: the historical deletion
webhook requested extension `net`; the provider extension is `pg_net`, while its
HTTP functions live in schema `net`. With that installation modeled locally, the
next omission stopped replay after 39 files: `lcr_private.app_actor()` and the
application foundation installed manually on the demo were absent from source
migration history. Passing narrow feature fixtures had not established full replay.

The historical fresh-start migration also dropped application tables without an
empty-data check. Automatic seed data contained fixed Auth records, obsolete
profile columns and trigger disabling, incompatible with the current schema.
Legacy setup/push shortcuts could target existing CLI linkage without the reviewed
schema inventory required by the hosted rollout records.

Real local CLI acceptance then exposed a transaction assumption hidden by the
earlier model harness: the CLI did not implicitly wrap these migrations in a
transaction. Explicit `BEGIN`/`COMMIT` now protect the historical reset, trusted
cleanup and profile-privacy migrations. The shared test harness was corrected to
respect source-owned transactions rather than conceal missing transaction bounds.

## Repairs and boundaries

- The historical extension statement now names `pg_net` correctly. The later
  trusted photo-cleanup migration still retires the obsolete request-header-based
  webhook; the repair does not revive it as the supported cleanup mechanism.
- The historical reset locks Auth users and the three business tables, refuses
  any existing rows, and performs the reset in the same migration transaction.
  This closes a signup/data race; it does not make remote reset safe.
- `20261013183000_reconcile_replay_foundation.sql` bridges the omitted application
  foundation before trusted cleanup/privacy migrations need it. It preserves known
  historical rows and tables, replaces the specifically inventoried old policies
  and hooks, requires a closed signing gate, and rejects unexpected foundations.
  An already-reconciled database is refused before changes. Its actual catalog
  and divergent ledger need separate review; the bridge does not certify or
  overwrite an existing deployment's security definitions.
- `supabase/seed.sql` is now comments only and automatic seeding is disabled.
  No fixed Auth credentials or runnable archive of the obsolete seed remains.
  Optional synthetic accounts require an explicit disposable-local fixture runner
  using current Auth provisioning; do not disable security triggers to seed them.
- The JavaScript helper refuses legacy `push`/`setup` before reading `.env` or
  spawning a CLI. Explicit link-only operation remains available; linking does not
  approve a rollout. The legacy PowerShell setup helper refuses immediately and
  directs operators to linking and the reviewed rollout documentation. Package
  `supabase:push` now routes through the same refusing helper; setup also refuses.

The [machine-readable audit record](migration-replay-evidence-2026-10-16.json)
includes old/new historical-file checksums and the complete replay manifest.
Hashes use UTF-8 with LF newlines. Preserve this record alongside the source commit
and actual hosted migration-version mappings. The bridge file was created using
Supabase CLI 2.121.0, then placed before its historical dependent version for local
chronological replay; this is not an authorized hosted ledger transition.

## Run the local model

`npm run test:migrations` executes all **43** chronological migration files in
disposable PGlite using a provider schema model. The fixture creates no application
tables to hide missing DDL. The sole migration statement substituted is `pg_net`
installation, which PGlite cannot load; its HTTP stub raises rather than making
network requests. SQL files execute transactionally and failures stop replay.

This proves compatibility with the modeled provider catalog and SQL behavior.
It does **not** prove real extension installation, Auth/JWT issuance, Storage HTTP,
Realtime, PostgREST behavior, Edge Function deployment or background delivery.
No hosted service is contacted by this model.

Command negatives use an isolated fake CLI and assert zero mutation calls;
reset/foundation checks exercise data preservation and refusal. Independent review
identified gaps in an earlier already-reconciled acceptance branch. That acceptance
branch was removed; the migration now refuses all such targets before changes.

## Real local stack acceptance

An isolated Docker-backed Supabase stack, `lcr-replay-20261017`, passed all **43**
chronological migrations on genuine PostgreSQL **17.11** with **pg_net 0.20.4**.
This clean replay used the real provider catalog, including Storage ownership by
`supabase_storage_admin`; it used **no SQL substitutions or provider fixture**.
The unrelated local stack was not targeted.

The same temporary stack passed **22 actual Auth/PostgREST/Storage HTTP checks**:
three random synthetic users obtained real password sessions; provider hooks
provisioned display/private accounts; private contact reads and paused-listing
access were scoped correctly; an owner inserted a paused listing with returning
data; real avatar/photo bytes survived authorized replacement and rejected
outsider writes; a service-created private nonlegal PDF existed while outsider
download and signed-URL requests were denied. Fixture cleanup completed. No lease,
commission, contract, signing or execution action was created by these checks.

The populated native forward path also passed. The disposable stack was reset
through the first **39 migrations**, **12 staging checks** established historical
fixtures, and `migration up --local` applied the remaining **four unchanged source
files**. **Twenty-one verification assertions** passed: 19 covered retained data,
schema/security state and the closed gate, while two exercised actual provider
Auth-table provisioning and email-synchronization hooks. These are SQL trigger
assertions, separate from the 22 real HTTP checks above.

Source Step 11 replay acceptance is complete. The
[native provider evidence](migration-replay-provider-evidence-2026-10-17.json)
records this distinct acceptance layer. Existing hosted catalog/ledger transition
still requires separate review before any rollout. No hosted project or background
schedule was changed; concurrency and background-worker acceptance are outside
this replay acceptance scope.

Native refusal probes also passed: the populated historical reset and the
already-reconciled foundation bridge refused with their expected errors. Catalog
and data digests across 20 tables were identical before and after both probes;
the signing gate stayed closed. The disposable project was then stopped and its
volumes removed; the unrelated existing local database remained running.

To reproduce provider acceptance, use a new throwaway work directory with a unique
local project ID and only the reviewed configuration/migration inputs. Copy no
`.env`, credentials, linked-project metadata, or operational Vault/scheduler SQL.

Before resetting, verify the directory, unique local container/stack identity,
loopback endpoint/ports, absence of shared data and remote linkage, and that the
operator accepts destruction of that disposable local stack. Discover supported
CLI flags with `--help`; use explicit local targeting and skip seeds. Never pass
`--linked`, an arbitrary connection URL, or forwarded unreviewed arguments. No
runnable reset command against the existing checkout/linkage is supplied here.
Check real `pg_net` installation, all chronological SQL, final RLS/grants/hooks,
closed signing/execution gates and absence of automatic Auth fixtures. Record CLI,
Postgres/provider versions, file hashes, outcomes and limitations.

## Existing hosted projects require a separate forward review

The foundation bridge is intentionally backdated to satisfy clean source order.
That does not authorize inserting it into a divergent hosted ledger. Consult
[the demo reconciliation record](demo-schema-reconciliation.md),
[rollout preflight](rollout-preflight.md), and
[hosted cleanup source/version mapping](hosted-photo-cleanup-2026-10-15.md).
Do not use `--include-all`, mark migrations applied automatically, replay the
historical reset, or infer absence from mismatched timestamps. Inventory actual
definitions/data first, verify backups and existing signed documents, and prepare
only the missing forward changes for the explicitly identified target.

The cleanup schedule remains a separate reviewed operator package outside replay.
It requires deployed handlers, matching worker/Vault credentials and provider
extensions, and enforces the isolated demo URL. Do not weaken that check to obtain
a local pass. Preserve current hosted settings and closed release gates.

References: [CLI reset scope](https://supabase.com/docs/reference/cli/supabase-db-reset),
[seed behavior](https://supabase.com/docs/guides/local-development/seeding-your-database),
[pg_net extension](https://supabase.com/docs/guides/database/extensions/pg_net).

## Final integrated validation

- `npm run test:migrations`: all **43 migrations** execute in the provider model;
  **three reset** and **six foundation/forward-path** tests pass. Existing rows
  survive the supported historical upgrade; already-reconciled targets are refused.
- `npm test`: **445 existing tests**, PDF dependency-graph check, **13 Router
  assertions**, **four Xcode/UUID tests**, and **17 command/seed checks** pass.
- Separate local database suites pass: **23 reconciliation**, **23 privacy**,
  **38 cleanup/account**, and **31 lifecycle** checks.
- Typecheck and production web build pass. Lint reports **zero errors and 78
  existing warnings**; EN/es-MX parity remains **384 keys each**.
- Independent review retested both reported guard defects after the acceptance
  branch was removed. No source-review blocker remains for PR review.
- Automatic approval review rejected a direct `supabase:push` smoke test because a
  guard failure could reach a hosted project. It was not run; fake-CLI negative
  tests and explicit package-script inspection provide the command-guard evidence.
- Native clean replay passes all **43 migrations** with genuine provider catalog
  and extensions; **22 real local HTTP checks** pass and fixture cleanup completes.
  Native populated forward acceptance also passes: **12 staging checks**, four
  unchanged migration files applied through the CLI, and **21 verification
  assertions**. The post-transaction-wrapper model replay/reset/foundation,
  privacy, cleanup and reconciliation suites were independently rerun successfully;
  fresh lint reports zero errors and 78 warnings.
- Source Step 11 replay acceptance is complete. Provider SQL/HTTP acceptance does
  not establish hosted catalog or migration-ledger compatibility.
- No hosted SQL, ledger change, reset, seed, function deployment or scheduler
  installation was performed. Existing hosted catalog/ledger transition remains a
  separately reviewed blocked gate.
