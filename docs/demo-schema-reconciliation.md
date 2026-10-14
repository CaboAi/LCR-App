# Isolated demo schema reconciliation — approval package

Originally prepared on 2026-10-12 for **kcabxjlytexswalqdvut only**. The user approved the three files and they were applied on 2026-10-13. Handler deployment and hosted verification then completed; see the [current walkthrough record](hosted-demo-walkthrough.md). The original project `shwrezrpzwskekiazfbh` remains untouched. The package and order below describe the reviewed rollout, not instructions to reapply it.

## Why this precedes the merged migrations

The read-only inventory found four empty public tables: profiles, properties, leases and payments. The current app needs additional schema and client permissions. PR #2's two-party signing migration fails on the missing `profiles.full_name`; its payment-removal migration also depends on missing leads, notifications and commissions.

The additional read-only prerequisite check confirms zero Auth accounts, no existing avatars bucket and a closed database signing gate. Recheck these immediately before any approved application. Do not replay the historical reset migration or run `supabase db push` against this project: its migration ledger and repository timestamps have diverged.

## Concrete changes for review

Apply in this order, each transactionally, only after approval:

1. `supabase/demo/reconcile-app-schema.sql` — deliberately outside the automatic migration directory. It adds:
   - Seven profile fields: full_name, first_name, last_name, email, phone_number, bio and avatar_url.
   - Five listing fields: description, house_rules, amenities, photos and available_from.
   - Six tables: leads, commissions, notifications, messages, ratings and saved_properties, with their foreign keys, indexes and constraints.
   - Lead-status and rating-category enums; Auth profile provisioning/email synchronization; profile-name synchronization; canonical bilingual notification events.
   - RLS and explicit grants for public active listings/property reviews, participant-only inquiries/chat/leases, private profiles, owned favorites/notifications and read-only commission records. Clients can edit their own supported persona, matching current sign-in behavior; this never grants ownership or assignment of someone else's property.
   - A public avatars bucket with a 5 MiB JPEG/PNG limit, owner-only writes at `<user-id>/avatar.jpg`, and standard-upload guards. Existing lease and property-photo policies/functions remain intact.
   - Realtime publication entries for messages, notifications and leads, plus a PostgREST schema reload notification.
2. `supabase/migrations/20261012030000_two_party_lease_signing.sql` — adds contract snapshots and landlord signature evidence, and replaces the signing finalizer. The renter signs first; only the personal landlord countersignature activates the lease. Existing signed/active documents cause the migration to stop for review. The signing gate remains closed.
3. `supabase/migrations/20261012040000_remove_payments.sql` — the destructive portion, already merged in PR #2:
   - Drops **public.payments**, including its dependent policies, indexes, constraints and grants.
   - Drops **public.leases.deposit_amount**.
   - Deletes obsolete **deposit_confirmed / deposit_received** notifications.
   - Changes any legacy **Deposit Paid** lead status to **Lease Sent**.
   - Documents commissions as records of external agreements. It does not drop commissions or build subscriptions.

The reconciliation itself drops no tables, columns or rows. It refuses a nonempty public foundation or Auth, unexpected public tables/columns/policies, missing RLS/security guards, existing Auth triggers, an already-reconciled schema, or an open signing gate. Run as the postgres migration role. Its checks supplement the catalog review; they do not prove a project ID or compare every provider implementation. Always select and verify the isolated demo target explicitly.

The transaction locks the four foundation tables and Auth users and holds the signing-setting row lock. Keep it short, use a quiet demo window, and roll back the whole transaction on failure. After a successful application, record the actual hosted migration versions alongside the reviewed source commit and SQL checksums. Do not fabricate migration history to match filenames.

## App compatibility changes in this package

Signup now relies on the Auth trigger instead of attempting a client profile upsert. Existing sign-in persona selection is preserved. Public listing/review queries no longer join private profile fields. Public reviews use the existing anonymous-reviewer display; participant profile lookups for chat and lease signing remain available.

A renter with an existing inquiry or lease keeps access to its listing after activation pauses public advertising. Strangers and public browse sessions cannot see the paused listing. This prevents lost lease details and disappearing chat threads.

## Validation and limits

Verification completed locally: typecheck, lint (0 errors; 37 existing warnings), web build, Prettier, 384 unit tests, 31 lease lifecycle checks and 21 demo reconciliation checks pass. The runtime payment-term search finds only the four required direct-arrangement notes in EN/es-MX locale strings and lease templates.

`npm run test:demo-schema` models the observed empty foundation in local PostgreSQL using PGlite, then applies the real security migrations, reconciliation and both PR #2 migrations. It exercises actual RLS, grants, Auth triggers, notification triggers and the signing RPC. Cases include inherited broad default grants, impersonation attempts, anonymous/banned accounts, immutable identity fields, property assignment protection, avatar replacement, private lease storage, personal landlord countersigning, pending external commission records, completed-lease review eligibility and preflight refusal/rollback.

Existing security definitions and foreign keys are compared before/after reconciliation. The test briefly opens the signing gate **inside its disposable local database only**, exercises both parties' immutable document metadata and resets it. No hosted gate is opened.

Provider Auth/Storage helpers are local test doubles. These checks do not validate Supabase's HTTP upload implementation, actual PDFs, JWT issuance, Realtime delivery or PostgREST relationship embedding. After approved schema application and handler deployment, run the real hosted EN/es-MX renter/landlord/agent walkthrough with isolated accounts. Verify public listing/review routes, own-profile updates, inquiry notifications/chat, assigned-agent management, renter signature, rejected agent countersignature, personal landlord signature, active lease, private PDF downloads and retained paused-listing context. Close temporary demo execution/signing gates afterward.

This is the demo schema needed by the current app paths, not a production schema reset. The unused audit_logs/api_usage tables and their administrative functions are outside this package. Listing quotas, agency organizations, assignment UI and agreed commission/split features are not implemented here. The merged legacy 10% commission estimate remains and must be replaced before real commission-bearing deals; keep the release gates closed until that work and the hosted checks are complete.

## Operator actions after approved schema application

Deploy the merged handler before testing lease creation; its old version still writes the removed column:

```powershell
npx supabase functions deploy lease-execution --project-ref kcabxjlytexswalqdvut
```

The user reserved function deletion for themselves. These commands are provided, **not executed**:

```powershell
npx supabase functions delete confirm-payment --project-ref kcabxjlytexswalqdvut
npx supabase functions delete create-payment-intent --project-ref kcabxjlytexswalqdvut
```

Retire `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` in Vercel. Retire `STRIPE_SECRET_KEY` in Supabase and Vercel if copied there, plus obsolete Supabase `PAYMENTS_MODE`. No webhook-secret name was found in the repository. No secrets have been changed. Subscription billing remains deferred.

The three SQL files were approved and applied to the isolated demo. The subsequent handler deployment and controlled hosted test window are complete, and both gates were restored closed. The original project's rollout still needs its own inventory, backup and signed-document review.
