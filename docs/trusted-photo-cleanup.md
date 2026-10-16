# Step 8 — trusted photo cleanup and account deletion

Prepared October 13, 2026 (America/Mazatlan); approved rollout completed October 15. The migration, two functions, credential/Vault settings and schedule are now installed on the isolated demo. [44 genuine hosted checks and final cleanup](hosted-photo-cleanup-2026-10-15.md) passed. The original project remains untouched and both signing/execution gates remain closed. The package below is a reviewed reference; do not blindly reapply it to the divergent hosted ledger.

## Confirmed policy and repair

Mario confirmed: block self-deletion while **any lease or commission record** is linked to the account, including pending, cancelled and completed records. Preserve those records until a separate retention/anonymization process is designed. No retention period or anonymization behavior is invented here.

The old photo endpoint accepted caller-supplied `old_record` and purged its folder with server credentials. Its trigger derived the destination and credential from request headers, used the wrong extension name and assumed HTTP context. Account deletion purged photos before attempting Auth deletion, ignored Storage errors and required an audit table absent from the demo.

Now property deletion records a canonical cleanup job in the same database transaction. Failed/rolled-back deletion produces no committed job and preserves bytes. Triggers work without HTTP context, including trusted SQL and account cascades. Signed-in users may submit only `property_id`; Auth verifies the actor and service-only RPCs claim only a committed job belonging to that owner. Client folders, buckets, landlord IDs and `old_record` are rejected.

Background calls use a dedicated random `PHOTO_CLEANUP_SECRET`, checked before administrative access. Other requests require a verified non-anonymous, non-deleted, non-banned Auth user. The cleanup endpoint deliberately uses `verify_jwt=false` to support its machine credential, with mandatory handler authentication. `delete-user` retains platform JWT verification and explicit Auth verification. Public/anonymous credentials do not authorize cleanup.

Expiring claim tokens serialize workers. The database returns at most 200 exact-prefix object paths; the worker removes bytes through the Storage API and acknowledges completion only when no matching objects remain. Each invocation processes at most five jobs and ten batches per job. No shifting deletion offsets are used; nested historical paths are included. Failure retains a static error category and a retry; abandoned claims expire. Invalid paths remain pending for operator review. A permanent unique creation registry prevents Auth/listing ID reuse, including INSERT/DELETE races, so stale workers cannot target a new record.

Account deletion preflights linked records, revokes refresh sessions globally, then calls Auth hard-delete. Database triggers repeat the check and clear an unblocked agent's assignments inside the deletion transaction. Later FK failure rolls back detachment, cascades and queued jobs. Successful deletion records a minimal private completion event, queues avatars, and queues photos through owned-listing cascades. Storage cleanup starts only after Auth deletion succeeds. Cleanup failure returns account-deleted with cleanup pending. A late Auth/database failure may leave sessions revoked, requiring sign-in again, but does not purge photos first.

The listing screen and legacy service share the deletion implementation. Zero affected rows are a failure. Cleanup is requested only after the intended ID returns, with a five-second foreground timeout; background retry covers browser closure. Assigned agents retain edit/pause controls but do not see an owner-only Delete button. No new account-deletion UI was added.

## Applied database package

`supabase/migrations/20261014024950_trusted_photo_cleanup.sql` adds three private tables: `photo_cleanup_jobs`, `account_deletions`, `used_record_ids`, with client grants revoked and restrictive RLS. A restrictive listing-delete policy preserves the current owner-only rule even alongside a broad permissive policy. It reserves existing IDs under table locks, replaces `on_property_deleted_trigger` / `public.on_property_deleted_cleanup()`, and adds deletion, safe-detachment, completion and reservation triggers. Five service-only RPCs are added: `account_deletion_allowed`, `claim_photo_cleanup`, `photo_cleanup_pending`, `photo_cleanup_paths`, `finish_photo_cleanup`.

It drops **no application tables, columns, records or Storage bytes**. Preflight requires the reconciled non-payment schema, restrictive parent FKs and closed signing gate. Apply as one transaction. Keep the ID reservations after deletion; never prune them during routine cleanup.

