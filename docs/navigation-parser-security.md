# Navigation parser security follow-up

October 16, 2026. Based on merged PR #9 (`5865f4f8dc8086e1839b17f128253da0d14bdf4d`), on `fix/navigation-dependency-security`.

## Repair

The installed React Navigation core 7.14.0 passed incoming query strings through `query-string` 7.1.3 and `decode-uri-component` 0.2.2. A controlled regression test using the real parser and a long malformed UTF-8 query exceeded its two-second child-process budget. The parent test process remained responsive and terminated the child.

Update **@react-navigation/core 7.14.0 → 7.24.0** and its supported **@react-navigation/routers 7.5.3 → 7.6.5** dependency. These are within the existing dependency constraints; no overrides or major framework upgrade are needed for this repair. The updated core has its own bounded query parser and no longer depends on either legacy query package. The real incoming-parser/URL-generator bundle now has 11 modules and includes neither `query-string` nor `decode-uri-component`.

The default `npm test` command now includes `scripts/test-navigation-security.mjs`. Its 12 assertions cover listing and lease IDs, accented names, plus-to-space decoding, duplicate query values, encoded URL values, malformed UTF-8, preservation of adjacent valid parameters and URL/state round trips. It runs the actual installed navigation code in a child with a timeout rather than reproducing the parser implementation. The browser fixture adds three real-parser checks alongside the existing bilingual PDF checks.

The [decoder maintainer's advisory](https://github.com/SamVerschueren/decode-uri-component/security/advisories/GHSA-vcc3-ghjq-m6fr) recommends 0.5.0. That release uses ESM with a default function export, whereas the older query-string package requires a CommonJS function. A blind decoder override is therefore unsuitable. The supported navigation update removes that dependency from core instead.

## Remaining scope

**This does not remove the legacy decoder from the entire installed tree or whole app bundle.** Expo Router 6.0.23 still depends on query-string 7.1.3 and decoder 0.2.2. Its current route-generation forks call query-string's `stringify`; its incoming-route fork uses the URL/safe-decoding helpers. This narrows the remaining call-path assessment; it is not a claim that every use of the installed package is safe.

Router 6.0.24, 55.0.0, 56.0.0 and 57.0.0 still declare the old query dependency in their published metadata; the inspected 58.0.20 metadata removes it. A full Expo upgrade must be coordinated with React Native, React and the Expo native-module versions. [Expo recommends upgrading one SDK at a time](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/). This PR deliberately delivers the supported core repair first; the framework migration and remaining toolchain advisories are follow-up work.

The [audit snapshot](navigation-audit-2026-10-16.json) records **40 → 39 affected dependency packages**: 23 high, 16 moderate, zero critical. The core advisory entry disappears; the decoder advisory remains through Expo Router. The seven underlying advisory packages recorded in the preceding dependency report still need resolution. Counts include propagated package findings, not unique vulnerabilities.

No product behavior, payment processing, commission agreement feature, profile permissions, signing rules, backend schema or hosted configuration is changed.

## Verification record

- Locked install passed. Existing npm lifecycle-script notices and ESLint support warning remain.
- Typecheck and normal `npm run build` passed. Full lint: zero errors and the same 37 existing warnings.
- 445 unit/transport tests, the PDF dependency-graph check and all 12 navigation assertions passed. PDF fixture compilation and EN/es-MX parity (384 keys each) passed.
- Chromium desktop 1280×720 and mobile viewport 390×844: **19/19 checks each**, including both real PDF conversions, signature rendering/validation, hostile-text escaping, cleanup, route IDs, bilingual query values and malformed UTF-8. Malformed-query checks measured about **2.8 ms desktop / 0.6 ms mobile**, compared with the old parser's controlled timeout.
- Generated English and Spanish PDFs retain the previous fixture sizes (843,448 and 918,532 bytes), two pages each, meaningful raster content and the navy test signature. No PDF library or renderer is changed by this follow-up.

Browser reports: [desktop](step11-desktop-checks.json), [mobile](step11-mobile-checks.json).

![Desktop navigation and PDF checks](images/step11-desktop-checks.jpg)

![Mobile navigation and PDF checks](images/step11-mobile-checks.jpg)

## App walkthrough and isolation

The final app walkthrough uses a separate production export whose Supabase client targets a **localhost-only read-only stub**. GET requests return empty fixture rows; other methods are rejected. Demo mode supplies the existing synthetic personas and contract data. The emitted app entry was checked for the localhost target and absence of a remote Supabase hostname before the final walkthrough.

Verified renter listing detail open/close, Saved/Profile/Leases routing, EN-to-es language switching, mobile Spanish tabs, navigation to `/sign/demo-lease-1` and back, agent prospects/commissions/leases, and landlord listings/leases in English at desktop size. Opening the signing screen only displays the demonstration draft; no signature or agreement was submitted. A fresh load of `/leases` with 2,048 malformed encoded bytes remained responsive and reached the signed-out login screen. The final isolated app console had no errors.

An initial preview reused a stale remote demo URL from Metro's local transform cache despite the subprocess environment settings. That preliminary pass made read requests and showed existing demo-ID/lease-fetch errors; no hosted records were created or modified. The preview was stopped, rebuilt with `--clear`, and replaced by the verified localhost configuration before repeating the walkthrough. The normal web build was also rerun with a cleared cache so the temporary preview configuration is not left in the development cache. No environment files or Vercel settings were edited.

These are synthetic app-navigation checks, not a new hosted Auth/RLS walkthrough or real lease execution. Browser viewport checks do not establish physical-device or Safari compatibility. The separate PDF fixture stubs Storage and prohibits database calls. All temporary browser tabs and local servers are closed after verification.
