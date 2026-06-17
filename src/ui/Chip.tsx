// Chip — selectable filter/sort token with press-scale. Text wraps (Spanish-safe).
// Label passed in already translated.
import React from 'react'
import { Pressable, Text, View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import Animated from 'react-native-reanimated'
import { COLORS, RADII, SPACING, TYPE } from '../theme/theme'
import { usePressScale } from './motion'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

type ChipProps = {
  label: string
  selected?: boolean
  onPress?: () => void
  icon?: React.ReactNode
  style?: StyleProp<ViewStyle>
}

export function Chip({ label, selected = false, onPress, icon, style }: ChipProps) {
  const { style: pressStyle, onPressIn, onPressOut } = usePressScale(!!onPress)
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[
        styles.chip,
        selected ? styles.selected : styles.unselected,
        pressStyle,
        style,
      ]}
    >
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text style={[styles.label, selected ? styles.labelSelected : styles.labelUnselected]}>
        {label}
      </Text>
    </AnimatedPressable>
  )
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  selected: { backgroundColor: COLORS.primaryTint, borderColor: COLORS.primary },
  unselected: { backgroundColor: COLORS.surface, borderColor: COLORS.border },
  icon: { alignItems: 'center', justifyContent: 'center' },
  label: { ...TYPE.bodyMedium },
  labelSelected: { color: COLORS.primary, fontFamily: TYPE.label.fontFamily },
  labelUnselected: { color: COLORS.ink },
})
