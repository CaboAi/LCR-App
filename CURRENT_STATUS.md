# Current implementation

See [README](README.md) and [the current rollout](docs/remove-payments.md). Earlier marketplace scorecards are superseded.

PR #2 is merged. The [read-only rollout preflight](docs/rollout-preflight.md) found an incomplete isolated-demo schema and an inactive original project. The [local reconciliation and approval package](docs/demo-schema-reconciliation.md) is prepared with role/security and lifecycle checks. All hosted schema changes remain unapplied pending approval; do not run a blind migration push.

The [commission tracking backlog](docs/commission-tracking-notes.md) records agreed listing rates based on one month's rent, agent splits, agency workspaces and permissions. Confirmed policy: one personally posted active listing per individual; landlord-assigned and agency listings do not count against that personal allowance. The current fixed 10% estimate must be replaced by an explicit agreement before real commission-bearing deals are enabled. No commission or agency feature is implemented by these notes.
