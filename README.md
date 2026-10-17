# Los Cabos Long-Term Rental Marketplace (LCR)

A premium, role-based marketplace designed specifically for long-term rentals in Los Cabos, Mexico. This platform connects Renters, Landlords, and Agents with a streamlined flow for property discovery, verification, and digital leasing.

---

## Scope

LCR connects renters, landlords and agents through listings, inquiries, messaging and lease signing. The renter signs first, then the landlord personally countersigns; the lease becomes active after both signatures. Agents can prepare and track leases but cannot sign for the landlord. Commission tracking is a read-only record of external agreements.

Deposit and rent are arranged directly with the landlord or agent. LCR does not process payments. Subscription billing is outside this implementation.

## Development

The app uses Expo SDK 58, React Native, TypeScript and Supabase Auth, PostgreSQL and private Storage. Sign-on-glass uses react-signature-canvas and html2pdf.js. Current templates remain demonstration drafts; the existing signing/execution release gates remain closed by default.

Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in local environment configuration and Vercel Production/Preview settings.

Use Node.js 24 for development and verification. Native clients must be rebuilt and tested separately after this SDK upgrade. See the [framework upgrade verification](docs/expo-sdk-58-upgrade.md) for tested platforms, native release requirements and remaining dependency findings.

See the [tooling security follow-up](docs/tooling-dependency-security.md) for the scoped UUID fix, its compatibility checks and the two remaining upstream advisory blockers.

See [checks and CI](docs/checks-and-ci.md) for separate frontend and Deno backend checks, the pinned backend runtime, and automated pull-request verification.

The [generated database type guide](docs/generated-database-types.md) records local schema provenance and the first typed cleanup/account backend boundary. Run `npm run types:check` to detect stale generated artifacts.

```sh
npm install
npx expo start --web
npm run typecheck
npm run lint
npm test
npm run test:migrations
npm run test:lifecycle
npm run test:privacy
npm run i18n:check
npm run build
```

The lifecycle suite runs PostgreSQL locally in WASM and never connects to Supabase. See [the removal audit and rollout](docs/remove-payments.md) for unapplied migrations, operator commands and verification limits.

The [migration replay guide](docs/migration-replay.md) describes local provider-model testing, disabled automatic seeding and the historical corrections. Hosted push/setup shortcuts are disabled: the hosted ledger requires separate catalog review and a forward-only rollout. The local replay test makes no hosted connection and does not establish provider extension or HTTP behavior.

See [profile/contact privacy](docs/profile-contact-privacy.md) for the owner-only account split, its unapplied migration, local checks and coordinated rollout requirements. Inquiries and leases use in-app chat; contacts stay private to their account owner.
