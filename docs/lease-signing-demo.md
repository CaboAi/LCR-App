# Demo lease signing

`finalize_lease_signature` records assent to immutable, private, client-generated demonstration files. It does not verify PDF content or turn these drafts into legally validated contracts. The existing default-disabled signing gate is preserved.

The renter uploads a new version, accepts versioned consent and signs first, producing status `signed`. The landlord personally reviews the same terms in the renter's contract language, draws a separate signature and uploads a new PDF containing both signatures. The same RPC authenticates the landlord, records separate evidence and atomically sets `active`. An assigned agent may prepare and view the lease but cannot countersign.

Both actors use their ordinary Auth sessions and the standard Storage upload API. All objects remain immutable and participant-only. Exact retries preserve the selected version and evidence; clients cannot directly edit lease status or terms.

See [rollout](remove-payments.md) before applying the unapplied migrations. Existing signed/active leases require a reviewed reissue because earlier drafts have different terms.
