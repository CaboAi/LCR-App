# LCR design exploration handoff

## Outcome and recommendation

The interactive preview uses the [Los Cabos Rental marketing lockup](https://github.com/CaboAi/lcr-marketing-site/blob/main/images/brand/lcr-lockup.svg) for all three directions. The saved screenshots show an earlier version of the preview.

The [interactive exploration](index.html) compares Coastal refined, Modern neutral and Editorial property across discovery, property details and the landlord dashboard. Switch direction, screen, language and preview width using the controls. The sample image is AI-generated, is reused for illustration, and is not an actual listing. This is an offline HTML/CSS/JS concept; its controls do not connect to LCR. It does not itself use Astryx. Desktop screenshots are illustrative captures made before the final narrow-screen adjustments.

Recommend Coastal refined for review: it retains a recognizable Cabo character while making the interface calmer and clearer. Use Modern neutral's disciplined treatment for dense dashboards and Editorial property's larger imagery selectively. The owner has not yet chosen a direction; this recommendation is not a production design decision. See [design notes](DESIGN-NOTES.md) for the three palettes, typography, spacing, navigation and tradeoffs.

## Phased implementation after direction selection

1. **Integration foundation:** On current main, confirm the Astryx fixture findings against the actual app. Pin compatible package versions only in a bounded implementation package. Establish the selected color/type/spacing tokens, accessible component conventions and a web-specific integration boundary without changing backend behavior. Verify the Expo web export, actual browser rendering and interactions before migrating screens.
2. **Navigation and shared primitives:** Adapt the web shell, role-specific navigation, buttons, fields, badges, dialogs and empty/loading/error patterns in one reviewable package. Preserve existing routing, language behavior, permissions and accessibility semantics. Keep backend contracts and service calls intact.
3. **Renter discovery:** Migrate listing discovery and property detail, coordinating with the existing discovery repair. Handle loading, populated, true empty, filtered empty and error/retry states; preserve filters, saving, in-app inquiry, currency, image fallback and role access. Do not present mock listings as real results.
4. **Role-based tools:** Migrate landlord/agent listing management, leads, messages, notifications, profiles and existing commission views in bounded packages. Commissions remain read-only records; contact details remain account-owner-only. Verify existing permissions and data visibility.
5. **Leases and account flows:** Migrate renter and landlord lease dashboards, signing presentation, signup, sign-in and recovery only after their underlying roadmap repairs are ready. Preserve renter-first signing, personal landlord countersignature, agent restrictions, document access and closed execution gates. Do not add payment collection.
6. **Release verification:** Walk the real web demo in English and Mexican Spanish on desktop and mobile browsers, including keyboard, focus, contrast, zoom, reduced motion, empty/error states, deep links and refresh. Rollout of hosted changes and release gates remains a separate decision.

Every phase is a separate focused branch/PR based on fresh main and reviewed against open changes. The Step 12 repair merged in PR #22 after this exploration started. A new feature or backend rollout is not implied by the visual exploration.

## Review and checks

- Independent source review identified and prompted fixes for matching listing details, focus management, Spanish transactional language, localized accessibility labels, nested landmarks, gallery alt text and small-text contrast.
- `node --check app.js` and `node verify.cjs` passed. The smoke test renders all 18 direction/screen/language combinations and verifies sample listing identity; it does not substitute for browser testing.
- Chromium inspection of an inlined equivalent of this prototype, with a neutral placeholder image substituted for the photo, exercised 144 combinations of direction, screen, language, preview setting and viewport width (320, 375, 768 and 1440 CSS px). Neither document nor embedded canvas showed horizontal overflow. An Enter key activated a direction control; listing-to-detail focus and back-to-list focus were checked for one listing. These checks do not establish full accessibility, Safari behavior or physical-device compatibility.
- The design comparison is illustrative; production implementation must independently verify all real controls, long translations, contrast, keyboard and screen-reader behavior, and content states.

## Astryx compatibility spike

The separate [Astryx fixture and reproducibility record](astryx-spike/README.md) passed a production Expo web export with Astryx 0.7.14 and LCR's Expo/React versions. Chrome rendered the neutral theme, accepted accented text, moved keyboard focus from input to button, and activated the button with Space. This is promising evidence for web adoption, not proof of full-app integration, accessibility or production performance. Astryx's global reset and CSS cascade remain to be checked against real LCR screens before adopting it in production.
