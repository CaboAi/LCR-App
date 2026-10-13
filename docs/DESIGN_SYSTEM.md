# LCR Design System

Canonical reference for the LCR app's visual system. **Build against this.** It
supersedes `DESIGN_LANGUAGE_PROPOSAL.md` (the original proposal, now folded in).

Direction: premium but approachable, photo-forward, warm Cabo coastal. Restrained
variance, spring-light motion, comfortable density. React Native / Expo only
(StyleSheet + Reanimated; runs on web via react-native-web).

Source of truth in code: **`src/theme/theme.ts`** (tokens) and **`src/ui/`** (primitives).

---

## 1. Tokens — `src/theme/theme.ts`

### Color

All colors live on `COLORS`. Legacy flat keys (`COLORS.text` / `muted` /
`background` / `cardBackground` / `secondary` / `accent`) are **retired** —
the app is grep-clean of them. The only legacy key still in use is **`COLORS.white`**
(canonical; white is white). Use the semantic tokens below for everything else.

#### Neutrals — one warm "stone" ramp

| token        | hex       | use                                                    |
| ------------ | --------- | ------------------------------------------------------ |
| `page`       | `#FAF8F5` | app/page background (photos lead on warm-white)        |
| `surface`    | `#FFFFFF` | cards, sheets, inputs, headers                         |
| `surfaceAlt` | `#F4EFE8` | subtle fills, pressed rows, skeletons, icon chips      |
| `border`     | `#E7DFD4` | hairlines, dividers, input borders                     |
| `sand`       | `#E5DCCD` | accent surface only (section bands, e.g. detail stats) |
| `sandDeep`   | `#D5B58F` | decorative (avatar gradient end)                       |
| `inkStrong`  | `#2B2521` | headings / primary text                                |
| `ink`        | `#5A534E` | body / secondary text                                  |
| `inkMuted`   | `#998E83` | captions, icons, placeholders                          |
| `white`      | `#FFFFFF` | text/icons on dark or colored surfaces                 |

#### Brand / action — single accent

| token            | hex       | use                                                                            |
| ---------------- | --------- | ------------------------------------------------------------------------------ |
| `primary`        | `#C8543B` | buttons, active states, brand moments                                          |
| `primaryPressed` | `#A8401F` | pressed state **and** any surface carrying body-size white text (see Contrast) |
| `primaryTint`    | `#F7E7E1` | selected chip bg, primary badge bg                                             |

#### Trust — coastal teal, sparing

| token       | hex       | use                                   |
| ----------- | --------- | ------------------------------------- |
| `trust`     | `#2E6E6A` | verified, links, info, unread markers |
| `trustTint` | `#E3EDEC` | trust badge bg, unread-row tint       |

#### Semantic status

| token     | hex       | tint                  |
| --------- | --------- | --------------------- |
| `success` | `#3F7D58` | `successTint #E7F1EA` |
| `warning` | `#B8852A` | `warningTint #F7EEDB` |
| `error`   | `#C0392B` | `errorTint #FBE9E6`   |

#### Celebration — ONLY in `CaboCelebration`

| token             | hex       | use                                                  |
| ----------------- | --------- | ---------------------------------------------------- |
| `celebration`     | `#E37A81` | sunset gradient + confetti in the payoff screen only |
| `celebrationTint` | `#FBE9EB` | reserved                                             |

#### Badge tones — `TONES` (fg contrast-checked ≥4.5:1 on its tint bg)

| tone      | bg        | fg        |
| --------- | --------- | --------- |
| `neutral` | `#F4EFE8` | `#5A534E` |
| `primary` | `#F7E7E1` | `#A8401F` |
| `trust`   | `#E3EDEC` | `#235754` |
| `success` | `#E7F1EA` | `#2E6B46` |
| `warning` | `#F7EEDB` | `#8A6416` |
| `error`   | `#FBE9E6` | `#A82E22` |

### Spacing — `SPACING` (4-pt base)

`xs 4` · `sm 8` · `md 16` · `lg 24` · `xl 32` · `xxl 48`

### Radius — `RADII`

`sm 8` · `md 12` · `lg 16` · `xl 20` · `full 999`

### Type — `TYPE` (Poppins; 11px floor; sentence case, no ALL-CAPS)

| token        | size / line-height | weight   | notes                                               |
| ------------ | ------------------ | -------- | --------------------------------------------------- |
| `display`    | 30 / 36            | Bold     | letter-spacing −0.5 — hero figures, screen heroes   |
| `h1`         | 24 / 30            | Bold     | −0.3 — screen titles                                |
| `h2`         | 20 / 26            | SemiBold | section headers, card price                         |
| `h3`         | 17 / 23            | SemiBold | card title, address, row title                      |
| `bodyLg`     | 16 / 24            | Regular  | inputs, reading copy                                |
| `body`       | 15 / 22            | Regular  | default body                                        |
| `bodyMedium` | 14 / 20            | Medium   | list secondary, detail rows                         |
| `caption`    | 13 / 18            | Regular  | meta, helper text                                   |
| `label`      | 12 / 16            | SemiBold | letter-spacing 0.3 — badges, field labels, eyebrows |
| `micro`      | 11 / 14            | Medium   | smallest allowed (timestamps, counts)               |

