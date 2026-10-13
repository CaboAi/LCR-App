# Database regression checks

Run `npm run test:lifecycle` for isolated local two-party signing and schema-removal checks. It uses PostgreSQL in WASM and never opens a hosted connection. Historical test files below describe previous schema revisions; run them only against the matching revision.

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

## Step 4b: immutable lease upload versions

Apply `20261011010000_immutable_lease_uploads.sql` after the private-download migration. It requires the hosted `storage.allow_only_operation(text)` helper; check provider compatibility before applying elsewhere. Only genuine authenticated renters of `sent_for_signature` leases may insert exact `<leaseId>/versions/<versionId>/signature.png` or `lease-signed.pdf` keys. The normal JWT upload route is the only allowed insertion operation. Client UPDATE and DELETE are denied independently of lease status; service-role operations remain trusted. Legacy fixed keys remain readable but cannot receive new uploads.

Run the pure client tests with Node 24:

```powershell
node --test src/services/leaseDocumentUploads.spec.ts src/services/leaseDocumentAccess.spec.ts
```

Run `supabase/tests/lease-uploads.sql` inside an outer transaction with the actual connection independently verified and `SET LOCAL lcr.test_project_ref='kcabxjlytexswalqdvut'`; always roll back. The suite reserves users `15000000-0000-4000-8000-000000000001` through `...0004`, property `45000000-0000-4000-8000-000000000001`, leases `25000000-0000-4000-8000-000000000001`/`...0002`, version prefix `55000000-` and bucket `f04b-other`. It rejects existing reserved fixtures. The broad test policy, grants and the provider's `storage.allow_delete_query` switch exist only inside the rollback transaction for metadata-only objects. Never use that switch to remove real file metadata; actual bytes must be removed through Storage.

`scripts/test-lease-uploads.mjs` uses the same fixed demo URL, public key, four verified synthetic JWTs and environment names as the Step 4a driver, with these Step 4b IDs. `LCR_STORAGE_PHASE=verify` creates three small synthetic objects through normal renter permissions and checks immutable bytes, other actors, bad paths, duplicate/concurrent creates, UPDATE/upsert/move/copy/delete and signed-upload minting. Set the synthetic lease to `active` through the operator connection before `LCR_STORAGE_PHASE=active`, which checks rejection of new writes and preservation of existing bytes.

For `LCR_STORAGE_PHASE=cleanup`, temporarily permit only synthetic owner `15000000-0000-4000-8000-000000000001` to DELETE the three exact created keys, including a narrow exception in the restrictive DELETE policy. Remove the bytes through Storage, restore `USING (bucket_id <> 'leases')`, drop the temporary permissive policy, then delete the exact synthetic accounts and records. Verify zero objects, accounts, sessions and temporary policies. The app never receives this cleanup authority.

Each new signing attempt creates a fresh shared signature/PDF version and never deletes failed attempts. Same-key races have one successful insertion; cross-version attempts preserve all bytes. Freezing the selected references and enforcing finalization/consent/activation belongs to Step 6b. Existing signed-upload tokens issued before this migration are not revoked by RLS changes; review them separately before any old-backend rollout. No signed-upload tokens existed in the empty demo, and minting them was denied in the tests. This repair does not enable signing.
