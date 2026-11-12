# Step 12b — remaining frontend table types

All twelve tables in the curated frontend client now derive row types and
relationship metadata from the generated catalog. Messages, audit logs, API usage and saved properties derive their insert and
update types. The notification update type derives only its `is_read` column;
notification inserts are unavailable on the frontend client. The generated metadata adds the actual message-to-lead,
notification-to-profile and audit-to-profile relationships. It correctly models
nullable notification metadata and non-null notification params and audit metadata.

Lead rows include every catalog status, including the historical `Deposit Paid`
value. The existing status label fallback and neutral badge can display that
value. The four application status choices remain the only accepted typed lead
insert/update statuses; the dashboard write no longer bypasses the client type.
No payment flow is added. Profile and lease write restrictions and the nullable
profile RPC override remain in place; generated types do not grant permissions.

The compile-only contracts in `src/types/remaining-tables.contracts.ts` cover
all five tables, their relationships and JSON nullability, lead status reads and
write restrictions, and private contact fields in profile joins. They run in the
existing frontend typecheck and do not execute requests. No migrations, generated
artifact, hosted settings or data are changed.

The [service/query review](step12-service-query-review.md) records the Step 12c
work. Realtime payload validation remains separate work. These type changes do
not validate hosted schema compatibility.
