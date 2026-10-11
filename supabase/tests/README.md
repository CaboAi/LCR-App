# Focused payment-permission regression checks

These tests cover F01 direct payment-table writes only. Passing them does not authenticate service-role Edge Functions, protect indirect deletion through cascading parent deletes, or establish payment-system readiness. Use only the newly created, isolated demo project `kcabxjlytexswalqdvut`. Never run against the old project, production data, or the complete historical reset/seed chain.

## Synthetic fixture contract

The focused baseline must create profiles with IDs `10000000-0000-4000-8000-000000000001` (payer), `10000000-0000-4000-8000-000000000002` (recipient), and `10000000-0000-4000-8000-000000000003` (outsider), and lease `20000000-0000-4000-8000-000000000001`. The baseline supplies the exact original payment-table schema/policies. Apply the F01 forward migration for the passing run.

The API checks additionally need real, temporary Auth users with those same profile IDs and valid access tokens, and a preseeded payment `30000000-0000-4000-8000-000000000001` for that lease/payer/recipient. Account and fixture creation/removal is the test operator's responsibility; the script has no server key. Do not substitute existing accounts. No Stripe calls are made. Run the SQL suite first, then seed the API payment: the SQL suite reserves that ID and rolls its own payment back.

## Database role/JWT checks

Use `psql -X --set=ON_ERROR_STOP=1` with a connection limited to the selected test environment. From the repository root, reproduce the focused green run on an **empty isolated database** in one outer transaction:

```sql
BEGIN;
SET LOCAL lcr.test_project_ref = 'kcabxjlytexswalqdvut';
\i supabase/tests/fixtures/payment-foundation.sql
\i supabase/tests/fixtures/payment-actors.sql
GRANT ALL PRIVILEGES ON public.payments TO anon, authenticated;
GRANT UPDATE (amount_mxn) ON public.payments TO PUBLIC;
\i supabase/migrations/20261010000000_restrict_payment_client_writes.sql
\i supabase/tests/payments-permissions.sql
ROLLBACK;
```

For a red run, omit the repair migration. The seeded broad and column grants reproduce effective client access and exercise their removal; PostgreSQL's table-level revocation also revokes corresponding column grants. The foundation requires an empty public schema; the actor fixture requires empty Auth users.

The selected demo now has the repaired foundation and no test records. To rerun its SQL checks, omit the foundation and permission-seeding grants; create temporary actors inside the rollback transaction:

```sql
BEGIN;
SET LOCAL lcr.test_project_ref = 'kcabxjlytexswalqdvut';
\i supabase/tests/fixtures/payment-actors.sql
\i supabase/tests/payments-permissions.sql
ROLLBACK;
```

The explicit setting is an operator confirmation, not proof of the connection destination; independently confirm the connection points at the approved demo project. Supply connection credentials through secure environment/configuration rather than command text. The suite uses transaction-local roles and JWT claims, verifies reads, grants (including column grants and TRUNCATE), rejected inserts/upserts/updates/deletes and unchanged records. Its savepoint rolls back test-payment DML while leaving the caller's outer transaction in control. The example's final ROLLBACK removes the entire synthetic schema/actor setup. On an error, the transaction aborts; issue `ROLLBACK` if retaining an interactive session. Do not mistake a nested BEGIN for an independent transaction, and do not commit the original permissive foundation before repairing its permissions.

Expect a failing baseline with the original permissive grants/policies. Expect five PASS notices after the repair. No pgTAP extension or frontend runner is required.

## Actual Data API checks

Node 20+ uses built-in fetch/assert; no new package is needed. Securely supply these environment variables, without printing their values:

- `LCR_TEST_PROJECT_REF=kcabxjlytexswalqdvut`
- `SUPABASE_URL=https://kcabxjlytexswalqdvut.supabase.co`
- `SUPABASE_PUBLISHABLE_KEY` or `SUPABASE_ANON_KEY`: public client key
- `LCR_TEST_PAYER_TOKEN`, `LCR_TEST_RECIPIENT_TOKEN`, `LCR_TEST_OUTSIDER_TOKEN`: synthetic user access tokens

