import React from 'react'
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import { COLORS, SPACING, TYPE, RADII, NUMERIC } from '../theme/theme'
import type { LeadStatus } from '../types/database'
import { StatusBadge } from '../ui'

type LeadListItemProps = {
  renterName: string
  propertyTitle: string
  status: LeadStatus
  date: string
  onPress?: () => void
  embedded?: boolean
}

export const LeadListItem = ({
  renterName,
  propertyTitle,
  status,
  date,
  onPress,
  embedded = false,
}: LeadListItemProps) => {
  const cardStyle = embedded ? styles.cardEmbedded : styles.card

  return (
    <TouchableOpacity style={cardStyle} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.renterName} numberOfLines={1}>{renterName}</Text>
          <Text style={styles.date}>{date}</Text>
        </View>
        <Text style={styles.propertyTitle} numberOfLines={1}>{propertyTitle}</Text>

        <StatusBadge domain="lead" value={status} />
      </View>
      <ChevronRight size={20} color={COLORS.inkMuted} strokeWidth={2} style={styles.chevron} />
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADII.lg,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardEmbedded: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  content: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', gap: SPACING.sm, marginBottom: SPACING.xs },
  renterName: { ...TYPE.h3, color: COLORS.inkStrong, flex: 1 },
  date: { ...TYPE.caption, color: COLORS.inkMuted, ...NUMERIC },
  propertyTitle: {
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
    marginBottom: SPACING.sm,
  },
  chevron: { marginLeft: SPACING.sm },
})