**`NUMERIC`** = `{ fontVariant: ['tabular-nums'] }` — spread into any money/stat/date Text so columns align.

### Elevation — `ELEVATION` (warm-tinted, single top-down light; shadowColor `#3A2E25`)

| token | offset | opacity | radius | android elev | use                               |
| ----- | ------ | ------- | ------ | ------------ | --------------------------------- |
| `e1`  | 0,1    | .06     | 3      | 1            | inputs, chips, list rows          |
| `e2`  | 0,2    | .08     | 8      | 3            | cards (default)                   |
| `e3`  | 0,8    | .12     | 16     | 8            | sheets, modals, hero/profile card |

### Motion — `MOTION` (Reanimated, restrained)

| key          | value                                 | use                                |
| ------------ | ------------------------------------- | ---------------------------------- |
| `pressScale` | 0.97                                  | press feedback on Button/Card/Chip |
| `spring`     | damping 18 · stiffness 220 · mass 0.6 | press springs                      |
| `timing`     | 180ms                                 | generic                            |
| `staggerMs`  | 40                                    | list-row entry stagger             |

---

## 2. Primitives — `src/ui/`

Import from the barrel: `import { Button, Card, StatusBadge } from '../ui'`.

**Contract:** primitives receive **already-translated** strings (callers pass
`t(...)`). The one exception is `StatusBadge`, which localizes internally via the
status helpers. No primitive hardcodes copy. All are full-width / text-wrapping by
default (Spanish-safe), min tap height 48.

| primitive                  | purpose                       | key props                                                                                                                                                        |
| -------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                   | all CTAs                      | `label`, `onPress`, `variant: primary\|secondary\|ghost\|destructive`, `size: md\|sm`, `loading`, `disabled`, `icon`, `fullWidth=true`, `style`                  |
| `Card`                     | surface container             | `children`, `onPress?` (→ press-scale + pressable), `padded=true`, `elevation: e1\|e2\|e3 (=e2)`, `style`                                                        |
| `Input`                    | labeled text field            | `label?`, `helper?`, `error?`, `containerStyle?` + all `TextInputProps`. Focus ring (border→`primary`); on `error` border+text → `error`. `multiline` supported. |
| `Badge`                    | static semantic pill          | `label`, `tone: neutral\|primary\|trust\|success\|warning\|error (=neutral)`, `icon?`                                                                            |
| `StatusBadge`              | status enum → colored Badge   | `domain: lead\|lease\|property\|commission`, `value`. LABEL from the helper; COLOR additive via the map (below).                                                 |
| `Chip`                     | selectable filter/sort/option | `label`, `selected?`, `onPress?`, `icon?` — press-scale; selected = `primaryTint` bg + `primary` text                                                            |
| `VerifiedTag`              | teal verified pill            | `label`, `icon?` (default Lucide `ShieldCheck`)                                                                                                                  |
| `TrustRow`                 | row of trust signals          | `signals: { icon, label }[]`                                                                                                                                     |
| `EmptyState`               | composed empty view           | `title`, `description?`, `icon?`, `action?` (e.g. a `Button`)                                                                                                    |
| `Skeleton`                 | shaped loading placeholder    | `width`, `height`, `radius` — pulsing opacity loop                                                                                                               |
| `usePressScale(enabled)`   | press-scale hook              | returns `{ style, onPressIn, onPressOut }`                                                                                                                       |
| `staggeredEntering(index)` | list entry animation          | pass to a Reanimated `entering` prop                                                                                                                             |

### StatusBadge color map (additive over helper labels)

Meaning is consistent across all four enums: **success** = done/good · **warning**
= pending/attention · **neutral** = inert/historical · **trust** = positive
in-progress · **primary** = brand milestone · **error** = cancelled/failed.

| domain       | value → tone                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------ |
| `lead`       | Interested→trust · Contacted→neutral · Viewing Scheduled→warning · Lease Sent→primary                              |
| `lease`      | pending→warning · sent_for_signature→trust · active→success · signed→success · completed→neutral · cancelled→error |
| `property`   | active→success · rented→neutral · paused→warning                                                                   |
| `commission` | pending→warning · paid→success                                                                                     |

Unknown value → `neutral` tone + the helper's raw-value fallback.

---

## 3. Standing rules (the non-obvious ones)

1. **Accent is NOT pink.** The old `COLORS.accent` (pink) is retired. General
   accents use **`trust`** (teal) for trust/links/info or **`primary`** for actions.
2. **Celebration pink lives ONLY in `src/components/CaboCelebration.tsx`** — the
   `celebration` token is the sunset gradient + confetti for the "welcome home"
   payoff. Never use it as general UI.