`supabase/operations/install-photo-cleanup-schedule.sql` is a separate operator script outside source migration replay. It enables `pg_net`/`pg_cron`, installs a postgres-only dispatcher and one named job per minute. Vault supplies its URL/credential; incoming headers are ignored, an empty queue makes no request, and any destination other than the reviewed isolated demo is rejected. Missing settings abort installation. Re-running replaces the named schedule without duplicates. Hosted provider dispatch/recovery passed; see the source/hosted mapping in the verification record.

## Reviewed rollout procedure and completed demo status

Backend steps 1–4 and hosted acceptance are complete. The instructions below are retained as a reference, not a request to reapply them. The frontend's existing environment pairing was preserved; a frontend/backend cutover remains separate from this approved backend rollout.

1. Keep signing/execution closed. Inventory existing constraints/triggers/counts and divergent migration history. Apply the reviewed core migration to **kcabxjlytexswalqdvut only** as one transaction. Do not blindly push migrations or resume/change the original project.
2. From this checkout deploy both repaired functions:

   ```powershell
   npx supabase functions deploy delete-property-photos --project-ref kcabxjlytexswalqdvut
   npx supabase functions deploy delete-user --project-ref kcabxjlytexswalqdvut
   ```

3. Generate a fresh random credential of at least 32 characters. Save it in Edge Function Secrets as `PHOTO_CLEANUP_SECRET` and Vault as `photo_cleanup_secret`. Store `https://kcabxjlytexswalqdvut.supabase.co` in Vault as `photo_cleanup_project_url`. Never commit, print, paste into chat or expose this credential to the frontend. It is separate from the service-role credential.
4. Apply the reviewed schedule script after deployment/configuration. Confirm one `lcr-photo-cleanup` cron job, service-only RPC grants, private-table isolation and security advisors.
5. Hosted backend acceptance and fixture cleanup are complete; completion/ID reservations remain. Keep signing/execution closed. Publish/cut over the matching frontend only as part of a separate reviewed release; no environment pairing was changed by this rollout.

Rollback starts by disabling the named cron job. Preserve queues, ID reservations and deletion guards. Do not restore the unauthenticated purge handler or header-based webhook. Reconcile pending jobs/provider failures before dispatch resumes.

## Verification and limits

- Frontend typecheck, lint (zero errors; 37 existing warnings), web export, EN/es-MX parity (384 keys), changed-file formatting and whitespace checks pass.
- **431 unit/transport tests** pass, including 34 new handler cases and five listing-client cases.
- **38 local PostgreSQL checks** cover authorization, broad-policy resistance, rollback, linked records, atomic detachment, legacy audit compatibility, prefixes, batches, ID reuse, claim/retry recovery, pending status, migration preflight and dispatcher configuration.
- **8 Deno runtime tests** use production adapters/Supabase SDK with synthetic HTTP transports, checking Auth rejection, exact RPC/Storage requests, retry and Auth-before-Storage ordering. Both entrypoints pass Deno typecheck.
- Existing **31 lease lifecycle** and **23 demo reconciliation** checks pass.

The tests above describe the original source validation: PGlite models provider catalogs and only local fixtures model Storage removal by deleting metadata. Production uses Storage API removal exclusively. Subsequent genuine hosted Auth/Storage, concurrent-connection and provider cron acceptance completed October 15. No new account-deletion UI was added.

The hosted record covers forged/outsider rejection, 206-file cleanup, abandoned-worker recovery, failed deletion with unchanged bytes, all linked-account blockers, real Auth owner/agent deletion, immutable lease files, actual cron dispatch and final fixture cleanup. Deliberate Storage-service outage and a new browser deletion UI were not exercised. Unexpected provider restrictions must still fail without purging files first. Previously cached public-photo responses can outlive origin deletion; fresh uncached requests confirmed object removal.

Sources: [Storage deletion](https://supabase.com/docs/guides/storage/management/delete-objects), [function authentication](https://supabase.com/docs/guides/functions/auth), [scheduled functions and Vault](https://supabase.com/docs/guides/functions/schedule-functions), [database webhooks](https://supabase.com/docs/guides/database/webhooks).
