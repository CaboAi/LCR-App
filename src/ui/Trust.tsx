// Trust primitives — the anti-scam signal layer (coastal teal).
// VerifiedTag: a verified pill. TrustRow: a wrapping row of trust signals
// (e.g. ID verified, fast responder, member since). All copy passed in
// already translated; icons default to a consistent Lucide set.
import React from 'react'
import { View, Text, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { ShieldCheck } from 'lucide-react-native'
import { COLORS, RADII, SPACING, TYPE, TONES } from '../theme/theme'

type VerifiedTagProps = {
  label: string
  icon?: React.ReactNode
  style?: StyleProp<ViewStyle>
}

export function VerifiedTag({ label, icon, style }: VerifiedTagProps) {
  const { bg, fg } = TONES.trust
  return (
    <View style={[styles.tag, { backgroundColor: bg }, style]}>
      {icon ?? <ShieldCheck size={13} color={fg} strokeWidth={2.4} />}
      <Text style={[styles.tagLabel, { color: fg }]}>{label}</Text>
    </View>
  )
}

export type TrustSignal = {
  icon: React.ReactNode
  label: string
}

type TrustRowProps = {
  signals: TrustSignal[]
  style?: StyleProp<ViewStyle>
}

export function TrustRow({ signals, style }: TrustRowProps) {
  return (
    <View style={[styles.row, style]}>
      {signals.map((s, i) => (
        <View key={i} style={styles.signal}>
          {s.icon}
          <Text style={styles.signalLabel}>{s.label}</Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.full,
  },
  tagLabel: { ...TYPE.label },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.md,
  },
  signal: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  signalLabel: { ...TYPE.caption, color: COLORS.ink },
})