3. **Status color is additive over helper-provided labels.** Always render status
   text through `getLeadStatusLabel` / `getLeaseStatusLabel` /
   `getPropertyStatusLabel` / `getCommissionStatusLabel` (canonical slug → i18n
   label). `StatusBadge` does this for you; color is layered on top, never a
   replacement. Stored values stay canonical slugs — never store display text.
4. **Money/stats/dates use `NUMERIC` tabular + the format util.** Amounts via
   `formatPrice`, dates/times via `formatDate`/`formatTime` (locale-aware, `es-MX`
   formatting follows UI language; currency follows the data). Spread `NUMERIC`
   into the Text style so figures align.
5. **Contrast — white on terracotta.** White text on `primary #C8543B` ≈ 4.27:1:
   passes AA only for **large/bold** text (≥14px bold or ≥18px), e.g. Button
   labels (17px bold). For **body-size** white text, use **`primaryPressed #A8401F`**
   (white ≈ **6.1:1**) — this is why the hero earnings cards (CommissionTracker,
   rental-income) and the sent chat bubble sit on `primaryPressed`. Establish
   label-vs-figure hierarchy with size/weight, **not** opacity (no `rgba` white
   reductions on colored cards — they sink under AA).
6. **Stars are `warning` amber** (`#B8852A`), not sand — feed, detail, ReviewSystem.
7. **The sign screen is an intentional exception.** `app/sign/[leaseId].tsx` keeps a
   deliberate legal-document aesthetic — `INK_BLUE`, `PARCHMENT`, `SEAL_RED`,
   dark signature pad — plus the rendered lease-template HTML (its own print CSS).
   Do not "tokenize" the document interior; only its surrounding chrome uses primitives.
8. **Spanish runs ~20–30% longer.** Never `numberOfLines`-clip translated labels
   (clamp is OK on proper nouns: addresses, names). Buttons/Chips/Badges wrap;
   selectors use `flexWrap`.

---

## 4. i18n integration

- **Every user-facing string goes through `t()`.** Primitives take translated
  strings from callers; `StatusBadge` localizes via the helpers.
- **Label helpers** (`src/constants/statusOptions.ts`, `propertyOptions.ts`) map
  canonical DB slugs → i18n keys. Use them; don't hardcode option lists or labels.
- **Format util** (`src/utils/format.ts`) — `formatPrice`/`formatCurrency`,
  `formatDate`, `formatTime`, `formatNumber`; locale resolved from active language
  (`en-US` / `es-MX`). Currency comes from the data, not the UI language.
- **Locales:** `src/i18n/locales/{en,es}.json`. `es.json` is Mexican Spanish per
  `src/i18n/GLOSSARY.md` and `CONVENTIONS.md` (keys named by ROLE, not value;
  `{{var}}` interpolation; `_one`/`_other` plurals).
- **Parity gate:** `npm run i18n:check` must stay balanced — currently **422 keys**
  in both locales. Adding UI copy means adding the key to both files.

---

## 5. Deferred / known

| item                                                                          | status                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Trust-verified layer** (`VerifiedTag`/`TrustRow` on listing/landlord cards) | Primitives exist; not wired into cards yet — needs new es-MX keys (verified, ID-verified, response-time, member-since). Deferred to keep the 422 count honest.                                                                                                                  |
| **Config-gate i18n leak** (`app/_layout.tsx`)                                 | 3 hardcoded English strings on the Supabase-unconfigured screen: `"Configuration Required"`, the `EXPO_PUBLIC_...` instruction, `"Try Demo Mode"`. Dev/misconfig surface; needs its own i18n pass.                                                                              |
| **tsc baseline**                                                              | Pre-existing, unrelated to design: Supabase generated-types resolving to `never` (services + screens with inline queries) + Deno edge functions globbed into tsc + one `SignatureCanvas` RefObject typing. The reskin added zero tsc errors; do not treat these as regressions. |
| **Profile holographic card**                                                  | The flip ID card uses translucent white over a terracotta→sand gradient; the sand end makes some white text low-contrast. Kept as an intentional aesthetic — revisit if a contrast pass is requested.                                                                           |
| **Amenities decoupling**                                                      | `CreateListing` amenities are still a free-text `AMENITIES_OPTIONS` array (not slugged through a helper like property types). Decoupling deferred pending a product decision; the control is styled (`Chip`) but the taxonomy is unchanged.                                     |

---

## 6. Quick start for a new screen

1. Background `page`; content on `Card` (`surface`).
2. Text: `inkStrong` headings, `ink` body, `inkMuted` captions — via `TYPE.*`.
3. Actions → `Button`; fields → `Input`; selectable → `Chip`; status → `StatusBadge`.
4. Money/dates → format util + `NUMERIC`.
5. Empty → `EmptyState`; loading → `Skeleton`.
6. Motion → `Card`/`Button` press-scale; lists → `staggeredEntering(index)`.
7. Every string → `t()`; add keys to both locales; run `npm run i18n:check`.
8. White on a terracotta surface at body size → use `primaryPressed`.
