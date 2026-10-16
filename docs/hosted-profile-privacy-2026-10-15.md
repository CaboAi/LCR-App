# Step 9 hosted verification — October 15, 2026

The user approved the reviewed PR #7 migration and its isolated-demo verification after merging it. The migration is applied and **39 recorded hosted checks pass**, including genuine Auth/REST/Storage requests and four browser walkthrough checks. This record supersedes the earlier pending-rollout and local-browser limitations in the source PR.

## Applied scope

- Target: `kcabxjlytexswalqdvut` (`lcr-app-demo`, healthy PostgreSQL 17).
- Merged source: `2002c1ce9b3786fd175b3ecfc4cb2545acf43c24`; implementation commit `76252ef819576abcb14b4cef31ef7e8d26877bb7`.
- Source file: `supabase/migrations/20261016004001_profile_contact_privacy.sql`.
- Exact source SQL SHA-256: `1a223c80c36022873dd7f025bb25fbd3d1f7960dfb6587ff95fc4a5acd7a7dae` (8,710 bytes).
- Hosted ledger: **`20261016012149 profile_contact_privacy`**. The provider ledger timestamp differs from the source filename; no migration history was repaired or blindly replayed.
- The original project (`shwrezrpzwskekiazfbh`), Vercel environment values and persistent frontend project pairing were not changed. No Edge Functions were redeployed or deleted, and no project Auth configuration was changed.

The starting demo had no Auth users, app rows, Storage objects or pending cleanup jobs; signing was closed. Four disposable genuine Auth accounts were then created **before** applying the migration, with names, emails, private phones, personas, account dates, biographies and avatar URLs. Post-migration real PostgREST joins reproduced every captured value unchanged. A fifth genuine signup after the migration successfully created both account/display rows.

One connector attempt expired before execution. A fresh catalog/history check confirmed that neither the new table nor a migration entry existed; the subsequent attempt succeeded. There is one applied migration entry.

## Recorded checks

| Scope                                                                                                                              | Checks | Result   |
| ---------------------------------------------------------------------------------------------------------------------------------- | -----: | -------- |
| Genuine pre-migration accounts, preserved backfill, signup, persona queries, actual app profile helpers and Auth email sync        |      7 | Pass     |
| Wildcards, direct IDs, private filters/counts, cross-account writes, anonymous requests, protected columns and profile enumeration |      7 | Pass     |
| Banned, deleted and anonymous Auth identities                                                                                      |      3 | Pass     |
| English and Spanish listing/inquiry/chat/lease flows                                                                               |     14 | Pass     |
| Retained lease participants and closed execution gates                                                                             |      2 | Pass     |
| Browser profile edits in EN/es-MX and landlord/agent dashboards                                                                    |      4 | Pass     |
| Disposable fixture cleanup, final state and fresh byte-absence check                                                               |      2 | Pass     |
| **Total**                                                                                                                          | **39** | **Pass** |

### Privacy and account behavior

Real password sign-in sessions accessed only their own `profile_accounts` row. Other-account reads, exact contact filters/counts and owner-profile helper calls returned no data. Cross-account direct updates affected zero rows; cross-account RPC edits were denied. Anonymous clients lacked table/RPC privileges. Email, IDs, account dates and display names could not be forged, and clients could not insert or delete private account rows. Removed contact columns on `profiles` were unavailable.

Related landlord/agent inquiry queries and nested `profiles(*,profile_accounts(*))` embeds returned participant display identity, with other participants' private-account joins null. After both signatures activated a lease, account contacts remained owner-only. The new table is not included in the Realtime publication.

The production application helpers `fetchOwnProfile`, `saveOwnProfile` and `saveProfileAvatar` were exercised against hosted Supabase for all three personas. Own names, private phone, bio and avatar saved and reloaded; an Admin Auth email change synchronized privately and real password sign-in still worked. The account-edit RPC remains `SECURITY INVOKER` with a fixed empty search path. Mid-edit fault rollback remains covered by the local PostgreSQL suite; no artificial hosted write outage was introduced.

Blocked-account probes used a genuine password JWT and changed only the disposable user's Auth flags before restoring them. The anonymous probe marked that test identity anonymous, then obtained a fresh **provider-issued** password session whose JWT and Auth user both reported `is_anonymous:true`; RLS/RPC rejected it. This was not a simulated JWT or an anonymous-signup configuration change.

