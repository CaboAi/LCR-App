# Step 12b — frontend lease type alignment

The frontend `Lease` row and its relationship metadata now derive from the
generated catalog. This adds the omitted nullable `signature_consent_version`
and `signature_consented_at` fields. Lease status remains a database string;
the existing known-status union and runtime workflow guards keep their roles.
`Json` already includes null, so this does not change contract snapshot nullability.

## Preserve the existing write surface

`LeaseInsert` and `LeaseUpdate` use generated types with the exact prior thirteen
keys: identity, property/renter IDs, dates, status, rent, envelope, signature and
document URLs, signed timestamp and creation/update timestamps. Required insert
fields and nullable values come from the generated definitions. New readable
consent fields, signing actors/versions, landlord signature fields and contract
snapshots are not added to these writable payload types.

These types describe the existing frontend payload surface, not permission to
write the corresponding columns. Database authorization and signing procedures
remain necessary. Explicit `satisfies` constraints in the compile contracts check
excess insert fields alongside spread terms; SDK generic inference alone can
accept such extra fields when valid fields are also supplied.

## Finalization boundary

The curated `finalize_lease_signature` RPC signature derives from the generated
schema. The injected finalization client derives its arguments from that signature,
while retaining unknown response data/errors until the existing runtime validators
check identity, version, status and timestamps. The production document service
passes its real typed Supabase client directly, removing the old double cast.
Its request, errors and returned validated result are unchanged.

The nullable `update_my_profile` override and profile/account update allowlists
remain intact. No generated cleanup or account functions are added to the frontend
RPC surface. No component, rendering, signing order or execution gate changes.

## Verification and scope

`src/types/frontend-lease.contracts.ts` is compile-only and never imported by the
application. It derives its client parameter from the actual exported frontend
client. Thirty negative contracts and positive structural checks cover complete
generated rows, nullable consent fields, exact existing write keys and required
terms, excluded signing fields, property/renter joins and private contacts, RPC
arguments, raw JSON response validation and actual service-client compatibility.
The contracts run through the existing frontend typecheck without changing CI.

The pre-repair compiler run exposes the missing consent fields. Local verification
also checks the existing finalization/countersignature tests, generated provenance,
formatting and lint. In-memory compiler probes widen the lease payload types to
raw generated writes or untype the production client, then require the contracts
to fail; restored sources must pass. Removing types and formatting produces the
same emitted runtime JavaScript for all three changed production modules.

This package starts at `main` commit `a800659`, after rate-limit PR #18 and
profile/listing PR #19 were merged. Backend lease-query PR #17 was still open on
October 21, 2026 and is not included. Its branch and work are preserved. No hosted
project, schema/ledger, generated artifact, migration, backend deployment,
dependency, billing or payment behavior changed. Remaining domain alignment and
caller assertions remain separate Step 12b/12c work.
