# i18n Conventions — LCR App

This document defines how translation keys are named and structured. Read it before
adding or extracting any user-facing string. The locale files live in
`src/i18n/locales/{en,es}.json` and are loaded as a single `translation` bundle.

## Languages

- **`en.json`** — English (source of truth for new keys).
- **`es.json`** — **Mexican Spanish** (es-MX). Use vocabulary, formality, and idiom
  appropriate for Los Cabos / Baja California Sur, not Castilian or generic LatAm Spanish.
  Example: prefer "Rentar" over "Alquilar"; use "usted" register for transactional copy.

## Namespace structure

Strings are grouped by **feature**, not by screen, so a string shared across screens
has one home. Current namespaces:

| Namespace       | Scope                                                                  |
| --------------- | ---------------------------------------------------------------------- |
| `common`        | App-wide, reused everywhere (Sign Out, language names, generic badges) |
| `auth`          | Sign in / sign up / password reset                                     |
| `listing`       | Property feed, detail, create/edit, display labels (price, bed, bath)  |
| `lease`         | Lease dashboards, signing flow                                         |
| `commission`    | Expected commission records                                            |
| `leads`         | Lead pipeline / inbox                                                  |
| `search`        | Search screen + filters                                                |
| `profile`       | Profile view/edit, settings                                            |
| `notifications` | Notification center + notification copy                                |
| `chat`          | Messaging UI and contact actions                                       |
| `review`        | Ratings & reviews                                                      |
| `errors`        | Shared error/fallback messages surfaced to users                       |

`_examples` holds the three worked examples below — it is **not** shipped UI copy. Do
not reference `_examples.*` from components.

## Rules

### 1. Keys describe ROLE, not VALUE

The key names what the string _is for_, so it survives a copy change.

```
✅ listing.expressInterestButton
❌ listing.imInterested          // breaks the moment the wording changes
✅ commission.navTitle
❌ commission.comisiones             // never name a key after its translated value
```

### 2. Interpolation uses `{{var}}` — never concatenate sentence fragments

Word order differs between English and Spanish, so a sentence must be one key with
named placeholders. Never build a sentence by joining `t()` calls or string `+`.

```
✅ t('notifications.types.lease_sent.body', { propertyName })
   en: "A lease for {{propertyName}} is ready."
   es: "Un contrato para {{propertyName}} está listo."

❌ t('lease.prefix') + propertyName + t('lease.suffix')
```

### 3. Plurals use react-i18next `_one` / `_other` suffixes

Do not hand-roll count logic. Define `_one` and `_other` variants and pass `{ count }`.
i18next selects the right form via `Intl.PluralRules` (no `compatibilityJSON` override is set,
so the modern v4 plural format is active).

```
en: "_examples.propertyCount_one":  "{{count}} property"
    "_examples.propertyCount_other": "{{count}} properties"
es: "_examples.propertyCount_one":  "{{count}} propiedad"
    "_examples.propertyCount_other": "{{count}} propiedades"

usage: t('_examples.propertyCount', { count: n })
```

## Worked examples (live in both locale files under `_examples`)

| Type         | Key                             | Usage                                          |
| ------------ | ------------------------------- | ---------------------------------------------- |
| Plain        | `_examples.plainGreeting`       | `t('_examples.plainGreeting')`                 |
| Interpolated | `_examples.interpolatedWelcome` | `t('_examples.interpolatedWelcome', { name })` |
| Pluralized   | `_examples.propertyCount`       | `t('_examples.propertyCount', { count })`      |

## Parity check

`en.json` and `es.json` must always have the **identical leaf-key set**. Run:

```bash
npm run i18n:check
```

It flattens both files to dot-paths and fails (exit 1) if either side has a key the
other lacks. Wire it into CI (e.g. a step before tests). Note: en/es share the same
plural categories (`one`/`other`), so strict set-equality is correct here; if a locale
with different plural rules is ever added, relax the check for that locale's plural keys.
