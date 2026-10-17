# Current implementation

October 16, 2026 source checkpoint: PRs #12 and #13 are included in `main` at
`b91c245c0c9435b8f1a7cba7150bd104ce939f85`. Original Step 10's compatible dependency
repairs and framework follow-ups are shipped; the two unresolved tooling advisory
packages have no published patch. See [tooling security](docs/tooling-dependency-security.md).

Original Step 11 is in progress: [migration replay](docs/migration-replay.md)
passes all 43 migrations in the explicit local provider model, preserves populated
historical data, refuses destructive reset with existing accounts, and disables
unsafe seed/setup shortcuts. Actual Docker-backed provider verification and the
existing hosted catalog/ledger transition remain pending. This source checkpoint
does not apply migrations or change a hosted project. Hosted privacy verification
documentation remains separately tracked in open PR #8.

## Historical rollout notes

The notes below record earlier source/rollout checkpoints and are not a fresh
hosted catalog audit; their pending-state statements must be read at those dates.

See [README](README.md) and [the current rollout](docs/remove-payments.md). Earlier marketplace scorecards are superseded.

PRs #2–#6 are merged. The user approved the isolated-demo schema rollout and hosted walkthrough. The [lease verification record](docs/hosted-demo-walkthrough.md) records two-party signing, real Storage/Realtime checks, INSERT-returning policy and calendar-date fixes. Payment functions and obsolete Vercel Stripe configuration were removed. The original project remains untouched; do not blindly push migrations against its unverified schema or the demo's divergent ledger.

[Step 8: trusted photo cleanup and account deletion](docs/trusted-photo-cleanup.md) was approved, applied, deployed and verified on the isolated demo on October 15. The [hosted record](docs/hosted-photo-cleanup-2026-10-15.md) documents 44 genuine hosted checks, successful rollback/byte preservation, owner/agent deletion, concurrent claim/ID races and actual scheduled recovery. All disposable accounts, public app rows and Storage objects are gone; 21 completed jobs, 11 private completion events and 21 permanent ID reservations intentionally remain. One background job is active. Signing and formal execution remain closed; the original project and frontend environment pairing were not changed. Next original repair is Step 9: profile/contact privacy.

[Step 9: profile/contact privacy](docs/profile-contact-privacy.md) is implemented for source review with an **unapplied** migration. Email, phone, persona and account dates move to owner-only `profile_accounts`; scoped display names/avatars/bio remain in `profiles`. The user confirmed contacts must stay private even between lease parties. Own-profile edits are atomic, account switching clears private drafts, and chat/inquiry/lease screens no longer request counterpart contacts. Local verification includes 23 privacy database checks, 445 unit/transport tests and the existing lifecycle/cleanup suites. Hosted access verification and coordinated frontend rollout still require separate approval; the original project is untouched. Step 10 is dependency/runtime hygiene after the Step 9 rollout.

The [commission tracking backlog](docs/commission-tracking-notes.md) records agreed listing rates based on one month's rent, agent splits, agency workspaces and permissions. Confirmed policy: one personally posted active listing per individual; landlord-assigned and agency listings do not count against that personal allowance. The current fixed 10% estimate must be replaced by an explicit agreement before real commission-bearing deals are enabled. No commission or agency feature is implemented by these notes.
