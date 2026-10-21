# Step 12b — rate-limit query alignment

Both inline clients in `rate-limit-middleware/index.ts` now use
`GeneratedDatabase`; the usage insert also uses `satisfies` with the generated
`api_usage.Insert` type. The exact-count query, owner and timestamp filters,
insert payload, 50-request/24-hour limit, callback/serve wiring and responses are
unchanged. The file also follows repository Prettier formatting. Generated types,
provenance, migrations, dependencies and frontend permission types are unchanged.

Scratch copies of the actual production entrypoint reproduce acceptance of an
invented insert column before this repair, then reject that column, a missing
required user ID, an incorrect insert value and nonexistent tables through the
admin and Auth clients after it. Restored copies pass the existing frozen-lockfile
Edge check task. Removing types and formatting with the same compiler produces
identical minified runtime JavaScript before and after this repair. Independent
review reproduced runtime equivalence and found no blocker.

The entrypoint starts `serve` on import, so this type-only slice does not import it
into a runtime test or refactor its handler. The compile probes execute no Auth
lookups, requests or inserts. Repository reference searches still find the README
invocation example and no application caller; this repair retains the endpoint.

Local verification passes all four Edge entrypoints and existing compile
contracts, 100 backend tests (90 authorization and 10 cleanup adapter), 445 Node
tests and the PDF/navigation/Xcode/command harnesses. Frontend typecheck,
generated-type provenance, EN/es-MX parity (384 keys each), formatting and diff
checks pass. Full lint reports zero errors and 78 existing warnings.

This independent package is based on `main` at `06570dc` and excludes lease-query
PR #17, verified open and unmerged on October 21, 2026. The rate-limit notes live
in this separate file to avoid documentation conflicts with that open package.
Frontend/domain alignment remains separate Step 12b work. No hosted state,
deployment, billing or release gate changed.
