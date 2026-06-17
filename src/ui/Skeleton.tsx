// Skeleton — shaped loading placeholder with a soft pulse. Use to mirror the
// layout that's loading (e.g. card blocks) instead of a bare spinner.
import React, { useEffect } from 'react'
import { StyleSheet, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native'
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { COLORS, RADII } from '../theme/theme'

type SkeletonProps = {
  width?: DimensionValue
  height?: DimensionValue
  radius?: number
  style?: StyleProp<ViewStyle>
}

export function Skeleton({ width = '100%', height = 16, radius = RADII.sm, style }: SkeletonProps) {
  const pulse = useSharedValue(0.5)

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 800 }), -1, true)
  }, [pulse])

  const animatedStyle = useAnimatedStyle(() => ({ opacity: pulse.value }))

  return (
    <Animated.View
      style={[
        styles.block,
        { width, height, borderRadius: radius },
        animatedStyle,
        style,
      ]}
    />
  )
}

const styles = StyleSheet.create({
  block: { backgroundColor: COLORS.surfaceAlt },
})
