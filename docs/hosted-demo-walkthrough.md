# Hosted demo walkthrough — 2026-10-13

Target: **kcabxjlytexswalqdvut / lcr-app-demo only**. The original project was not changed. The user approved the demo migrations after merging PR #3 and then authorized handler deployment and the hosted walkthrough.

The source fixes are proposed in [PR #4](https://github.com/CaboAi/LCR-App/pull/4).

## Deployed and applied

- `lease-execution` is ACTIVE at **version 4**, with `verify_jwt=true`. The merged code was initially deployed as version 2; opening/removing the temporary secret advanced the version counters. The final bundle SHA-256 remains `07656ee74ca0073f2a351ca0c2598727e04a792f40c245e842e5216fd0d9cf10`, identical to the explicit code deployment. It no longer writes deposit_amount. Its explicit Auth and property-authority checks remain in place. The payment functions' bundle hashes also remain unchanged.
- The three previously approved migrations remain applied: reconciliation `20261013165724`, two-party signing `20261013165819`, removal `20261013165840`.
- The walkthrough exposed a PostgreSQL snapshot issue in `INSERT ... RETURNING`: a STABLE helper that looks up the just-inserted row cannot see it yet. Owner creation of a paused listing failed with 42501, and inquiry creation with returned rows had the same defect.
- Follow-up source migration `20261013183916_fix_insert_returning_visibility.sql` was applied to the demo as hosted version **20261013184340**. It adds an authenticated, direct-row owner/assigned-agent SELECT policy for listings and changes inquiry SELECT to check the row's renter or its existing property authority. No data, columns or tables are dropped, and no new client grants or lease/storage write permissions are introduced.
- Do not blindly reapply that migration to the demo or run db push against its divergent historical ledger. Inventory and approve the original project's rollout independently.

## Real hosted flow

Four disposable users were created through Supabase Admin Auth, then signed in through the real password endpoint. Listings were created by the landlord through client RLS; actual PNG photo bytes were uploaded through Storage. The assigned agent was set through the trusted server client. No fake Auth, REST or Storage transport was used.

The local web app used the isolated demo's public client configuration. Server/admin credentials stayed in the local test process and were never bundled into the app or saved in deliverables.

Both English and es-MX were exercised through the browser:

1. Renter browses the synthetic listing and submits an inquiry.
2. Landlord creates/sends the English lease; assigned agent creates/sends the Spanish lease through the deployed handler.
3. Renter reviews the draft, accepts its demonstration consent and draws on the unchanged sign-on-glass canvas. Real signature PNG and PDF objects are uploaded. Status becomes `signed`, with the personal landlord still pending.
4. An assigned-agent finalization attempt is rejected while the lease is `signed`; it does not change status.
5. The personal landlord reviews the renter-signed draft, draws their own signature and submits. Status becomes `active`, public advertising pauses, and the renter retains property/chat context.
6. The renter's endpoint is the signed lease, with the exact EN/es-MX direct-arrangement note. There is no checkout or collection step. One pending legacy expected-commission record is created per lease; paid_at stays null and no funds move.

The 390×844 mobile views showed the renter/landlord/agent tab layouts without a Rental Income tab. The agent's Spanish commission screen explicitly describes expected records and external arrangements. Locale keys were not changed.

## Calendar-date correction

The walkthrough also found that a DATE value such as `2026-10-13` displayed as October 12 in the Los Cabos timezone. Both dashboard formatting and the separate PDF template formatters parsed it as UTC midnight and converted it to the previous local day.

`formatDateValue` now treats exact YYYY-MM-DD strings as calendar dates, formatting them in UTC while preserving the selected language and options. Timestamp strings, Date objects and numeric instants retain their previous timezone semantics. The shared dashboard wrapper and both lease templates use the helper. English/es-MX and west/east timezone regressions cover the change; a freshly rendered Spanish document and dashboard showed October 13, matching the stored date. Previously signed synthetic English trial files were left immutable and removed with fixture cleanup; no signed document was rewritten.

## Verification

- Typecheck, lint (0 errors; 37 existing warnings), web build and changed-file Prettier pass.
- **392 unit tests**, **31 local lease lifecycle checks**, and **23 local reconciliation/RLS checks** pass.
- **28 distinct hosted checks** passed, including Auth rejection, assigned-agent access, unauthorized creation/reassignment rejection, both signature sequences, pending external commission records, private original/final PDF and PNG downloads, outsider denial and failed overwrite attempts followed by unchanged-byte comparisons.
- Real Realtime message delivery passed for both language fixtures. Chats retained their property context after public advertising paused.
- The actual `getLeaseDownloadUrl` implementation was run with real participant Storage clients. Its short-lived signed attachment URLs returned PDF bytes; public object URLs were denied. The in-app browser did not expose a native download event, so a popup/download completion through that browser could not be visually confirmed. This browser limitation is separate from the successful resolver/HTTP/bytes checks.
- Runtime grep for stripe/payment/deposit/rent collection/pago/depósito/cobro finds only the four required direct-arrangement notes in locale strings and lease templates.
- Security advisors show the same intentional existing signing-settings and guarded SECURITY DEFINER finalizer notices; no new warning category appeared. See the [settings advisor](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) and [RPC advisor](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).

## Final state and remaining operator actions

The database signing gate is **false**. The temporary `LEASE_EXECUTION_MODE=test` secret was removed, restoring the default closed execution gate. Valid authenticated requests were verified rejected by both gates after restoration.

The walkthrough's Storage objects, app records and Auth users were removed through the trusted clients, and sessions were signed out. Final counts are zero for Auth users, all nine public app tables, lease objects and property-photo objects. The temporary preview server/tab was closed and the viewport override reset. Provider operational/audit logs were not cleared.

Follow-up on October 13: the user deleted both payment functions. A fresh function inventory independently confirms only `lease-execution` remains deployed. Commands completed by the operator:

```powershell
npx supabase functions delete confirm-payment --project-ref kcabxjlytexswalqdvut
npx supabase functions delete create-payment-intent --project-ref kcabxjlytexswalqdvut
```

The user also confirmed deletion of the only Stripe variable shown in Vercel, `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`. Their Supabase screenshot showed no custom secrets; the earlier independent inventory likewise contained only Supabase-managed secrets. No `STRIPE_SECRET_KEY` or `PAYMENTS_MODE` needed removal there. Payment configuration cleanup is complete for the reviewed app/demo; this does not establish the original project's configuration or a frontend/backend cutover.

The fixed 10% commission estimate is still legacy behavior. Agreed listing rates, splits, agencies and personal-listing quota enforcement remain the recorded backlog. Subscription billing is not implemented. Release gates remain closed; these documents are explicitly demonstration drafts.