### Lease and chat behavior

For each language, the landlord created a paused listing through client RLS with INSERT RETURNING, uploaded a real photo and activated advertising. A trusted fixture assignment attached the agent. Public browsing and renter inquiry creation worked. Landlord and assigned-agent dashboards resolved renter names without contacts. Real participant chat messages resolved sender names; outsiders could not read the conversation.

A trusted API fixture created a demonstration lease, since formal lease creation intentionally remains gated off. Both participants uploaded actual test signature/PDF bytes through their own Storage permissions. Renter signing returned `signed`; the landlord's personal signature returned `active` and paused advertising. Assigned-agent countersigning and signature upload were denied. Editing the landlord's profile between signatures preserved the captured contract snapshot. Existing commission tracking created one pending external record per lease; the renter could not read it. Participants downloaded the private fixture PDF; outsiders could not.

The database demo-signing gate was opened only inside each controlled signing test and closed in a `finally` block. Formal execution remained disabled throughout and returned 503 to genuine authenticated requests. Deleting any of the three retained lease participants returned 409 and preserved their private-profile access and sessions.

The files were clearly synthetic, nonlegal verification fixtures. Browser sign-on-glass drawing, PDF layout/export and the private-document popup gesture were not repeated here; the signing checks used genuine Auth, Storage and finalization APIs. No real contract execution was enabled.

### Browser verification

A temporary export of the merged frontend targeted only the isolated demo. Server-issued genuine password sessions bootstrapped the browser; session data and credentials were not logged or embedded in the build. This did not change saved environment files, Vercel configuration or project pairing. The earlier local-preview connection limitation was resolved for this run using the temporary Node preview server.

- Renter: own profile displayed in English and Spanish; private phone and bio edits saved through the UI. Independent hosted API reads confirmed persistence and continued landlord denial of those private contacts.
- Landlord: own profile, inquiry names, in-app chat and active lease cards rendered in Spanish without counterpart contact fields.
- Assigned agent: own profile, inquiry names and active lease cards rendered; English navigation retained the expected tabs, including commission records and no Rental Income tab.
- The final browser session was signed out and the temporary browser/server were closed.

Screenshots below show disposable test identities and listings, captured before cleanup:

![Renter profile in Spanish](images/step9-renter-profile-es.jpg)

![Assigned agent lease dashboard in English](images/step9-agent-leases-en.jpg)

## Final state and advisors

All five disposable accounts were deleted through the reviewed `delete-user` endpoint after removing only the fixture leases/commission rows and private lease bytes. The reviewed cleanup worker removed listing photos/avatars. There are now **zero** Auth users, identities, sessions, refresh tokens, rows in all ten public app/account tables, Storage objects and pending cleanup jobs. Fixture passwords/sessions and the captured pre-migration account data were removed from the local manifest.

Fresh requests with unique cache-busting parameters and Cache-Control: no-cache confirmed all 16 recorded fixture paths unavailable through the authenticated Storage API, including denied agent-upload paths. This avoids mistaking a stale CDN response for existing Storage data.

The intentionally retained technical records are **28 completed cleanup jobs, 16 minimal account-deletion events and 28 permanent ID reservations** (Step 8 ended at 21/11/21). Do not prune or reuse them. The once-per-minute cleanup schedule remains active. Signing is closed, and `PHOTO_CLEANUP_SECRET` is the only custom Edge secret; `LEASE_EXECUTION_MODE`, payment and Stripe overrides are absent. Deployed function versions/hashes remain unchanged from Step 8.

Final security advisors report the same two intentional findings as before rollout: the [closed signing-settings table has no client policy](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), and the [guarded signature finalizer uses definer rights](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). No new `profile_accounts` or profile-edit RPC advisory appeared. One intermediate advisor response reported [leaked-password protection disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection); it was absent in the final response. No Auth setting was changed, and its absence does not prove protection is enabled. Verify the actual setting during Auth hardening.

Next original package: **Step 10 — targeted compatible dependency patches, starting with the runtime PDF path**. Full production schema replay, original-project rollout and persistent frontend cutover remain separate work. Payments, subscriptions, commission settlement and agency features remain outside this completed privacy package.
