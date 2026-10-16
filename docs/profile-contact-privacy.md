# Step 9 — profile and contact privacy

## Finding and agreed behavior

The read-only catalog audit of the isolated demo (`kcabxjlytexswalqdvut`) on October 15, 2026 confirmed that `authenticated` could SELECT entire `profiles` rows. `app_profile_read` allowed related listing, inquiry and lease participants to read those rows through `lcr_private.can_read_profile(id)`. That shared email, phone, account persona and account dates alongside display identity. Chat and lead queries used wildcard profile projections; lease dashboards also requested renter email despite only displaying the name.

The user confirmed: **email and phone stay visible only to the account owner; counterparties use in-app chat**. Signing a lease does not grant contact access. Display names and avatars retain their existing participant scope. This work does not create an anonymous or signed-in global profile directory, change public reviews, or publish renter identities to browsers. Existing public avatar storage remains intentional display media; this repair protects structured account/contact fields. User-entered chat, bio and lease text can still contain information people choose to share.

## Source changes

- `profiles` contains only `id`, `full_name`, `bio`, `avatar_url`. Existing participant relationships and foreign keys remain attached to this table.
- `profile_accounts` holds `id`, `role`, `first_name`, `last_name`, `email`, `phone_number`, `created_at`, `updated_at`. Authenticated users can read only their own row. A restrictive owner/valid-actor policy also rejects anonymous Auth identities, banned accounts and deleted accounts.
- Clients may edit their own first/last name and phone, plus their existing persona. Email stays synchronized from Auth. Clients cannot insert/delete private account rows or set account IDs/dates/email. Persona changes still follow the existing behavior; Step 13 is responsible for improving that flow.
- Shared `Profile` and owner-only `AccountProfile` types are separate. Session/sign-in persona queries use the private account table. The own-profile screen joins its private row to display identity and clears stale records/requests when accounts change; remounting also clears private edit drafts.
- `update_my_profile` is an **invoker-rights** transaction: private names/phone and display bio succeed or roll back together. It checks the supplied account ID against `auth.uid()` and uses existing valid-actor checks. It cannot bypass RLS or edit another account. Returned IDs are checked by the client, including avatar saves, so zero-row writes are not reported as success.
- Signup creates both rows; Auth email changes update only the private row. Trusted name synchronization updates the participant display name. Existing lease contract snapshots remain unchanged when profiles are edited.
- Chat, inquiries, messages and lease dashboards request only display identity. Unused renter-email projections and the demo counterpart email were removed.

## Unapplied migration

`supabase/migrations/20261016004001_profile_contact_privacy.sql` was created with the Supabase CLI. **It has not been applied to any hosted project.** No Edge Function deployment or Vercel environment change is required for this source repair.

The migration:

1. Requires the reconciled schema, Step 8 account deletion protections and a closed signing gate. Unexpected profile columns, policies or Auth/profile hooks abort the rollout.
2. Locks Auth/profile writes during the split, creates `profile_accounts`, explicitly revokes provider default client grants, installs self-only RLS and copies all existing account fields without changing their values.
3. Updates signup/email/name synchronization and the two listing/inquiry persona checks to read the private table.
4. Drops these **copied columns from `profiles`**: `role`, `first_name`, `last_name`, `email`, `phone_number`, `created_at`, `updated_at`. Their values remain in `profile_accounts`; no Auth users, listings, leases, commissions, messages or Storage objects are deleted.
5. Grants only display reads and own bio/avatar writes on `profiles`; adds the atomic own-profile RPC and reloads the API schema cache. Uses no `DROP ... CASCADE`, so unknown dependent views/policies abort the transaction instead of silently disappearing.

Review and apply transactionally **only to the isolated demo after separate approval**, then coordinate deployment of this frontend. Old clients querying the removed account fields on `profiles` require an update. A new frontend paired with an unmigrated database fails closed on own-account loading; do not treat a successful web build as a completed hosted rollout. Do not blindly run `db push`, repair the divergent demo ledger, change frontend project pairing, or apply this to the original unverified project (`shwrezrpzwskekiazfbh`).

After approval, use disposable genuine Auth accounts to verify private REST reads/filters/joins, own profile/avatar edits, signup/email synchronization, role navigation, chat/inquiry/lease participant names, and both signatures. Keep signing/formal execution closed outside the controlled test window. Remove disposable users/rows/files through the reviewed cleanup path and retain permanent ID reservations and minimal deletion events.

## Verification and limits

- `npm run test:privacy`: **23 PostgreSQL checks** apply the complete reconciled migration chain plus Step 8 and this split. Includes data-preserving backfill, wildcard/join/filter access, denied cross-account writes, invalid actors, signup/email sync, atomic rollback, persona-based listing/inquiry creation with RETURNING, chat identity joins, renter + personal landlord signing to active, owner-only contacts after activation, commission retention and unchanged deletion/signing protections.
- `npm test`: **445 tests**, including 14 new own-profile service and real Supabase transport checks.
- Existing PostgreSQL regression suites: **38** cleanup/account checks, **23** demo-schema checks, **31** lease lifecycle checks.
- Typecheck and web export pass. Lint passes with the same 37 existing warnings and no errors. Locale parity remains **384 keys** in EN/es-MX. Changed-file formatting and whitespace are checked before commit.

PostgreSQL tests use PGlite with local Auth/Storage helper fixtures; they are not hosted-provider or browser authentication tests. A local browser preview could not connect (localhost connection timeout), so a new browser UI walkthrough is not claimed. The read-only hosted audit established the finding; the new hosted schema and access behavior remain pending approval and rollout. This change does not enable payments, subscription billing, commission settlement, legal execution, account deletion UI or the future commission/agency feature backlog.
