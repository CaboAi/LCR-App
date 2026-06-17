// src/theme/theme.ts - LCR Design System
//
// Foundation token layer. Screens still import the legacy flat COLORS keys
// (primary/secondary/accent/background/text/muted/white/cardBackground); those
// are preserved here and remapped onto the new warm "stone" ramp so the system
// can go live without rewriting every screen. New code (src/ui/* primitives and
// future screen migrations) should prefer the semantic tokens: page/surface/
// ink*/trust/success/warning/error plus TYPE, RADII, ELEVATION, MOTION, TONES.
import type { TextStyle, ViewStyle } from 'react-native'

export const FONTS = {
  bold: 'Poppins-Bold',
  semiBold: 'Poppins-SemiBold',
  regular: 'Poppins-Regular',
  medium: 'Poppins-Medium',
}

// ─── Color ───────────────────────────────────────────────
// One warm neutral family. Single terracotta action color. Coastal teal as a
// sparing trust/verified/link accent. Full semantic set. Sunset pink reserved
// for celebration moments only (never general UI).
export const COLORS = {
  // ── Legacy aliases (consumed by not-yet-migrated screens) ──
  // Remapped onto the new ramp. `accent` intentionally still resolves to pink
  // for backward-compat; the ~12 screens using COLORS.accent get reassigned to
  // `trust` (or `celebration`) during screen migration — see DESIGN proposal.
  primary: '#C8543B', // terracotta action (deepened for AA on white)
  secondary: '#D5B58F', // sand (decorative)
  accent: '#E37A81', // DEPRECATED general accent — migrate usages to `trust`
  background: '#FAF8F5', // page (was sand #E5DCCD → now warm-white)
  text: '#6D6763', // legacy body text (new code: use `ink` / `inkStrong`)
  muted: '#998E83', // warm tertiary (was cool slate-blue #959BAA)
  white: '#FFFFFF',
  cardBackground: '#F9F7F5',

  // ── Neutrals (warm stone ramp) ──
  page: '#FAF8F5',
  surface: '#FFFFFF',
  surfaceAlt: '#F4EFE8',
  border: '#E7DFD4',
  sand: '#E5DCCD', // accent surface only (section bands, empty states)
  sandDeep: '#D5B58F',
  inkStrong: '#2B2521', // headlines / primary text
  ink: '#5A534E', // body / secondary text
  inkMuted: '#998E83', // captions, icons, placeholders

  // ── Brand / action (single accent) ──
  primaryPressed: '#A8401F',
  primaryTint: '#F7E7E1',

  // ── Trust / coastal (sparing) ──
  trust: '#2E6E6A',
  trustTint: '#E3EDEC',

  // ── Semantic status ──
  success: '#3F7D58',
  successTint: '#E7F1EA',
  warning: '#B8852A',
  warningTint: '#F7EEDB',
  error: '#C0392B',
  errorTint: '#FBE9E6',

  // ── Celebration only ──
  celebration: '#E37A81',
  celebrationTint: '#FBE9EB',
}

// ─── Spacing (4-pt base) ─────────────────────────────────
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
}

// ─── Radius ──────────────────────────────────────────────
export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
}

// ─── Type scale (Poppins, 11px floor) ────────────────────
// Sizes paired with line-heights; large headers tighten tracking, small labels
// use sentence case (no ALL-CAPS textTransform). Use NUMERIC for money/stats.
export const TYPE = {
  display: { fontFamily: FONTS.bold, fontSize: 30, lineHeight: 36, letterSpacing: -0.5 },
  h1: { fontFamily: FONTS.bold, fontSize: 24, lineHeight: 30, letterSpacing: -0.3 },
  h2: { fontFamily: FONTS.semiBold, fontSize: 20, lineHeight: 26 },
  h3: { fontFamily: FONTS.semiBold, fontSize: 17, lineHeight: 23 },
  bodyLg: { fontFamily: FONTS.regular, fontSize: 16, lineHeight: 24 },
  body: { fontFamily: FONTS.regular, fontSize: 15, lineHeight: 22 },
  bodyMedium: { fontFamily: FONTS.medium, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: FONTS.semiBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.3 },
  micro: { fontFamily: FONTS.medium, fontSize: 11, lineHeight: 14 },
} satisfies Record<string, TextStyle>

// Tabular figures so money/stats columns align. Spread alongside a TYPE token.
export const NUMERIC: TextStyle = { fontVariant: ['tabular-nums'] }

// ─── Elevation (warm-tinted, single top-down light source) ──
const SHADOW_COLOR = '#3A2E25'
export const ELEVATION = {
  e1: { shadowColor: SHADOW_COLOR, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3, elevation: 1 },
  e2: { shadowColor: SHADOW_COLOR, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 3 },
  e3: { shadowColor: SHADOW_COLOR, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.12, shadowRadius: 16, elevation: 8 },
} satisfies Record<string, ViewStyle>

// ─── Motion (Reanimated, restrained) ─────────────────────
export const MOTION = {
  pressScale: 0.97,
  spring: { damping: 18, stiffness: 220, mass: 0.6 },
  timing: { duration: 180 },
  staggerMs: 40,
}

// ─── Badge/status tones (fg checked ≥4.5:1 on its tint bg) ──
export type Tone = 'neutral' | 'primary' | 'trust' | 'success' | 'warning' | 'error'

export const TONES: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: '#F4EFE8', fg: '#5A534E' },
  primary: { bg: '#F7E7E1', fg: '#A8401F' },
  trust: { bg: '#E3EDEC', fg: '#235754' },
  success: { bg: '#E7F1EA', fg: '#2E6B46' },
  warning: { bg: '#F7EEDB', fg: '#8A6416' },
  error: { bg: '#FBE9E6', fg: '#A82E22' },
}
