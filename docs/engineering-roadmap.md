# LCR App engineering roadmap

Checkpoint: November 11, 2026, based on GitHub `main` at `7657d57`.
This is the working continuation of the October remediation plan. It records
source progress; see [current implementation](../CURRENT_STATUS.md) for earlier
checkpoints and rollout evidence.

The next milestone is a reliable web demo, followed by a small real-user pilot
only after a separate release decision. LCR does not process rent or deposits.

## Step 12b — database type alignment

Merged packages:

- [PR #16](https://github.com/CaboAi/LCR-App/pull/16): generated schema and
  cleanup/account RPC types.
- [PR #17](https://github.com/CaboAi/LCR-App/pull/17): backend lease query types.
- [PR #18](https://github.com/CaboAi/LCR-App/pull/18): rate-limit query types.
- [PR #19](https://github.com/CaboAi/LCR-App/pull/19): frontend profile and
  listing types with privacy restrictions.
- [PR #20](https://github.com/CaboAi/LCR-App/pull/20): frontend lease types and
  finalization client typing.

The following remaining type-alignment work is implemented on the Step 12 review
branch and awaits merge:

1. **Messages, ratings, saved properties, and audit/API usage types.** Derive
   catalog-backed shapes; align message-to-lead and audit-profile relationships,
   the rating category enum, and nonnull audit metadata. Preserve access rules
   and existing behavior.
2. **Notifications.** Align the user relationship and parameter nullability;
   preserve the existing event handling and the `is_read` update boundary.
3. **Commissions.** Correct the lease reference and nullable joined rent.
   Preserve read-only frontend behavior.
4. **Leads.** Separate readable historical statuses from the four supported
   write statuses. Keep payment states out of the active workflow.

Local frontend and Deno checks pass independently, and the review branch aligns
active query payloads with the verified schema while retaining narrower client
write allowlists. Merge and hosted rollout are tracked separately. [Checks and CI](checks-and-ci.md) and
[schema provenance](generated-database-types.md) describe the evidence.

## Following steps

| Step | Outcome                                                                                                                                               |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12c  | Prepared on the Step 12 review branch: trace active callers and repair or remove stale service paths for properties, leases, ratings and commissions. |
| 13   | Preserve validated signup roles through confirmation and sign-in.                                                                                     |
| 14   | Repair password recovery callbacks, routing and error handling.                                                                                       |
| 15   | Separate demo, staging and live behavior and verify web-first capability gates.                                                                       |
| 16   | Repair live discovery loading, empty, filtered-empty and error states.                                                                                |
| 17   | Build shared, resettable demo fixtures and verify isolation from live calls.                                                                          |
| 18   | Verify Realtime subscription access, delivery and cleanup.                                                                                            |
| 19   | Repair lease-linked review eligibility and uniqueness.                                                                                                |
| 20   | Add bounded summaries and stable pagination, starting separately with listings and messages.                                                          |
| 21   | Walk the reviewed web demo in English and Spanish, including navigation, refresh, deep links and recovery, before a release decision.                 |

Keep one implementation package active at a time. Update this roadmap or the
current checkpoint when a package lands. Track hosted rollout separately from
source completion.
