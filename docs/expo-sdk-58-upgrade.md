# Expo SDK 58 upgrade

October 16, 2026. Based on merged PR #11, `6f835adafb9af757b044b84d9d4c20abfd5c6b30`.

## Change and upgrade checkpoints

Upgrade through the intervening SDKs, following [Expo's incremental upgrade guidance](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/). Each checkpoint received package alignment, typechecking, unit tests and Doctor checks before proceeding.

| Package           | Base    | SDK 56 checkpoint | SDK 57 checkpoint | Final       |
| ----------------- | ------- | ----------------- | ----------------- | ----------- |
| Expo              | 55.0.31 | 56.0.23           | 57.0.30           | **58.0.14** |
| Expo Router       | 55.0.18 | 56.2.21           | 57.0.28           | **58.0.23** |
| React / React DOM | 19.2.0  | 19.2.3            | 19.2.3            | **19.3.0**  |
| React Native      | 0.83.10 | 0.85.3            | 0.86.3            | **0.88.0**  |
| TypeScript        | 5.9.3   | 6.0.3             | 6.0.3             | **6.0.3**   |

SDK 56's Doctor check reported the known Hermes memory regression; the [SDK 56 release notes](https://expo.dev/changelog/sdk-56) recommend patched SDK 57. Doctor improved from 21/22 at SDK 56 to 21/21 at SDK 57.

SDK 57 still bundled a generic React Navigation parser and its legacy query decoder. A disposable child running that actual vendored parser with a long malformed UTF-8 query exceeded the two-second limit ([probe result](step13-vendored-parser-probe.json)). This demonstrates a vulnerable bundled copy, not an established exploitable application route: Expo Router's incoming fork remained responsive. SDK 58 removes that old copy and decoder dependency, so this PR advances to SDK 58 rather than leaving the regression in the installed tree.

Align Expo modules, React types, Reanimated/Worklets, FlashList, native UI dependencies and Expo ESLint with SDK 58's compatibility map. Remove direct React Navigation dependencies as required by [the Router migration](https://docs.expo.dev/router/migrate/sdk-55-to-56/); application source already uses Expo Router. Update the app's SDK declaration and retain installer-selected plugins, adding the status-bar plugin.

Remove unused TypeScript `baseUrl`, which fails under TypeScript 6. Explicitly load React, Node 24 and Expo types. Update the tab-label color annotation and replace the removed `absoluteFillObject` alias with equivalent `absoluteFill`. SDK 58 changes [web safe-area handling](https://docs.expo.dev/router/migrate/sdk-57-to-58/); root CSS now applies the four browser `safe-area-inset-*` values. No native safe-area opt-out is introduced.

The first Vercel preview failed during `npm ci`: local global npm configuration had skipped peer resolution, leaving optional React Native Metro peers absent from the lockfile. Default resolution also exposed the old translation packages' TypeScript-5-only peer ranges. Update **i18next 25.8.6 → 25.10.10** and **react-i18next 16.5.4 → 16.6.6**, remaining on their existing major versions with declared TypeScript 6 support. Regenerate the complete peer graph and add repository `.npmrc` with `legacy-peer-deps=false`, so local installs use the same behavior as Vercel without changing the user's global configuration. No force or peer-resolution bypass is used.

Navigation regression checks now bundle the **actual Expo Router incoming parser and serializer**, including the real configuration validator. They reject the legacy navigation copy, `query-string` and `decode-uri-component` in the graph. Thirteen assertions cover route IDs, bilingual Unicode, repeated values, round-tripping, malformed queries and invalid configuration. The incoming graph has nine modules.

The browser PDF fixture uses this same parser. TypeScript 6 exposed its fake HTML-to-PDF module's ESM/CommonJS bridge mismatch; repair that fixture with an explicit ESM marker and interoperability setting. Production PDF service code and PDF dependency versions remain unchanged.

## Lint and compiler adoption

SDK 58's new Expo Hooks preset introduces **41 compiler-readiness diagnostics** in existing application code. React Compiler is **not enabled** in this app. Four new rule categories remain visible as warnings during adoption: `preserve-manual-memoization`, `refs`, `immutability` and `set-state-in-effect`. Other preset rules retain their severity; `rules-of-hooks` remains an error. Enabling `expo.experiments.reactCompiler` automatically restores Expo's strict preset for all four categories.

Final lint reports **zero errors and 78 warnings: 37 existing warnings plus 41 compiler-readiness warnings**. This is an explicit lint-policy change, not a claim that those diagnostics were fixed. The unchanged strict preset would report those 41 as errors. [React's Hooks lint guidance](https://react.dev/reference/eslint-plugin-react-hooks) permits gradual adoption of compiler diagnostics. Their remediation remains separate work, especially where effects protect signing consent or upload cleanup. The [readiness report](step13-compiler-readiness.json) records file locations and effective rule levels.

## Security result

The [audit snapshot](expo-sdk-58-audit-2026-10-16.json) records **35 → 27 affected dependency packages**, now **20 high, seven moderate and zero critical**. Counts include propagated findings, not unique vulnerabilities. The preliminary SDK 58 graph reported 21; completing Metro's optional peers adds six propagated findings, with no additional underlying advisory package. Five underlying advisory packages become three: `decode-uri-component` and `sprintf-js` are absent. Remaining underlying findings:

| Package      | Dependency path               |
| ------------ | ----------------------------- |
| `braces`     | Metro/file-matching tooling   |
| `node-forge` | Expo CLI/code-signing tooling |
| `uuid`       | Native `xcode` tooling        |

This is not a clean security audit. Registry audits also miss vendored code, which is why the runtime probe and dependency-graph assertions matter. No forced audit fix, new unsupported override or edit to installed vendor files is used. The next dependency task is to investigate these three remaining upstream tooling chains against compatible fixes.

## Verification

- Clean `npm ci --prefer-offline` passes with peer resolution enabled by repository configuration; Node **24.18.0**, npm **11.16.0**.
- Expo Doctor: **20/20**, with no ignored checks.
- Typecheck, **445 unit tests**, PDF dependency-graph check and **13 real Router assertions** pass after the clean install.
- Lint: **0 errors / 78 warnings**, with the policy and evidence above.
- EN/es-MX parity: **384 keys per language**.
- Final ordinary-environment production web build passes. Its HTML and three referenced entry scripts contain no localhost preview backend.
- Chromium **1280 × 720** and **390 × 844**: **19/19 browser fixture checks each**, including real EN/es-MX PDF conversion, rendered signature pixels, hostile-text escaping, rejection/cleanup paths and malformed navigation queries.

Browser reports: [desktop](step13-desktop-checks.json), [mobile](step13-mobile-checks.json). PDFs retain the previous fixture sizes: English **843,448 bytes**, Spanish **918,532 bytes**, two pages each. jsPDF 4.2.1, DOMPurify 3.4.17 and fflate 0.8.3 remain installed.

The isolated production export uses a localhost-only read stub; non-GET requests are rejected. Renter browse/detail, saved/chat guards, profile/language, leases and signing-page/back navigation were checked. Agent and landlord listings, leads, leases, profiles and bilingual tab labels load; agent commission records remain explicitly external. No signatures, listing edits, commission settlements or hosted requests were submitted. The static demo's existing active lease with a pending-signature button remains a mock-data inconsistency; this walkthrough does not prove a hosted lease transaction.

Evidence: [desktop fixture](images/step13-desktop-checks.jpg), [mobile fixture](images/step13-mobile-checks.jpg), [renter desktop](images/step13-renter-desktop.jpg), [renter Spanish mobile](images/step13-renter-mobile-es.jpg), [agent Spanish mobile](images/step13-agent-mobile-es.jpg), [landlord English mobile](images/step13-landlord-mobile-en.jpg).

Native iOS/Android builds, physical devices, Safari and a device with nonzero safe-area insets were not tested on Windows. Native clients must be rebuilt and validated before release; see [SDK 58's native toolchain and lifecycle requirements](https://expo.dev/changelog/sdk-58). Web viewport checks do not replace those validations. Hosted backend, migrations, environment variables, lease execution gates and subscription billing are unchanged.
