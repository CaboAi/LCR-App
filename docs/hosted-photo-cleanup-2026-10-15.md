# Step 8 hosted verification — October 15, 2026

Target: **lcr-app-demo / kcabxjlytexswalqdvut only**. Mario approved the migration, function deployment, background setup and disposable tests after merging [PR #5](https://github.com/CaboAi/LCR-App/pull/5). Merged commit: `a8a0d1b7e90519dd6572a934a8c3ca3b925f7852`; reviewed repair head: `436da9061d56440482ba2762189225e8a50ac6d9`.

The approved rollout and genuine hosted acceptance are complete. No application-code correction was needed. The original project, Vercel environment pairing and frontend cutover were not changed. Signing and formal lease execution remain disabled.

## Applied package

| Package                                         | Hosted record                                   | Source SHA-256                                                     |
| ----------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------ |
| `20261014024950_trusted_photo_cleanup.sql`      | `20261015235453 trusted_photo_cleanup`          | `DD2556BF289A9FBA17A3E499600E5A03557A808FFF5D7576A3B1BCBDB2946596` |
| `operations/install-photo-cleanup-schedule.sql` | `20261015235804 install_photo_cleanup_schedule` | `FBEB7A46028BA08523474BA240FBA81C695BA4CE07E61CD484462AE275E046D5` |

The first connector migration request failed before execution; the retry succeeded. There is one applied record for each approved package. No migration-history repair, deletion or blind push was performed. Keep the source/hosted version mapping when doing the separate reproducibility work.

Both functions are ACTIVE:

| Function                   | Final version | Platform JWT check                                  | Bundle SHA-256                                                     |
| -------------------------- | ------------- | --------------------------------------------------- | ------------------------------------------------------------------ |
| `delete-property-photos`   | 2             | Off; explicit Auth/worker authentication in handler | `f3c5120a07feb714852c11a2705c69a2f16a79100460ff665007b2a9eb7a2772` |
| `delete-user`              | 2             | On, plus explicit Auth verification                 | `3676581640a071f7d2d0081547c7aeb2fd0665bd6dcf4f932b7ad157c69597ac` |
| Existing `lease-execution` | 5             | On                                                  | `07656ee74ca0073f2a351ca0c2598727e04a792f40c245e842e5216fd0d9cf10` |

The deletion functions were initially deployed as version 1. Setting the worker credential advanced their version counters and the existing lease handler's counter; bundle hashes remained unchanged. Both obsolete payment functions remain absent.

The dedicated worker credential is stored in Edge Function Secrets as `PHOTO_CLEANUP_SECRET` and in encrypted Vault as `photo_cleanup_secret`; the reviewed target is stored as `photo_cleanup_project_url`. Credential values were not printed, committed or bundled into a frontend. The temporary env file had inheritance removed and an explicit current-user ACL before its value was written, then was deleted. The final custom-secret inventory contains only `PHOTO_CLEANUP_SECRET`; no execution override or Stripe secret exists on this demo.

`pg_net` 0.20.4 and `pg_cron` 1.6.4 are installed. One `lcr-photo-cleanup` job is active on `* * * * *`, running the postgres-only dispatcher. It was temporarily paused through `cron.alter_job` for controlled tests, then restored. Direct UPDATE of the provider's cron table is not permitted; use its supported function. The five cleanup RPCs are executable by service_role and denied to anon/authenticated. Private tables retain restrictive RLS and revoked client grants.

## Genuine hosted acceptance

**44 distinct recorded checks passed.** They used 11 disposable real Auth users and ten listings (including two additional accounts/listings for an uncached rollback repeat), real password sessions/JWTs, real PNG photo/avatar bytes, private PNG/PDF fixture files, the deployed functions, PostgREST, Storage and provider cron. No simulated Auth/REST/Storage transport was used in this acceptance run. Server credentials remained in the local test process.

- Missing/invalid credentials, wrong methods, forged account IDs, caller-supplied `old_record`, unscoped user drain requests, and client calls to the server-only RPCs were denied. Outsider/assigned-agent listing deletes affected zero rows and created no cleanup job.
- A disposable account was temporarily flagged anonymous in Auth; fresh provider-issued JWT/User responses both confirmed that flag, and both endpoints rejected it. The flag was restored for cleanup. An existing token from a temporarily banned account was also rejected. Project-wide Auth configuration was not changed.
- Landlord, renter and assigned-agent deletion was blocked in each of six lease states: pending, sent_for_signature, signed, active, completed and cancelled. Sessions were not revoked for these preflight blocks. A historical commission recipient was blocked independently of current assignment.
- Lease states/evidence references were seeded through the trusted fixture client, not created by opening signing/execution gates. These were explicit synthetic catalog records and nonlegal private files. This test does not claim a new real-contract signing flow.
- Lease-restricted property deletion preserved its photo and all four private files without creating a cleanup job. Fresh uncached reads confirmed lease bytes remained unchanged after participant/outsider overwrite and delete attempts; outsiders could not download them.
- A committed deletion job was owner-scoped. Cleanup removed all **206 objects** across multiple batches, including a nested legacy path, while preserving an adjacent prefix and unrelated listing photos. Repeating cleanup was idempotent; the deleted listing ID could not be reused.
- Real Auth agent deletion cleared assignments and removed its avatar while preserving a landlord's photo uploaded by that agent. Real Auth landlord deletion removed its listing/photo/avatar after commit. Stale deleted-user tokens were rejected.
- A temporary private FK fixture caused an actual downstream Auth deletion failure after preflight. The account, property/agent assignment, cleanup jobs and completion event rolled back; fresh reads confirmed the photo bytes were intact. Removing that test restriction and signing in again allowed deletion to succeed. The temporary table was dropped and no test DDL was written into migration history.
- Independent database connections rejected ID reuse while the original deletion was uncommitted. Eight simultaneous real RPC requests yielded exactly one claim. A held job reported pending, and an expired token could not acknowledge completion.
- With the claim intentionally abandoned/expired, actual **pg_cron → pg_net → deployed worker** recovered it on a later attempt and removed the object without a browser or direct worker request. Provider job history reported success.
- Valid authenticated requests confirmed lease creation remained disabled (503) and signing remained disabled (PT503).

One immediate post-delete SDK read returned previously cached public-photo bytes. The database already showed a completed job and zero matching objects. Fresh requests with a unique query and `Cache-Control: no-cache` returned the provider's object-not-found response. Remaining byte-preservation/removal checks used fresh uncached reads. Do not promise instantaneous disappearance of previously cached public-photo responses.

This run tested abandoned-worker recovery and real database failure. It did not deliberately cause a Storage-service outage; transport-failure handling remains covered by the existing local handler/runtime tests. It did not exercise a new browser account-deletion UI or alter the existing frontend/backend pairing.

## Final state and cleanup

Independent final catalog checks confirm:

- **Zero** Auth users, identities, sessions and refresh tokens.
- **Zero** rows in all nine public application tables, and zero Storage objects.
- **Zero** unfinished cleanup jobs; all **21** test jobs are complete.
- **Eleven** private account-completion records and **21** private ID reservations remain intentionally. These technical UUID records are required by the reviewed design; they are not outstanding fixture accounts, live listings or files. Do not prune them to reuse IDs.
- Temporary restriction table absent; temporary credential files absent; fixture passwords/tokens removed from the private test manifest.
- One background job active, signing gate false, formal execution override absent. Provider operational/Auth/cron logs were retained.

The final security-advisor snapshot contains the existing intentionally closed [signing-settings notice](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) and the guarded [signing RPC notice](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). An interim response also reported [leaked-password protection disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection); it was absent from the final snapshot, and no project Auth setting was changed. Verify that setting during the planned Auth hardening work rather than treating a missing advisor response as confirmation that it is enabled.

Original source validation remains: 431 unit/transport tests, 38 local PostgreSQL checks, eight Deno runtime tests, 31 lifecycle and 23 reconciliation checks, typecheck, lint, web build and i18n parity. This follow-up changes documentation only; it does not add commission agreements, splits, agency accounts or subscription billing.

Next original repair: **Step 9 — public/private profile data and contact privacy**. Original-project rollout and complete migration replay remain separate gates.
