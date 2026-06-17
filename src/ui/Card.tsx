// Card — warm surface with tokenized radius + elevation. Becomes pressable
// (with press-scale) when onPress is supplied.
import React from 'react'
import {
  Pressable,
  View,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import Animated from 'react-native-reanimated'
import { COLORS, RADII, SPACING, ELEVATION } from '../theme/theme'
import { usePressScale } from './motion'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

type Elevation = keyof typeof ELEVATION

type CardProps = {
  children: React.ReactNode
  onPress?: () => void
  padded?: boolean
  elevation?: Elevation
  style?: StyleProp<ViewStyle>
  accessibilityLabel?: string
}

export function Card({
  children,
  onPress,
  padded = true,
  elevation = 'e2',
  style,
  accessibilityLabel,
}: CardProps) {
  const { style: pressStyle, onPressIn, onPressOut } = usePressScale(!!onPress)
  const base = [styles.card, ELEVATION[elevation], padded && styles.padded, style]

  if (!onPress) {
    return <View style={base}>{children}</View>
  }

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[base, pressStyle]}
    >
      {children}
    </AnimatedPressable>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
  },
  padded: { padding: SPACING.md },
})
