# Expo SDK 55 upgrade

October 16, 2026. Based on merged PR #10, `c044d6b5901779fa54bc79ccc23ebff54e6f24ea`.

## Change

Upgrade Expo 54.0.33 to **55.0.31**, Expo Router 6.0.23 to **55.0.18**, React/React DOM 19.1.0 to **19.2.0**, and React Native 0.81.5 to **0.83.10**. Align Expo modules, React typings, Reanimated/Worklets, gesture handling, SVG and ESLint's Expo configuration with the installed SDK's compatibility map. FlashList moves from 2.2.2 to the SDK-recommended **2.0.2**; the actual renter listing feed was checked after this change.

The app configuration declares SDK 55 and registers the date picker, localization and Router config plugins selected by Expo's installer. Remove the obsolete `@types/react-native` stub; React Native supplies its own types. Deduplicate the lockfile so Expo's config-plugin package is accessible to the date-picker plugin. This fixes the configuration-loading failure observed during the upgrade without adding another override or editing installed vendor code.

No application component, lease service, signing policy, payment behavior, schema, hosted setting or release gate is changed. The existing PDF security versions and source entry point remain intact. React Navigation core remains at the repaired 7.24.0 version from PR #10.

## Upgrade boundaries

[Expo recommends upgrading one SDK at a time](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/). This is the **54 → 55** stage; it does not claim to finish the framework migration. Review the [SDK 55 release notes](https://expo.dev/changelog/sdk-55) for the new uniform package versioning, React Native New Architecture requirement, Node support and native rebuild requirements.

SDK 55 supports Node `^20.19.4`, `^22.13.0`, `^24.3.0` and `^25.0.0`. Local verification uses Node **24.18.0** and npm **11.16.0**. Native development builds require rebuilding; iOS requires Xcode 26. This Windows verification covers **Chromium desktop and mobile web viewports**, not iOS/Android native builds, a physical phone, or Safari. No generated native projects are checked into this repository.

## Security result and remaining work

The [audit snapshot](expo-sdk-55-audit-2026-10-16.json) records **39 → 35 affected dependency packages**, now **21 high, 14 moderate and zero critical**. These counts include propagated package findings; they are not unique vulnerability counts. The `image-size` and PostCSS advisory chains reported before this upgrade are absent from the new audit. Five underlying advisory packages remain:

| Package                | Remaining dependency path / constraint                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| `braces`               | Metro/file-matching tooling still resolves the affected release.                                         |
| `decode-uri-component` | Expo Router 55 still declares `query-string` 7.1.3. Core's incoming parser remains free of this decoder. |
| `node-forge`           | Expo CLI/code-signing tooling still includes the affected release.                                       |
| `sprintf-js`           | The Istanbul/NYC/argparse tooling chain still includes the affected release.                             |
| `uuid`                 | The native `xcode` tooling chain still uses an older major.                                              |

Continue with the next incremental Expo SDK stage, then reassess these paths against supported upstream releases. Do not use `npm audit fix --force` or override the legacy decoder with its ESM-only replacement: its existing CommonJS caller is incompatible. The snapshot includes the advisory URLs and affected ranges; this PR is not a clean security audit.

## Verification

- Expo Doctor: **20/20 checks passed** after the configuration repair, with no ignored checks. Installed top-level packages resolve without missing or invalid dependencies.
- Typecheck passes. Full lint passes with **zero errors and the same 37 existing warnings**.
- **445 existing tests**, the real PDF dependency-graph check and all **12 navigation assertions** pass. No new product logic is introduced.
- EN/es-MX parity passes: **384 keys per language**.
- The isolated SDK 55 production web export passes. Its referenced entry scripts were checked to contain the localhost backend and no hosted Supabase URL before the app walkthrough.
- Clean `npm ci` passes. SDK package alignment still passes after reinstalling. The final normal-environment `npm run build -- --clear` passes, and its referenced scripts contain no localhost preview backend. Tests, typecheck and lint also pass against this clean installation. Formatting and `git diff --check` pass. Existing npm lifecycle-script notices and the ESLint 9 support warning remain.
- Chromium **1280 × 720** and **390 × 844**: **19/19 checks each**, including real English/Spanish PDF conversion, rendered signature pixels, invalid-signature rejection, hostile-text escaping, cleanup on success/failure, Unicode route values and long malformed query strings.

Browser reports: [desktop](step12-desktop-checks.json), [mobile](step12-mobile-checks.json).

Both PDFs retain the previous fixture sizes: English **843,448 bytes**, Spanish **918,532 bytes**, two pages each. The PDF packages remain jsPDF 4.2.1, DOMPurify 3.4.17 and fflate 0.8.3.

### App walkthrough

The production export ran against a **localhost-only, read-only stub backend**, with synthetic demo data. No hosted account, inquiry, lease, signature or commission record was created or modified. This checks framework rendering and navigation, not a fresh hosted end-to-end transaction or legal execution.

| Role         | Verified navigation and behavior                                                                                                                                                                                                                                                                                                                                                   |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Renter       | Sign-in/demo entry → loaded property feed → listing detail and close → Saved → Chat → Leases → Profile. EN/es-MX switch works. Spanish mobile lease screen shows the external-arrangements note; signing opens `/sign/demo-lease-1`, displays the demonstration draft and disabled final signing action, and back returns to leases. No acknowledgment or signature was submitted. |
| Agent        | Listings → Leads → Leases → Commissions → Profile. Desktop and mobile rendering, EN/es-MX labels, and external commission wording checked. No Rental Income tab.                                                                                                                                                                                                                   |
| Landlord     | Listings → Leads → Leases → Profile on mobile web, including both languages. No Rental Income tab.                                                                                                                                                                                                                                                                                 |
| Incoming URL | Loading `/leases` with 2,048 malformed `%FF` sequences remains responsive and redirects the fresh unauthenticated app to sign-in.                                                                                                                                                                                                                                                  |

No browser console errors were captured across the three role walkthroughs or the incoming-URL check. Demo Saved/Chat render their existing sign-in notices and demo My Listings renders its existing empty state; those screens are navigation checks, not persistence checks.

![Renter desktop feed](images/step12-renter-desktop.jpg)

![Renter Spanish mobile lease screen](images/step12-renter-mobile-es.jpg)

![Agent Spanish mobile commissions](images/step12-agent-mobile-es.jpg)

![Landlord English mobile leases](images/step12-landlord-mobile-en.jpg)

![Mobile navigation and PDF checks](images/step12-mobile-checks.jpg)

## Rollout

Merge and let the existing Vercel workflow install the lockfile and build the web app. No SQL migration, Edge Function deployment, Supabase mutation, Vercel environment edit, payment setup or subscription work is required. Rebuild and test native clients separately before distributing them. The next maintenance stage is SDK 56, followed by further incremental upgrades and a new audit.
