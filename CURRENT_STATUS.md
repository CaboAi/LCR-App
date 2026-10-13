# Current implementation

See [README](README.md) and [the current rollout](docs/remove-payments.md). Earlier marketplace scorecards are superseded.

PRs #2 and #3 are merged. The user approved the isolated-demo schema rollout and hosted walkthrough. The [hosted verification record](docs/hosted-demo-walkthrough.md) records the three applied migrations, deployed lease handler (final version 4), follow-up INSERT-returning policy fix, and calendar-date correction proposed in PR #4. Both language signing flows and real Storage/Realtime checks passed. All disposable fixtures were removed and both execution/signing gates are closed. The original project remains untouched; do not run a blind migration push against its unverified schema or the demo's divergent ledger.

The [commission tracking backlog](docs/commission-tracking-notes.md) records agreed listing rates based on one month's rent, agent splits, agency workspaces and permissions. Confirmed policy: one personally posted active listing per individual; landlord-assigned and agency listings do not count against that personal allowance. The current fixed 10% estimate must be replaced by an explicit agreement before real commission-bearing deals are enabled. No commission or agency feature is implemented by these notes.
