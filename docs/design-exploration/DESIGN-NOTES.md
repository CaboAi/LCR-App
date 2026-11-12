# LCR visual exploration

Open `index.html` in a modern browser. Choose a direction, screen and desktop or mobile preview; the ES/EN toggle changes the example content. This is an offline visual prototype: it contains sample listings and no connected application actions. The locally generated architectural illustration is reused as placeholder imagery; it does not depict a real listing.

The prototype explores visual direction using plain HTML/CSS/JS; it does not use or prove compatibility with Astryx components. Integration must be evaluated independently.

| | Coastal refined | Modern neutral | Editorial property |
|---|---|---|---|
| Character | Warm, welcoming, familiar | Quiet, functional, structured | Expressive, property-led |
| Colors | Warm white `#FAF8F4`; sand `#F1EBE2`; terracotta `#A8432B`; ink `#302D27` | Cloud `#F5F6F4`; sage `#E9EEEB`; forest `#375B50`; ink `#202A27` | Parchment `#F4F0E8`; stone `#E8E0D1`; olive `#303E32`; ink `#282820` |
| Typography | System sans for controls; Georgia serif headings | System sans throughout | Georgia serif display and system sans for controls |
| Shape and spacing | Eight-pixel base; 8–12 px rounded corners; open composition | Eight-pixel base; 4–6 px corners; even grid | Eight-pixel base; square corners; asymmetric hierarchy |
| Navigation and imagery | Discreet role-aware navigation, natural warm imagery | Crisp functional navigation, understated natural imagery | Quiet navigation, larger architectural imagery |
| Tradeoff | Familiar and broadly approachable, but less dramatically different from the existing brand | Strongest clarity and density, but less distinctive as a coastal rental brand | Most distinctive and image-led, but needs restraint in dense tools and data entry |

**Recommendation:** Coastal refined is the strongest base to carry forward, borrowing Modern neutral's clarity in dashboards and using Editorial property's generous image treatment selectively. This is a recommendation for review, not a production design decision.

Review should assess the final selected tokens for 4.5:1 text contrast, responsive navigation, keyboard focus, longer Spanish strings, touch targets, reduced motion and photo availability with actual Astryx components. The role and workflow content here is illustrative; production behavior must continue to enforce owner-only contact details and renter-first, personal landlord countersignature. No payment collection or execution gate is represented.

`node verify.cjs` runs offline smoke checks on all direction/screen/language render combinations and sample listing identity. It does not validate visual rendering, browser compatibility, keyboard use, contrast, or accessibility.
