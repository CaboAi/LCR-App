# Payment removal audit and rollout

## Result

LCR supports listings, inquiries, messaging and lease signing. It no longer processes renter funds. No subscription billing was built. The renter signs first; the landlord must personally countersign. The assigned agent cannot sign on the landlord's behalf. Only the second signature activates the lease and pauses the listing.

The renter dashboard and both draft templates say:

> Deposit and rent are arranged directly with the landlord or agent. LCR does not process payments.

> El depósito y la renta se acuerdan directamente con el propietario o agente. LCR no procesa pagos.

## Audit reported before removal

| Area          | Previous behavior                                                                                           | Change                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Checkout      | `app/pay/[leaseId].tsx`, Stripe Elements and browser client packages                                        | Deleted screen, route, client code and both Stripe dependencies                                     |
| Payment state | `paymentService.ts`, `Payment` type, `PAYMENTS_MOCK` and in-memory store in `constants/config.ts`           | Deleted                                                                                             |
| Backend       | `create-payment-intent`, `confirm-payment`, shared payment handlers/runtime and function configuration      | Deleted from repository; deployed functions untouched                                               |
| Database      | `public.payments`, `public.leases.deposit_amount`                                                           | New destructive migration, unapplied remotely                                                       |
| Activation    | Renter finalization set `signed`; payment confirmation set `active`, paused listing and recorded commission | Landlord's personal countersignature now activates and pauses listing                               |
| Income        | Landlord Rental Income screen/tab and collection copy                                                       | Deleted; no hidden route remains                                                                    |
| Commissions   | Pending expected commission record; no wallet, transfer or payout implementation                            | Kept as external records with explicit labels and note                                              |
| Languages     | Checkout, income, due-date, deposit events, status and commission keys                                      | Removed dead keys; moved retained commission keys into their own namespace; EN/es-MX parity checked |
| Templates     | Deposit amount and collection terms; landlord treated as having approved on sending                         | Removed collection terms and amount; added real landlord signature evidence                         |

No implemented payment use outside renter-to-landlord collection was found. An unused payment-type enum member named `commission` did not have a separate money-moving implementation. The existing commission rule remains a pending record of 10% of monthly rent, created once upon activation; LCR does not mark it settled or move funds. Existing `paid` records are labeled “Settled externally” / “Liquidada externamente.”

Monthly rent remains a listing/contract term. Historical migrations retain the original schema for reproducibility; they are not current application behavior.

The historical schema inventory is `20260213002000_enhance_leases_for_signatures.sql`, `20260214200000_create_payments_table.sql`, `20260215020000_ensure_lease_rent_columns.sql`, `20261010000000_restrict_payment_client_writes.sql`, and `20261011020000_lease_contract_fields.sql`. The only lease collection column found was `deposit_amount`. The deleted payment type family and event types lived in `src/types/database.ts`; checkout/income strings lived in both locale JSON files, the two lease templates, and notification/status helpers.

## Unapplied database changes — approval required

Neither migration has been applied to any hosted Supabase project. Both were exercised only against isolated local PostgreSQL fixtures.

1. `20261012030000_two_party_lease_signing.sql` adds a contract snapshot and seven landlord-signature evidence columns. It replaces the signature finalization and upload-authorization functions, captures the original parties/address, checks both signatures before activation, preserves immutable private uploads and idempotent retries, and denies agent countersigning. Existing signing/execution gates remain closed by default.
2. `20261012040000_remove_payments.sql` **drops `public.payments` and all its rows, policies, indexes, constraints and grants; drops `public.leases.deposit_amount` and its values**. It also deletes obsolete `deposit_confirmed` / `deposit_received` notification rows and changes legacy lead status `Deposit Paid` to `Lease Sent`. Commission records and monthly rent are preserved. No `CASCADE` is used.

The historical PostgreSQL lead-status enum retains its unused `Deposit Paid` label to avoid rebuilding the shared enum. No current app option, translation, transition or payment code uses it; historical rows are normalized by the migration.

The signing migration deliberately refuses to run if any existing lease is `signed` or `active`. Those leases contain previous document terms and need a reviewed reissue plan. It does not invalidate, downgrade or delete signed leases automatically. Review existing records and back up the destructive data before approving rollout. Do not bypass this preflight with a blind status update.

