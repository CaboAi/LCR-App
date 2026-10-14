# PR #2 rollout preflight

Read-only audit on 2026-10-12. PR #2 is merged into `origin/main` at `3bc5ffa`. No hosted data, schema, migration history, functions, secrets or release gates were changed during this audit.

Follow-up on 2026-10-13: the user approved the demo rollout after PR #3 merged. Schema reconciliation, two-party signing and payment removal were applied, the updated handler was deployed, and the real hosted walkthrough completed. See the [current verification record](hosted-demo-walkthrough.md); the findings below preserve the earlier preflight state.

## Isolated demo — kcabxjlytexswalqdvut

The demo is the focused security-test foundation, not a complete application backend. Its only public base tables are `profiles`, `properties`, `leases` and `payments`.

- Profiles, properties, leases and payments each contain zero rows. There are therefore no existing signed/active demo leases requiring reissue.
- The database signing demo gate is `false`.
- `payments` and `leases.deposit_amount` still exist; PR #2 migrations have not been applied.
- `profiles.full_name` is missing. The two-party signing migration references it while backfilling contract snapshots and would fail against this schema.
- `leads`, `commissions` and `notifications` are missing. The removal migration deletes/updates rows in these tables and comments on commissions; it would fail here. Activation also requires the commissions table.
- Other application tables, including messages, saved properties and ratings, are absent. A hosted browse-to-sign walkthrough needs the full relevant app schema and permissions, not just the new signing columns.
- The applied migration ledger uses hosted timestamps/names different from the repository's original history. This is an inventory finding, not a conclusion that all differently named migrations are missing. Compare actual definitions before repairing history or applying schema changes.

The local PR #2 tests used isolated fixtures with the required tables/columns. They did not establish this hosted foundation's compatibility; this preflight establishes that additional schema reconciliation is needed.

## Original project — shwrezrpzwskekiazfbh

The Supabase project API reports `INACTIVE`. Both the read-only migration-list request and database query timed out. Counts, signed/active leases, schema state and backup readiness remain unverified there. Do not infer that it is empty or that PR #2 migrations are applied. The project was not resumed or modified.

## Next work in order

1. Prepared locally: [demo schema reconciliation and approval package](demo-schema-reconciliation.md), including missing app tables/columns, grants, RLS, Auth profile behavior and Storage dependencies. Existing lease/photo security definitions are preserved and checked by `npm run test:demo-schema`. Provider HTTP behavior still needs hosted verification.
2. Review the concrete reconciliation SQL and payment-removal migrations together before hosted application. The historical `20260212151500_fresh_start.sql` contains DROP statements; do not blindly replay the repository migration history over an existing project or mark migrations applied solely because names look similar.
3. After approval, reconcile the isolated demo, apply the two-party signing and payment-removal migrations, deploy the updated lease-execution handler, and have the operator delete both payment functions and retire obsolete secrets as documented in `docs/remove-payments.md`.
4. Test the complete flow with real isolated-demo Auth sessions and Storage, in both languages and across renter/landlord/agent roles. Keep the default signing/execution gates closed outside the explicitly authorized demo test window.
5. Independently verify the intended production target, backups and existing signed documents before coordinating its rollout. Merging source code is not evidence that hosted schema or function changes occurred.

## Commission backlog connection

The new commission requirements are recorded in `docs/commission-tracking-notes.md`. The merged code retains the legacy fixed 10% estimate. Replace that assumption with an explicit agreed listing commission before enabling real commission-bearing deals. No commission feature or agency model was implemented in this preflight.
