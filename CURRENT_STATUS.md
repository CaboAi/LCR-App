# Current implementation

The second Step 12b package aligns lease Auth/admin factories, query projections,
insert payload and returned rows with the generated schema. Compile-only query
contracts and seven native SDK transport tests preserve server-derived lease terms,
owner/assigned-agent authorization, private renter lookups and the closed gate.
See [generated types and lease-query verification](docs/generated-database-types.md).
Frontend/domain and rate-limiter alignment remain Step 12b work; no schema or
hosted setting changed.

The first Step 12b package adds [generated public-schema types](docs/generated-database-types.md)
from a fresh 43-migration native local replay and types the cleanup/account-deletion
RPC boundary. Curated frontend/domain and profile-update restrictions remain
unchanged. CI checks generation provenance; remaining frontend and backend module
alignment is still Step 12b work. No hosted schema or ledger change is implied.

Original Step 12a adds [separate checks and CI](docs/checks-and-ci.md): frontend
checks retain their existing scope, all four Edge entrypoints pass Deno checks,
and 98 native backend tests include the production adapters. Frozen backend
dependencies and three independent GitHub Actions jobs cover frontend, database
models and Edge functions without hosted credentials or deployment commands.
Generated schema types and service/query repair remain Step 12b/12c.

October 17, 2026 source checkpoint: PRs #12 and #13 are included in `main` at
`b91c245c0c9435b8f1a7cba7150bd104ce939f85`. Original Step 10's compatible dependency
repairs and framework follow-ups are shipped; the two unresolved tooling advisory
packages have no published patch. See [tooling security](docs/tooling-dependency-security.md).

Original Step 11 source replay acceptance is complete: [migration replay](docs/migration-replay.md)
passes all 43 migrations in the explicit local provider model, preserves populated
historical data, refuses destructive reset with existing accounts, and disables
unsafe seed/setup shortcuts. Native clean replay also passes all 43 migrations on
an isolated Docker-backed Supabase stack (PostgreSQL 17.11, pg_net 0.20.4), without
SQL substitutions or provider fixtures. Twenty-two actual local Auth/PostgREST/
Storage checks pass, with fixture cleanup complete. Real CLI testing exposed the
absence of implicit migration transactions; source transaction boundaries and the
shared harness were corrected. Populated native forward acceptance also passes:
12 staging checks, four unchanged remaining files applied by the local CLI, and
21 verification assertions, including real Auth-table provisioning/email hooks.
See the [native evidence](docs/migration-replay-provider-evidence-2026-10-17.json).
The existing hosted catalog/ledger transition remains a separate required review
before any rollout. No hosted project or background schedule was changed. Hosted privacy verification
documentation remains separately tracked in open PR #8.

## Historical rollout notes

The notes below record earlier source/rollout checkpoints and are not a fresh
hosted catalog audit; their pending-state statements must be read at those dates.

See [README](README.md) and [the current rollout](docs/remove-payments.md). Earlier marketplace scorecards are superseded.

PRs #2–#6 are merged. The user approved the isolated-demo schema rollout and hosted walkthrough. The [lease verification record](docs/hosted-demo-walkthrough.md) records two-party signing, real Storage/Realtime checks, INSERT-returning policy and calendar-date fixes. Payment functions and obsolete Vercel Stripe configuration were removed. The original project remains untouched; do not blindly push migrations against its unverified schema or the demo's divergent ledger.

[Step 8: trusted photo cleanup and account deletion](docs/trusted-photo-cleanup.md) was approved, applied, deployed and verified on the isolated demo on October 15. The [hosted record](docs/hosted-photo-cleanup-2026-10-15.md) documents 44 genuine hosted checks, successful rollback/byte preservation, owner/agent deletion, concurrent claim/ID races and actual scheduled recovery. All disposable accounts, public app rows and Storage objects are gone; 21 completed jobs, 11 private completion events and 21 permanent ID reservations intentionally remain. One background job is active. Signing and formal execution remain closed; the original project and frontend environment pairing were not changed. Next original repair is Step 9: profile/contact privacy.

[Step 9: profile/contact privacy](docs/profile-contact-privacy.md) is implemented for source review with an **unapplied** migration. Email, phone, persona and account dates move to owner-only `profile_accounts`; scoped display names/avatars/bio remain in `profiles`. The user confirmed contacts must stay private even between lease parties. Own-profile edits are atomic, account switching clears private drafts, and chat/inquiry/lease screens no longer request counterpart contacts. Local verification includes 23 privacy database checks, 445 unit/transport tests and the existing lifecycle/cleanup suites. Hosted access verification and coordinated frontend rollout still require separate approval; the original project is untouched. Step 10 is dependency/runtime hygiene after the Step 9 rollout.

The [commission tracking backlog](docs/commission-tracking-notes.md) records agreed listing rates based on one month's rent, agent splits, agency workspaces and permissions. Confirmed policy: one personally posted active listing per individual; landlord-assigned and agency listings do not count against that personal allowance. The current fixed 10% estimate must be replaced by an explicit agreement before real commission-bearing deals are enabled. No commission or agency feature is implemented by these notes.
