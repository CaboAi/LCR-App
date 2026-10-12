# Demo lease finalization

The `20261012010000_finalize_lease_signature.sql` migration adds an authenticated RPC and a private, default-disabled gate. Keep both formal execution and payment collection disabled pending their separate release gates. This operation records assent to selected client-generated demonstration files; it does not verify PDF contents or create legally validated contracts.

## Contract

Call `finalize_lease_signature` using the renter's ordinary Auth session:

```ts
supabase.rpc("finalize_lease_signature", {
  p_lease_id: leaseId,
  p_version_id: versionId,
  p_consent_version: "lcr-demo-signature-v1",
  p_language: "en", // or "es"
  p_accepted: true,
});
```

Both files must already exist at `<lease>/versions/<version>/signature.png` and `<lease>/versions/<version>/lease-signed.pdf`, uploaded by that renter through the standard immutable Storage route. The server derives these paths; it accepts no URLs, signer IDs, dates, amounts or statuses. Signature size must be 1 byte–1 MiB; PDF size must be 1 byte–20 MiB, with the expected Storage MIME metadata.

Only a registered, non-anonymous, non-deleted, non-banned renter can finalize their own lease. The transaction locks the Auth user, gate, lease and selected objects. A clean `sent_for_signature` lease becomes `signed`, with one atomic update recording paths, version, signer, consent and server times. The result contains `lease_id`, `version_id`, `status: "signed"` and `signed_at`. Exactly matching retries return the original result without changing time or files. Conflicting versions, consent language or states return HTTP 409; the disabled gate returns 503. Clients retain no direct lease-write privileges.

Signing does not activate a lease or create payments. Deposit handlers require `signed` and check that state again before activation. Settlement and its side effects remain non-atomic pending F08, so collection must remain disabled.

## Gate and testing

The signing gate is separate from the Edge Function's `LEASE_EXECUTION_MODE`. Only a trusted database operator can change it; there are no client or service-role table grants. After completing the schema/configuration and demo acceptance checks in an isolated backend, an operator can enable a bounded demonstration:

```sql
UPDATE lcr_private.lease_signing_settings
SET demo_enabled = true WHERE singleton;
```

Disable it after the demonstration:

```sql
UPDATE lcr_private.lease_signing_settings
SET demo_enabled = false WHERE singleton;
```

Do not enable this gate on the original backend as part of a demo test. Forward migrations require schema/constraint/grant preflight before another backend receives them. Historical migrations are not a safe bootstrap procedure.

`supabase/tests/lease-finalization.sql` requires an outer transaction and `SET LOCAL lcr.test_project_ref = 'kcabxjlytexswalqdvut'`. It rolls back fixtures and gate changes. The hosted harness `scripts/test-lease-finalization.mjs` accepts only that isolated demo URL, synthetic fixture IDs, and caller-supplied short-lived Auth tokens. Its `disabled`, `verify` and `cleanup` phases require corresponding operator-prepared fixtures/gate/cleanup authorization. Never substitute customer records. Delete Storage bytes through its API before removing lease/parent fixtures; restore any narrow synthetic cleanup policy afterward.

## Limits

Storage metadata and ownership identify an immutable pair; they do not authenticate document contents. Client-generated PDFs remain untrusted artifacts for legal execution. Consent text/version changes require a deliberate coordinated server/client update. The client invalidates consent when displayed draft content, actor or language changes and reuses prepared files for known-success retries. A lost upload response can require clearing and preparing a new version. An upload already in flight may finish an unselected version after signing; it cannot replace the selected pair.

The focused demo foundation still needs participant-read/listing configuration and full journey acceptance. Native signing, real contract execution, verified canonical document generation, payment reconciliation and account-cleanup ordering are separate gates.
