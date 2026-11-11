# LCR App engineering instructions

This checkout is the rental application, `CaboAi/LCR-App`. The rental
marketing site is a separate repository.

## Start and finish a package

- Verify the repository root, remote, active branch and working-tree status.
  Fetch `origin/main` and check relevant pull requests before choosing a base.
  Preserve unrelated edits and branches. Start new work from current main
  unless the package intentionally depends on an identified open change.
- Read [Current status](CURRENT_STATUS.md), then the
  [engineering roadmap](docs/engineering-roadmap.md). Pick one bounded outcome
  per chat and pull request. Start from the repository project folder.
- Own integration and verification. Use subagents for clearly assigned
  implementation or testing work and for an independent review of material
  changes. Keep write ownership separate and verify their results yourself.
- Run the relevant checks in [Checks and CI](docs/checks-and-ci.md). Report what
  was verified, what remains open, and the next package. Keep durable progress
  in the repository and pull requests; chat history is supplemental.
- Use conventional commits and small pull requests. The repository owner
  merges pull requests.

## Product and operational boundaries

- LCR supports listings, communication and lease signing. It does not handle
  rent, deposits or payouts. Subscription billing is separate work.
- Contact details remain owner-only. The renter signs first and the landlord
  personally countersigns. Agents cannot sign for the landlord. Preserve
  lease and commission records when evaluating account deletion.
- Treat generated types as database shape, not permission or product workflow.
  Keep the curated frontend restrictions and validate values at runtime when
  needed. Follow [generated type provenance](docs/generated-database-types.md)
  instead of editing the generated schema types by hand.
- Source changes and local tests do not authorize hosted database changes,
  migration ledger edits, backend deployments, or opening signing and execution
  gates. Those require a separate, explicitly approved rollout.
