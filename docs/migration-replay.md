# Step 11 — migration replay and safe forward rollout

Prepared October 16, 2026 (checks continued October 17 UTC) on
`fix/migration-replay`, based on main `b91c245`.
This work prepares local reproducibility and reviewed forward changes. It does not
apply migrations, repair history, deploy functions, or change any hosted project.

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

## Real local stack acceptance — pending

Full Docker-backed Supabase replay with genuine provider extensions is **PENDING**
an available user Docker engine. Do not report provider replay complete from the
PGlite result. Once available, use a new throwaway work directory with a unique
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
  branch was removed. No source-review blocker remains for a draft PR.
- Automatic approval review rejected a direct `supabase:push` smoke test because a
  guard failure could reach a hosted project. It was not run; fake-CLI negative
  tests and explicit package-script inspection provide the command-guard evidence.
- **Provider acceptance remains pending.** Docker Desktop did not respond; the
  user was asked to finish engine startup. No hosted SQL, ledger change, reset,
  seed, function deployment or provider substitution was performed to bypass it.
