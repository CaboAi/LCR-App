// Shared Reanimated motion helpers for the ui primitives.
// Restrained by design: a press-scale spring and a staggered list-entry fade.
// Works on native and react-native-web (degrades gracefully).
import {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  FadeInDown,
} from 'react-native-reanimated'
import { MOTION } from '../theme/theme'

/**
 * Press-scale feedback for any Pressable-based primitive. Wire the returned
 * handlers to onPressIn/onPressOut and apply `style` to an Animated.View
 * (or an Animated Pressable).
 */
export function usePressScale(enabled = true) {
  const scale = useSharedValue(1)
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  const onPressIn = () => {
    if (enabled) scale.value = withSpring(MOTION.pressScale, MOTION.spring)
  }
  const onPressOut = () => {
    if (enabled) scale.value = withSpring(1, MOTION.spring)
  }
  return { style, onPressIn, onPressOut }
}

/**
 * Entry animation for list rows — fade + slide up, staggered by index.
 * Pass to a Reanimated component's `entering` prop:
 *   <Animated.View entering={staggeredEntering(index)} />
 */
export function staggeredEntering(index = 0) {
  return FadeInDown.duration(260).delay(index * MOTION.staggerMs)
}
