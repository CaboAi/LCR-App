# Los Cabos Long-Term Rental Marketplace (LCR)

A premium, role-based marketplace designed specifically for long-term rentals in Los Cabos, Mexico. This platform connects Renters, Landlords, and Agents with a streamlined flow for property discovery, verification, and digital leasing.

---

## Scope

LCR connects renters, landlords and agents through listings, inquiries, messaging and lease signing. The renter signs first, then the landlord personally countersigns; the lease becomes active after both signatures. Agents can prepare and track leases but cannot sign for the landlord. Commission tracking is a read-only record of external agreements.

Deposit and rent are arranged directly with the landlord or agent. LCR does not process payments. Subscription billing is outside this implementation.

## Development

The app uses Expo SDK 55, React Native, TypeScript and Supabase Auth, PostgreSQL and private Storage. Sign-on-glass uses react-signature-canvas and html2pdf.js. Current templates remain demonstration drafts; the existing signing/execution release gates remain closed by default.

Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in local environment configuration and Vercel Production/Preview settings.

Use a Node.js version supported by SDK 55 (`^20.19.4`, `^22.13.0`, `^24.3.0` or `^25.0.0`). Native development builds must be rebuilt after this SDK upgrade; iOS builds require Xcode 26. See the [framework upgrade verification](docs/expo-sdk-55-upgrade.md) for tested platforms and remaining dependency findings.

```sh
npm install
npx expo start --web
npm run typecheck
npm run lint
npm test
npm run test:lifecycle
npm run test:privacy
npm run i18n:check
npm run build
```

The lifecycle suite runs PostgreSQL locally in WASM and never connects to Supabase. See [the removal audit and rollout](docs/remove-payments.md) for unapplied migrations, operator commands and verification limits.

See [profile/contact privacy](docs/profile-contact-privacy.md) for the owner-only account split, its unapplied migration, local checks and coordinated rollout requirements. Inquiries and leases use in-app chat; contacts stay private to their account owner.
