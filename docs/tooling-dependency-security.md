# Tooling dependency security follow-up

Reviewed October 16, 2026 (America/Chihuahua; registry checks continued October 17 UTC).
This follow-up starts from `8552cfb` on `fix/tooling-dependency-security`.
The Expo SDK 58 upgrade remains in open [PR #12](https://github.com/CaboAi/LCR-App/pull/12).

## Scope and audit result

The SDK 58 baseline audit records 27 affected packages: 20 high and 7 moderate.
These totals include dependent packages affected by a transitive advisory, rather than
27 independent vulnerabilities. See `expo-sdk-58-audit-2026-10-16.json`.

- After-change audit: **20 high, zero moderate, zero critical** affected packages,
  down from 27 total. The UUID advisory and its seven propagated package findings
  are absent. Two underlying advisory packages remain: braces and node-forge.
  See [the before/after snapshot](tooling-dependency-audit-2026-10-16.json).
- Clean `npm ci --prefer-offline` passes with normal peer resolution enabled.
- Expo Doctor: **20/20 checks pass**, no ignored checks.
- Typecheck, **445 existing unit tests**, real PDF dependency-graph check,
  **13 Router assertions**, and **four new Xcode/UUID tests** pass.
- Lint: **zero errors and the same 78 documented warnings** from PR #12.
  EN/es-MX parity remains **384 keys per language**.
- Normal production web export passes; all **26 exported HTML/CSS/JavaScript
  files are byte-identical** to the PR #12 baseline. Application code, data
  services and the browser walkthrough are unchanged.
- Independent agent review found no critical or important issues. Its minor
  correction to the braces reproduction wording was applied. Formatting and
  whitespace checks pass.

## Scoped UUID override

The follow-up scopes `uuid@11.1.1` to `xcode@3.0.1` instead of replacing UUID across
the entire dependency graph. The [UUID advisory](https://github.com/advisories/GHSA-w5hq-g745-h8pq)
affects versions below 11.1.1 and concerns buffer bounds in v3, v5, and v6.

This is an intentional compatibility override **outside xcode's declared `^7.0.3`
range**. Installed xcode uses CommonJS `require('uuid')` and calls only `uuid.v4()`
without arguments to produce project identifiers; it removes hyphens, truncates to
24 characters, and uppercases the result. That call does not exercise the advisory's
affected buffer APIs. UUID 11 retains a CommonJS entry and the v4 API; UUID 12's
removal of CommonJS makes it unsuitable as an automatic replacement here.

Sources: [xcode package declaration](https://github.com/apache/cordova-node-xcode/blob/3.0.1/package.json),
[xcode identifier generation](https://github.com/apache/cordova-node-xcode/blob/3.0.1/lib/pbxProject.js),
[UUID 11.1.1 manifest](https://registry.npmjs.org/uuid/11.1.1),
[UUID release history](https://github.com/uuidjs/uuid/releases).

Bounded consumer checks must cover CommonJS loading, identifier generation, and
project parsing/writing. They cannot establish native build compatibility: native
iOS/Android builds remain untested. Remove the override when an official xcode
release adopts a patched compatible UUID dependency and passes the same checks.

`npm run test:xcode` resolves UUID from xcode's own module location. It exercises
1,000 generated identifiers, real xcode project parsing/group mutation/writing/
reparsing, and Expo's `addFileToGroupAndLink` consumer. Three additional tests
check v3/v5/v6 reject short buffers, negative offsets and overruns without writing
to the output buffer. The unchanged UUID 7 baseline passed consumer compatibility
but failed the v3/v5 bounds assertions; UUID 11.1.1 passes all four tests. Fixture
cleanup verifies the generated temporary path before recursive removal. These
checks run as part of `npm test` and use no hosted service or real native project.

## Braces remains blocked upstream

[GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) affects braces
through 3.0.3. Registry checks found braces 3.0.3, micromatch 4.0.8, and Metro 0.87.1
as the latest published versions; no published braces fix was available.
Sources: [braces registry](https://registry.npmjs.org/braces),
[micromatch registry](https://registry.npmjs.org/micromatch),
[Metro registry](https://registry.npmjs.org/metro).

The installed Metro consumer uses `micromatch.some`, which follows the picomatch
matching path. A separate bounded direct braces check with one 9,001-character
pattern containing 4,500 nested brace pairs produced `RangeError`, confirming the
vulnerable recursive walker remains present. No
application import was identified. The narrower observed Metro path does not prove
that every tooling consumer is safe. Retain the advisory as an upstream blocker;
do not represent an unchanged or unpublished package as a fixed release.

## Node-forge remains blocked upstream

[GHSA-86w9-cpqp-85rv](https://github.com/advisories/GHSA-86w9-cpqp-85rv) affects
node-forge through 1.4.0 and lists no patched version. Official registry checks
confirmed [node-forge 1.4.0](https://registry.npmjs.org/node-forge),
[@expo/cli 58.1.11](https://registry.npmjs.org/@expo%2fcli), and
[@expo/code-signing-certificates 0.0.7](https://registry.npmjs.org/@expo%2fcode-signing-certificates)
remain latest. Both Expo consumers require `^1.4.0`; the installed copy is deduplicated.
[Upstream PR #1152](https://github.com/digitalbazaar/forge/pull/1152) remains unmerged.

Expo's helper calls certificate, RSA signature, and CSR verification APIs. The CLI
uses it for development manifest signing; the separate iOS path parses local
keychain certificates. Current app configuration has neither EAS project ID nor
update code-signing configuration, and no application/browser import was identified.
This is observed development/build tooling exposure, not proof of universal
unreachability. Since Expo is a production dependency, omitting dev dependencies
does not necessarily remove this audit finding.

Disposable in-memory API checks exercised CommonJS loading, key/certificate/CSR
PEM roundtrips, certificate validation, and SHA-256 signing. A malformed nested
DigestAlgorithm was accepted by 1.4.0, reproducing the parser defect. Retain this
blocker until an official release rejects that case and preserves the consumers'
CommonJS and signing APIs. No unpublished fork or vendor patch is included.
