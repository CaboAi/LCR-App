# Los Cabos Long-Term Rental Marketplace (LCR)

A premium, role-based marketplace designed specifically for long-term rentals in Los Cabos, Mexico. This platform connects Renters, Landlords, and Agents with a streamlined flow for property discovery, verification, and digital leasing.

---

## 🚀 Tech Stack

- **Frontend**: [React Native](https://reactnative.dev/) with [Expo](https://expo.dev/) (Cross-platform Web & Mobile)
- **Routing**: [expo-router](https://docs.expo.dev/router/introduction/) (file-based, role-aware navigation)
- **Backend & Auth**: [Supabase](https://supabase.com/) (PostgreSQL, Real-time, Authentication, Storage, Edge Functions)
- **Payments**: [Stripe](https://stripe.com/) (deposit collection — live in test mode; see note below)
- **E-Signatures**: In-app sign-on-glass capture + client-side PDF generation (`react-signature-canvas` + `html2pdf.js`). DocuSign is **not** integrated — `lease-execution` currently generates a mock envelope ID.
- **Styling**: Native StyleSheet with modern design tokens (Poppins, terracotta palette)

---

## 🛠️ Features

- **Role-Based Access**: Specialized tab sets and dashboards for Renters, Landlords, and Agents, with auth-guarded routes.
- **Auth**: Email sign-up/in, role selection, password reset, and avatar-enabled profile editing ("Cabo ID").
- **Property Management**: Create (3-step, compressed photo upload), edit, and a My Listings management screen.
- **Search & Browse**: Property feed, dedicated search, price/bed/move-in-date filters, sort controls, and a saved/wishlist with heart toggle.
- **Leads Pipeline**: Express Interest → Contacted → Viewing → Lease Sent.
- **Real-Time Chat**: In-app messaging via Supabase Realtime.
- **Leases**: Landlord/renter lease dashboards plus an in-app sign-on-glass signature flow with PDF generation.
- **Payments**: Stripe deposit collection (PaymentIntent via Edge Functions). _Test mode; deposit-only — see Roadmap._
- **Ratings & Reviews**: Property and renter ratings.
- **Commissions**: Agent earnings dashboard with chart.
- **Notifications**: In-app notification center with unread bell badge, real-time.
- **Demo Mode**: Built-in authentication bypass with mock data for rapid visual testing.
- **Baja-Tech UI**: A clean, responsive design optimized for both desktop and mobile views.

---

## ⚙️ Environment Setup

To run this project locally, you will need to set up your environment variables.

1. Create a `.env` file in the root directory.
2. Add the following Supabase credentials (found in your Supabase Project Settings):

```bash
EXPO_PUBLIC_SUPABASE_URL=YOUR_SUPABASE_PROJECT_URL
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

3. **Stripe** is integrated for deposit payments (test mode). The Supabase Edge Functions
   (`create-payment-intent`, `confirm-payment`) require Stripe keys configured as Supabase
   function secrets, and the client needs the publishable key:
```bash
EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
# Set server-side as a Supabase secret (not in client env):
#   supabase secrets set STRIPE_SECRET_KEY=sk_test_...
```
> Note: Stripe Connect, payouts to landlords/agents, and recurring rent are **not** built.
> A cross-border-payout-to-Mexico blocker must be resolved first — see `Stripe-Integration-Analysis.md`.

---

## 📜 Project Logic & Roadmap

This project follows the **PRD Version 1.0** specifications for core marketplace logic.
For a full, current status breakdown see **`HANDOFF.md`** (the source of truth as of 2026-06-15).
`CURRENT_STATUS.md` is outdated — do not rely on its scorecard.

- **Phase 1 — Database Schema & Security Policies**: ✅ Completed (28 migrations, RLS)
- **Phase 2 — Authentication & Role Management**: ✅ Completed (email auth, roles, password reset, route guards)
- **Phase 3 — Property Management & Digital Signing**: ✅ Core complete (create/edit/manage listings, leads, chat, ratings, in-app sign-on-glass + PDF). ⚠️ E-sign uses a mock DocuSign envelope; no real provider integrated.
- **Phase 4 — Payments & Automated Rent Collection**: 🟡 Partial. Stripe deposit collection works (test mode, platform-collected). **Not built:** Stripe Connect onboarding/KYC, payouts to landlords/agents, recurring rent, tax compliance (CFDI/1099). Blocked on a Stripe cross-border-payout-to-Mexico decision — see `Stripe-Integration-Analysis.md`.

### Known gaps / not yet started
- Full ES translation (i18n wired, but most strings hardcoded English)
- Push notifications (in-app only today)
- Phone-number auth (email only)
- Map / geolocation / radius search
- Automated test suite (`npm test` is a placeholder)

---

## ☁️ Vercel Deployment

### Environment Variables (Production & Preview)

Configure environment variables in the [Vercel Dashboard](https://vercel.com/dashboard) (Project Settings → Environment Variables):

| Variable | Production (main) | Preview (staging) |
|----------|-------------------|-------------------|
| `EXPO_PUBLIC_SUPABASE_URL` | Main Supabase project URL | Staging Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Main Supabase anon key | Staging Supabase anon key |

- **Production** — Used for deployments from `main`. Map to your primary Supabase project.
- **Preview** — Used for deployments from feature branches. Map to your secondary Staging Supabase project.

Add each variable and scope it to **Production** or **Preview** (or both) as appropriate.

### Syncing Environment Variables Locally

Use `vercel env pull` to sync the correct keys into `.env.local` based on which environment you need:

```bash
# Link the project first (one-time)
vercel link

# Pull Production keys (main Supabase) — use when on main or testing production
vercel env pull .env.local --environment=production

# Pull Preview keys (Staging Supabase) — use when on feature branches or testing staging
vercel env pull .env.local --environment=preview
```

**Branch-based workflow:**
- Working on `main` → `vercel env pull .env.local --environment=production` (or `npm run vercel:env:production`)
- Working on a feature branch → `vercel env pull .env.local --environment=preview` (or `npm run vercel:env:preview`)

Expo loads `.env.local` in addition to `.env`; the pulled file overrides values for local development.

---

## 📦 Getting Started

```bash
# Install dependencies
npm install

# Start the development server (Web)
npx expo start --web
```

---

## 🛡️ License
Private - Proprietary and confidential. Developed for the Los Cabos Rental Marketplace MVP.
