# Delete User

Authenticated self-deletion only. POST an object (`{}` or `{user_id: ownId}`) with the user's Auth access token. GET/PUT/DELETE are rejected. Platform JWT verification and explicit Auth checks reject invalid, anonymous, deleted and banned identities.

The read-only preflight returns 409 while any lease or commission record is linked to the account. Database triggers repeat this check at deletion time. Records remain intact until a separately designed retention/anonymization process exists.

An unblocked request revokes refresh sessions globally, then calls Auth hard-delete. Safe agent detachment, profile/listing cascades, completion recording and photo/avatar queue insertion are transactional. Any database failure rolls them back; no Storage cleanup starts before successful Auth deletion. A late failure may require signing in again.

After commit, best-effort Storage cleanup runs from committed jobs. A cleanup failure returns 200 with `cleanup_pending:true`; the reviewed background worker retries it. No missing audit table or client-supplied folder is trusted. No email/name is returned or stored in the completion event.

Responses: 200 account deleted (cleanup may be pending); 400 malformed body; 401 authentication required; 403 different user ID; 405 wrong method; 409 linked records require review; 500 deletion failed without initiating photo purge; 503 authentication unavailable.

See [Step 8 rollout and verification](../../../docs/trusted-photo-cleanup.md). Apply the reviewed migration before deploying; configure the background credential and schedule before accepting deletion traffic. This repair adds no account-deletion UI.
