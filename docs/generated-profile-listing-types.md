# Step 12b — generated profile and listing types

This independent package derives public profile, private account and listing rows,
inserts and relationship metadata from `database.generated.ts`. Listing updates,
the shared JSON type, user roles and listing statuses also use the generated
definitions. The production frontend client keeps the curated `Database` façade.

The listing catalog permits null `photos` and `amenities`. Frontend row and write
types now represent that accurately. Existing screens already guard these arrays
or supply empty-array fallbacks; no component or runtime service changed.

## Preserve the frontend privacy boundary

Generated update types describe available columns, not permission to modify them.
`ProfileUpdate` remains an explicit partial pick of `bio` and `avatar_url`.
`ProfileAccountUpdate` names the existing private account allowlist: `role`,
`first_name`, `last_name` and `phone_number`. It excludes email, identity and server
timestamps. Display names continue to use the existing atomic profile edit RPC.
These compile-time restrictions complement the database grants and RLS.

The handwritten `update_my_profile` signature deliberately still permits null
text edits. The generator declares those parameters as strings, although the SQL
accepts null and the profile service uses it to clear fields. This package does not
change RPC signatures, service requests or their behavior. Private contact fields
remain owner-only, including between lease parties.

## Verification

`src/types/profile-listing.contracts.ts` is compile-only, included by the existing
frontend TypeScript configuration and never imported by the application. Its client
parameter derives from the actual exported frontend client. It accepts allowed
profile/account edits and nullable listing arrays, and checks inferred query rows
and the one-to-one private account/display join. Thirteen intentional negative
contracts reject protected writes, invented roles/statuses, incomplete listing
inserts, nullable-array assumptions and contact access through display profiles.
The existing nullable atomic profile RPC remains a positive contract.

Before alignment, these contracts fail for the real nullable-array mismatch.
After alignment, the frontend typecheck and generated-provenance check pass.
Compiler probes substitute unrestricted generated profile updates and an untyped
production client in memory; both make the expected-error contracts fail.
The unchanged production sources pass again. No source files are mutated by
these probes. The domain module emits identical JavaScript before and after.
Existing profile transport tests and all 23 privacy database checks preserve
request shape, owner scoping and the private/public split. These are local checks;
they do not establish hosted rollout compatibility.

## Remaining alignment

Lease consent fields and narrower signing writes, historical lead-status reads
versus permitted domain writes, remaining relationship/RPC metadata, and
rating/commission definitions still need separate packages. The historical
`Deposit Paid` catalog value adds no payment workflow. No commission agreement,
payment processing or subscription billing is introduced.

This package starts at `main` commit `06570dc`, independently of open lease PR #17
and rate-limit PR #18. Generated artifacts, provenance, migrations, release gates
and hosted state are unchanged.
