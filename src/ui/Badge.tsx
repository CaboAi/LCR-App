// Badge — small pill label in a semantic tone. Sentence case (no ALL-CAPS),
// text wraps for Spanish. Label passed in already translated.
import React from 'react'
import { View, Text, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { COLORS, RADII, SPACING, TYPE, TONES, type Tone } from '../theme/theme'

type BadgeProps = {
  label: string
  tone?: Tone
  icon?: React.ReactNode
  style?: StyleProp<ViewStyle>
}

export function Badge({ label, tone = 'neutral', icon, style }: BadgeProps) {
  const { bg, fg } = TONES[tone]
  return (
    <View style={[styles.badge, { backgroundColor: bg }, style]}>
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.full,
  },
  icon: { alignItems: 'center', justifyContent: 'center' },
  label: { ...TYPE.label },
})