## Manual operator actions

Coordinate the application rollout, approved migrations and redeployment of `lease-execution`; the previous deployed handler still inserts the removed deposit column. Keep the existing execution/signing gates closed during rollout, and retire old collection functions before enabling the new lifecycle. Review full migration history and existing documents on the target first. This PR performs none of these hosted changes.

A read-only inventory on 2026-10-12 found both collection functions deployed in the isolated demo project `kcabxjlytexswalqdvut`; the original `shwrezrpzwskekiazfbh` project returned no functions. For the demo, the operator commands are:

```sh
npx supabase functions delete confirm-payment --project-ref kcabxjlytexswalqdvut
npx supabase functions delete create-payment-intent --project-ref kcabxjlytexswalqdvut
```

After the approved migrations, deploy the updated non-payment lease creation handler:

```sh
npx supabase functions deploy lease-execution --project-ref kcabxjlytexswalqdvut
```

See the [official function deletion command](https://supabase.com/docs/reference/cli/supabase-functions-delete). Verify the intended project before running operator commands. No undeploy/deploy command was executed for this task.

Delete `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` from Vercel Production/Preview/Development where present. `STRIPE_SECRET_KEY` belonged to the removed Supabase payment runtime; remove it from Vercel too if it was copied there, and retire it from Supabase secrets after removing the functions. `PAYMENTS_MODE` is also obsolete in Supabase. No webhook-secret variable was found in repository code. No environment variables or secrets were changed or their values read for this task.

## Verification

- `npm run typecheck`: passes. Frontend compilation is separated from Deno edge functions, with database row/relationship typings and stale service query fields corrected.
- `npm run lint`: passes with zero errors and 37 warnings. Expo ESLint configuration and repeatable scripts were added.
- `npm test`: 384 tests pass, including signature authority, wire contracts, both template signature images, document safety, immutable uploads and photo protections.
- `npm run test:lifecycle`: 31 local PostgreSQL checks pass, including both languages, first-signature pending state, owner-only activation, agent denial, disabled gate, immutable files, retries, stable contract parties, one expected commission record, existing-signed preflight and destructive-migration effects.
- `npm run i18n:check`: passes with equal EN/es-MX keys and interpolation placeholders.
- `npm run build`: Expo web export passes. The browser verification export used synthetic local public Supabase configuration; no production credentials were needed.
- Cached Deno typecheck passes for the remaining lease execution function.

The built web app was walked through in English and Spanish: browse → inquiry → landlord sends lease → renter reviews and draws a signature → status remains signed → landlord reviews the renter's signature and personally draws a signature → active lease. The signed PDF opens through a private download link (HTTP 200, valid PDF). Landlord and agent lease views, the external commission record, and mobile tab bars were checked in both languages without horizontal overflow. No checkout or income route remained and the request journal contained no payment function or Stripe requests.

Browser checks used synthetic Auth/REST/Storage transports on localhost and executed the real lease creation handler and signing SQL in PostgreSQL/WASM. They do not establish hosted Supabase gateway, Auth, Storage or full-baseline-migration compatibility. Hosted rollout/smoke tests remain operator work after migration approval; no live records were written.

Runtime scan:

```sh
rg -ni 'stripe|payment|deposit|rent collection|pago|depósito|cobro|/pay/' app src supabase/functions --glob '!*.spec.ts'
```

The only matches are the two required direct-arrangement notes in locale files and the matching two template notes. Broader repository matches are intentional historical migrations/revision-specific SQL fixtures, negative regression assertions, and this removal/rollout documentation. Stripe packages, active payment code, collection strings and payment routes are absent.

For a repeatable local browser fixture, export with `EXPO_NO_DOTENV=1`, `EXPO_PUBLIC_SUPABASE_URL=https://lcr.local.test` and a synthetic public key, then run `node --import tsx scripts/serve-lifecycle-fixture.mjs`. It binds only to `127.0.0.1:8879`. Test automation must route `https://lcr.local.test/**` to that local server and supply a synthetic session from `/__session/renter`, `/__session/owner` or `/__session/agent`. This fixture is not a production service or authentication test.
