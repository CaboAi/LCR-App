# Step 12b — rating and commission type alignment

The frontend rating and commission rows, inserts, updates and relationships now
derive from the generated public catalog. The rating category and the curated
client's corresponding enum also derive from the catalog. This corrects the
handwritten commission update definition: the database has a `lease_id` column,
not a `property_id` column. The application does not currently issue commission
updates. No service request or runtime behavior changes.

Catalog write aliases describe columns, not authorization; the frontend client
exposes commissions as read-only. Database policies and
existing workflow restrictions remain authoritative. This change does not add
commission agreements, payment processing, or access to private account contact
information.

`src/types/rating-commission.contracts.ts` is compile-only and is included by the
existing frontend typecheck. It checks that the exposed types and relationships
match the generated schema, exercises the actual frontend client, and rejects
invalid columns, missing required fields, invalid categories and private contact
access through joins. It also checks the commission-to-lease-to-property and
rating-to-display-profile relationships. The generated schema, migrations and
hosted state are unchanged.

Lead status and remaining frontend table alignment are covered in the
[remaining table types record](generated-remaining-table-types.md). The [service/query review](step12-service-query-review.md) records Step 12c.
