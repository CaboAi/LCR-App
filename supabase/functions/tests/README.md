# Lease execution tests

`npm test` exercises the real lease-execution handler with injected Auth and database transports: authentication, owner/current-agent authorization, server-derived terms and the default-disabled release gate. It performs no hosted writes.

`LEASE_EXECUTION_MODE` remains unset by default. Existing deployment gates are unchanged. The handler returns `{message, lease}` and does not activate leases; the signing RPC does that after personal renter and landlord signatures.
