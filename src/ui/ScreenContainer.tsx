// ScreenContainer — centers + width-caps content on WIDE (web desktop) viewports
// only. Below ~768px it is a pure pass-through, so phone/native layout is
// unchanged. The app is mobile-first; on desktop web everything otherwise goes
// full-bleed, which this composes back into a readable column.
import React from 'react'
import {
  View,
  useWindowDimensions,
  Platform,
  type StyleProp,
  type ViewStyle,
} from 'react-native'

// Viewport at/above which the cap kicks in. Below this it's a no-op.
const WIDE_BREAKPOINT = 768

// Named maxWidths: auth feels like a login card; content is roomier; wide
// matches the image/list-heavy feed surfaces.
const MAX_WIDTHS = { auth: 440, content: 600, wide: 800 } as const
type NamedWidth = keyof typeof MAX_WIDTHS

type ScreenContainerProps = {
  children: React.ReactNode
  /** Named token ('auth' | 'content') or an explicit px cap. Default 'content'. */
  width?: NamedWidth | number
  /** Optional token-driven padding. Omitted by default so it stays a mobile no-op. */
  padding?: number
  /** Optional background. Omitted by default so it stays a mobile no-op. */
  background?: string
  /** Set when the wrapped root must fill height (flex:1) rather than wrap content. */
  fill?: boolean
  style?: StyleProp<ViewStyle>
}

export function ScreenContainer({
  children,
  width = 'content',
  padding,
  background,
  fill = false,
  style,
}: ScreenContainerProps) {
  const { width: viewportWidth } = useWindowDimensions()
  const isWide = Platform.OS === 'web' && viewportWidth >= WIDE_BREAKPOINT
  const maxWidth = typeof width === 'number' ? width : MAX_WIDTHS[width]

  return (
    <View
      style={[
        fill && { flex: 1 },
        // Cap + center ONLY on wide web. On mobile this whole branch is skipped,
        // so the View inherits the parent's natural full-width stretch.
        isWide && { width: '100%', maxWidth, alignSelf: 'center' },
        padding != null && { padding },
        background != null && { backgroundColor: background },
        style,
      ]}
    >
      {children}
    </View>
  )
}