```powershell
node scripts/test-payment-permissions.mjs
```

The script refuses another URL/project reference, verifies each actor token through Auth, tests client reads and rejected inserts/upserts/individual field changes/deletes, and compares the payer-visible state after every rejected attempt. It has no service key, performs no authorized writes, and cannot clean fixtures. The operator must use privileged SQL before and after this run to confirm the complete payment-table row count and exact row snapshot remain unchanged, then clean synthetic fixtures even if a check fails. The API suite reserves payment IDs `30000000-0000-4000-8000-000000000001` through `30000000-0000-4000-8000-000000000005`; ensure they are not occupied before preparing the run. An unexpectedly permitted write can persist until operator cleanup because API requests do not share the SQL rollback transaction. Do not log tokens, request headers, or raw service responses.

TRUNCATE and inherited/column privileges require the SQL suite because the Data API does not expose those SQL operations. Direct table checks do not test alternate writable RPCs or service-role Edge Functions; inspect those separately under F02.

## Private lease downloads — Step 4a

After applying `20261011000000_private_lease_downloads.sql` to the approved isolated demo, run the storage-role suite in an outer rollback transaction:

```sql
BEGIN;
SET LOCAL lcr.test_project_ref = 'kcabxjlytexswalqdvut';
\i supabase/tests/lease-downloads.sql
ROLLBACK;
```

Confirm the actual connection independently. The suite requires that setting and an active transaction; its savepoint rolls back all fixtures and the deliberately broad read policy. It reserves users `14000000-0000-4000-8000-000000000001` through `...0004`, property `44000000-0000-4000-8000-000000000001`, lease `24000000-0000-4000-8000-000000000001` and bucket `f04-other`. Never substitute real accounts or run the fixture against production. It checks owner, assigned-agent and renter access, outsider/anonymous denial, malformed/unrelated paths and unaffected reads in another bucket despite an intentionally broad permissive policy. It creates metadata only and no actual file bytes.

The isolated client parser/signing/navigation tests require Node 24 and no credentials:

```powershell
node --test src/services/leaseDocumentAccess.spec.ts
```

`scripts/test-lease-downloads.mjs` separately checks actual Storage bytes on the fixed demo URL. The operator prepares four confirmed synthetic Auth users with the reserved IDs above, their profiles, and the property/lease association: owner `...0001`, assigned agent `...0002`, renter `...0003`, outsider `...0004`. Supply `LCR_TEST_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `LCR_TEST_OWNER_TOKEN`, `LCR_TEST_AGENT_TOKEN`, `LCR_TEST_RENTER_TOKEN`, `LCR_TEST_OUTSIDER_TOKEN` securely. The script uses no service key and verifies all four token identities.

Its `LCR_STORAGE_PHASE=upload` phase needs temporary INSERT permission limited to the synthetic owner and exactly `24000000-0000-4000-8000-000000000001/lease-signed.pdf` and `.../signature.png`; upload cache metadata is zero. Close/remove that permission before `LCR_STORAGE_PHASE=verify`. Temporary DELETE permission with the same actor/path limits is needed for `LCR_STORAGE_PHASE=cleanup`. Remove actual bytes through Storage before removing membership records, then drop both temporary policies and delete the exact synthetic accounts/fixtures even on failure. Do not delete only storage metadata or leave a broad test policy deployed.

The hosted checks cover real participant signing/download/listing, outsider/anonymous denial, the old public routes, and one short-lived URL before/after expiry. They record cache headers without claiming browser/CDN revocation. The observed signed responses omitted `Cache-Control` even though object metadata was `max-age=0`; token expiry is not a cache purge. Do not persist or log signed URLs. The app requests fresh 60-second download links per click and supports only same-backend legacy public URLs or validated durable paths. Upload integrity, consent, finalization and immutable versions remain Step 4b and later workflow repairs.
