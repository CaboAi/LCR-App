// Button — full-width by default, text wraps (Spanish-safe), press-scale motion,
// loading + disabled states. Copy is passed in already translated (the primitive
// never hardcodes strings).
import React from 'react'
import {
  Pressable,
  Text,
  View,
  ActivityIndicator,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import Animated from 'react-native-reanimated'
import { COLORS, RADII, SPACING, TYPE } from '../theme/theme'
import { usePressScale } from './motion'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive'
type Size = 'md' | 'sm'

type ButtonProps = {
  label: string
  onPress?: () => void
  variant?: Variant
  size?: Size
  loading?: boolean
  disabled?: boolean
  icon?: React.ReactNode
  fullWidth?: boolean
  style?: StyleProp<ViewStyle>
  accessibilityLabel?: string
}

const VARIANT_BG: Record<Variant, string> = {
  primary: COLORS.primary,
  secondary: COLORS.surfaceAlt,
  ghost: 'transparent',
  destructive: COLORS.error,
}

const VARIANT_FG: Record<Variant, string> = {
  primary: COLORS.white,
  secondary: COLORS.inkStrong,
  ghost: COLORS.primary,
  destructive: COLORS.white,
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  fullWidth = true,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const isInert = disabled || loading
  const { style: pressStyle, onPressIn, onPressOut } = usePressScale(!isInert)
  const fg = VARIANT_FG[variant]

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isInert, busy: loading }}
      disabled={isInert}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[
        styles.base,
        size === 'sm' ? styles.sm : styles.md,
        { backgroundColor: VARIANT_BG[variant] },
        variant === 'secondary' && styles.bordered,
        fullWidth && styles.fullWidth,
        isInert && styles.inert,
        pressStyle,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={styles.content}>
          {icon ? <View style={styles.icon}>{icon}</View> : null}
          <Text style={[styles.label, { color: fg }]}>{label}</Text>
        </View>
      )}
    </AnimatedPressable>
  )
}

const styles = StyleSheet.create({
  base: {
    borderRadius: RADII.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  md: { minHeight: 48, paddingVertical: 12 },
  sm: { minHeight: 40, paddingVertical: 8 },
  fullWidth: { alignSelf: 'stretch', width: '100%' },
  bordered: { borderWidth: 1, borderColor: COLORS.border },
  inert: { opacity: 0.5 },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm },
  icon: { alignItems: 'center', justifyContent: 'center' },
  label: { ...TYPE.h3, textAlign: 'center' },
})
