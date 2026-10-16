# Step 10: compatible dependency and PDF security fixes

Implemented on `fix/dependency-pdf-security`, based on `2002c1ce9b3786fd175b3ecfc4cb2545acf43c24`. Verification started October 15, 2026; final file inspection and locked-install confirmation finished October 16. PR #8 contains the preceding hosted privacy verification and remains a separate, open documentation PR.

## Change and cause

Lease PDFs used `html2pdf.js`'s default `dist/html2pdf.js` entry. That published file embeds older jsPDF, DOMPurify and compression code; updating their installed versions alone does **not** replace the embedded code. The app now imports `html2pdf.js/src/index.js`, with a declaration that reuses the package's existing TypeScript interface. Metro builds that source against the installed, locked dependencies. Rendering options, templates, signature validation and lease lifecycle are unchanged.

The reviewed PDF dependencies are jsPDF **4.2.1**, DOMPurify **3.4.17** and fflate **0.8.3**. These remain within the existing parent dependency ranges. See the maintainer records for [jsPDF's output-method injection fix](https://github.com/parallax/jsPDF/security/advisories/GHSA-wfv2-pwc8-crg5), [jsPDF's security release](https://github.com/parallax/jsPDF/releases/tag/v4.2.1), [DOMPurify 3.4.17](https://github.com/cure53/DOMPurify/releases/tag/3.4.17) and [fflate 0.8.3](https://github.com/101arrowz/fflate/releases/tag/v0.8.3).

Targeted lockfile updates also patch permitted Babel, XML, glob/matching, archive, shell-quoting, HTTP/WebSocket, browser-data, compression and YAML dependencies. Forge moves to 1.4.0, removing several of its findings but leaving one unresolved advisory. **54 existing package entries change version; no installed package changes major version.** Expo, React, React Native, navigation packages and Supabase SDK versions remain unchanged. Existing overrides remain unchanged. esbuild, already installed through tsx, becomes an explicit development dependency for PDF verification.

The regression check bundles the real PDF service and rejects the prebuilt html2pdf distribution. It checks that the reviewed jsPDF, DOMPurify and fflate packages are in that dependency graph. The check failed against the previous import and passes after the fix. It runs with `npm test` and `npm run test:pdf-runtime`.

The browser fixture now builds the installed source dependencies instead of serving the vendor's stale prebuilt bundle. It checks the runtime versions and the actual generated PDF's jsPDF producer. The fixture releases its esbuild process after building its in-memory script, avoiding a Windows executable lock while the HTTP server remains open.

## Audit evidence and unresolved work

The [machine-readable snapshot](dependency-security-2026-10-15.json) records every changed package entry, the baseline, remaining root advisories, dependency paths and npm's suggested fixes. Counts are affected dependency packages, including propagated findings, rather than unique CVEs.

| Severity | Before | After |
| -------- | -----: | ----: |
| Critical |      3 |     0 |
| High     |     33 |    23 |
| Moderate |     18 |    17 |
| Low      |      1 |     0 |
| Total    |     55 |    40 |

`npm audit --omit=dev` also includes Expo/Metro tooling because Expo is a production dependency. That classification does not establish browser reachability. The remaining 40 findings originate in seven packages:

| Root package           | Installed / constraint                      | Reachability and follow-up                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `decode-uri-component` | 0.2.2; query-string 7.1.3 requires `^0.2.2` | **Browser navigation dependency.** Malformed external URL/query input can cause CPU exhaustion. Treat as potentially reachable; prioritize a tested navigation/framework update. The [maintainer recommends 0.5.0](https://github.com/SamVerschueren/decode-uri-component/security/advisories/GHSA-vcc3-ghjq-m6fr), outside the current range. No claim of mitigation or non-reachability. |
| `braces`               | 3.0.3; micromatch requires `^3.0.3`         | Metro/Jest/build file matching; deeply nested untrusted patterns can exhaust the stack. No patched compatible version was resolved. Track the upstream fix in the framework/tooling package.                                                                                                                                                                                               |
| `image-size`           | 1.2.1; Metro requires `^1.0.2`              | Build-time asset parsing; malicious JXL/HEIF/ICNS files can loop. Patched 2.x is outside Metro's current range. Do not feed untrusted assets into the build; update with Metro compatibility checks.                                                                                                                                                                                       |
| `node-forge`           | 1.4.0; Expo CLI/signing-certificate helpers | One RSA verification advisory still affects the latest published 1.4.0. This is Expo tooling, separate from LCR's browser sign-on-glass. Track an upstream patch; do not claim the minor upgrade eliminates every Forge issue.                                                                                                                                                             |
| `postcss`              | 8.4.49; Expo Metro config pins `~8.4.32`    | Build CSS/source-map handling. The patched 8.5 line is outside the parent's range. Assess with the next Expo/Metro update, including untrusted stylesheet/source-map handling.                                                                                                                                                                                                             |
| `sprintf-js`           | 1.0.3; argparse requires `~1.0.2`           | NYC/Istanbul/Jest configuration tools. Unbounded precision specifiers can exhaust resources. Updating requires changing the parent constraint/toolchain.                                                                                                                                                                                                                                   |
| `uuid`                 | 7.0.3; xcode requires `^7.0.3`              | Native Xcode project tooling; advisory concerns supplied buffers in v3/v5/v6. Not the app's browser UUID generator. Patched 11.1.1 is outside the current range.                                                                                                                                                                                                                           |

These classifications trace dependency parents and the app's PDF call path; they are not a whole-application exploitability proof. npm suggested major framework changes and, for some paths, an older Expo release. No forced audit fix, framework upgrade or downgrade was applied. The framework/navigation follow-up remains open; this PR does not make the entire dependency tree audit-clean.

## Verification

- Final `npm ci --no-audit --no-fund` passed. A previous attempt failed because the running browser fixture held esbuild's Windows executable; after stopping it, the clean install succeeded. Existing npm lifecycle-script notices and the ESLint support warning remain.
- `npm run typecheck` passed; full lint passed with **0 errors and the same 37 existing warnings**. Changed files pass lint and Prettier checks.
- **445** unit/transport tests passed, plus the real PDF dependency-graph regression check. `npm run test:pdf-runtime` passed, including compilation of the 11 real service/template modules in the browser fixture.
- `npm run build` passed. The emitted Metro web assets contain jsPDF 4.2.1 and DOMPurify 3.4.17 and do not contain the old jsPDF 4.1.0 / DOMPurify 3.3.1 vendor identifiers.
- EN/es-MX parity passed: **384 keys** per language.
- In-app Chromium browser: **16/16 checks at 1280×720 desktop and 16/16 at 390×844 mobile viewport**. Both languages generate nonblank two-page PDFs, contain the synthetic navy signature, reject malformed signatures before DOM/storage side effects, escape hostile text, clean up the temporary DOM after success/failure and request no unexpected resources.
- Desktop and mobile produced matching evidence: English **843,448 bytes**, Spanish **918,532 bytes**; both raster canvases **1600×3178**. The generated PDFs identify jsPDF 4.2.1. All four downloaded PDF pages were rendered and visually inspected: bilingual text, dates and signature remain legible. Existing edge-to-edge formatting and text continuation across a page boundary are retained; no pagination redesign is included.

The screenshots and browser reports below record the actual test results. Synthetic Storage uploads are stubbed; database calls are prohibited in this PDF fixture. This is PDF/browser compatibility verification, not another hosted lease-signing walkthrough. Mobile viewport testing does not establish Safari/iOS or physical Android compatibility. No hosted Supabase settings, data, migrations, Edge Functions or Vercel environment variables were changed.

![Desktop PDF verification](images/step10-pdf-desktop.jpg)

![Mobile PDF verification](images/step10-pdf-mobile.jpg)

Browser results: [desktop](step10-pdf-desktop.json), [mobile](step10-pdf-mobile.json).

To reproduce, run `npm ci`, `npm test`, `npm run test:pdf-runtime`, then `node scripts/test-lease-template-browser.mjs`. Open `http://127.0.0.1:8765` and click **Run render and PDF checks**, first at desktop size and again after reloading at a mobile viewport. Storage remains stubbed and no account credentials are needed.
