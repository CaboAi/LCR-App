# Step 12b/12c — client contracts and service review

The Step 12b source changes align the curated frontend table rows and relationship
metadata with the generated catalog. The frontend client permits notification
updates only to `is_read`, exposes commissions and notification inserts as
read-only, and restricts property updates to columns granted in the replayed
schema. These compile-time types complement the database's grants and row-level
policies; they do not replace them. Historical lead statuses remain readable,
while application status writes retain the four supported choices.

Step 12c traces and repairs the selected domains:

- **Properties:** listing creation/editing calls typed insert/update adapters.
  Synthetic SDK transport tests cover the paused initial insert, ID-filtered
  update, returned ID, mismatched/missing IDs and errors. The existing photo
  submission tests continue to cover upload order and account context. Discovery
  queries use typed listing and rating projections.
- **Leases:** renter and owner dashboards call typed query adapters. Tests cover
  renter filters, owner/assigned-agent selection, inaccessible property joins and
  provider errors. The existing retry remains. The lease-execution service checks
  the Edge response before using its ID. The signing screen reads the typed lease
  query and rejects malformed non-null contract snapshots before rendering terms.
- **Ratings and commissions:** the live review insert and agent commission query
  have typed adapters and synthetic SDK transport tests for query scope, payloads
  and errors. Rating display uses only fields its query actually returns. The
  unused review-submission/check hook and service methods were removed after a
  repository-wide caller search: their `leaseId` was never included in the insert,
  and their uniqueness check was not lease-specific. The live ReviewSystem
  remains in place, with no new claim of lease-linked uniqueness or eligibility.

The property/lease/ratings/commission service hooks not used by current screens
remain typed; they are not evidence of active screen behavior. The existing
subscription lifecycle and realtime payload assertions are separate Step 18 work;
lease-linked reviews remain Step 19. Discovery empty/error/demo behavior remains
Steps 15–17. No hosted service, migration, release gate, billing or payment
processing was changed. Local tests and generated types do not certify the hosted
schema or establish a live-user rollout.
