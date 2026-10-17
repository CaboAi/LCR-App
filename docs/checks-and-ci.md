# Step 12a — separate checks and continuous integration

Frontend TypeScript remains scoped to `app`, `src`, and Expo-generated types.
`npm run typecheck` remains compatible; `npm run typecheck:frontend` names that
scope explicitly. ESLint continues to check `app`, `src`, and `scripts`, with the
existing compiler-adoption warnings visible.

The existing `npm test` runner executes frontend and injected Edge handler unit
tests under Node/tsx, followed by the PDF dependency, navigation, Xcode and
Supabase command-guard checks. It does not discover the Deno-native adapter test.

## Backend checks

Use Deno **2.9.6** for the separate production-runtime checks:

```sh
npm run typecheck:edge
npm run test:edge
```

Without a global Deno installation, the pinned npm distribution can run the same
commands locally:

```sh
npm exec --yes --package=deno@2.9.6 -- npm run typecheck:edge
npm exec --yes --package=deno@2.9.6 -- npm run test:edge
```

The functions configuration and lockfile are separate from the Expo dependency
graph. Normal tasks use the frozen lockfile. The typecheck includes lease execution,
user deletion, property-photo cleanup and rate limiting; the test task separately
checks and executes authorization tests and the native adapter test. Rate limiting
now imports the same exact Supabase SDK 2.95.3 as the other production adapters.
The adapter test uses synthetic HTTP responses and permits access only to its four
named environment variables. It has no network, filesystem or subprocess runtime
permissions and uses no hosted credentials.

## Automated checks

`.github/workflows/checks.yml` runs on pull requests and pushes to `main`:

| Job            | Scope                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| Frontend       | Clean npm installation, TypeScript, lint, bilingual parity, Node tests and web export                        |
| Database model | Migration replay/reset/foundation, reconciliation, privacy, cleanup and lifecycle tests in disposable PGlite |
| Edge functions | Deno production-entrypoint typecheck and native adapter tests                                                |

Actions are pinned to immutable upstream commits, with read-only repository
permissions and no persisted checkout credentials. Jobs receive no project secrets
and perform no deployments, hosted migrations, Auth changes or live integration
tests. Database model checks retain the provider limitations documented in the
[migration replay guide](migration-replay.md).

CI reports failures independently. Type errors, failed assertions and stale Deno
lockfiles must fail their command; no baseline suppressions or allowed failures
are introduced. Generated schema types and broader service/query repairs remain
Step 12b/12c.

## Local verification — October 17, 2026

- Frontend typecheck, production web export, bilingual parity and formatting pass.
- Lint reports zero errors and the existing 78 warnings; no suppressions were added.
- All 445 existing Node tests and the PDF/navigation/Xcode/command checks pass.
- All four Edge entrypoints typecheck; Deno runs 90 authorization tests and eight
  production-adapter tests successfully with the frozen lockfile.
- Migration replay (43 files), reset (3), foundation (6), reconciliation (23),
  privacy (23), cleanup (38) and lifecycle (31) checks pass.
- Independent scratch-copy probes add a type error to each of the four entrypoints
  separately and change an existing adapter assertion. Each configured command
  fails for the intended error; source files are never changed by these probes.

The new GitHub jobs must also pass on the PR before merge. These local results do
not establish hosted deployment behavior or replace the separate rollout gates.
