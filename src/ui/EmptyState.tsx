// EmptyState — composed "nothing here yet" view. Centered icon + title +
// optional description and action. All copy passed in already translated.
import React from 'react'
import { View, Text, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { COLORS, SPACING, TYPE } from '../theme/theme'

type EmptyStateProps = {
  title: string
  description?: string
  icon?: React.ReactNode
  action?: React.ReactNode
  style?: StyleProp<ViewStyle>
}

export function EmptyState({ title, description, icon, action, style }: EmptyStateProps) {
  return (
    <View style={[styles.container, style]}>
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text style={styles.title}>{title}</Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
    minHeight: 320,
  },
  icon: { marginBottom: SPACING.md, opacity: 0.6 },
  title: { ...TYPE.h2, color: COLORS.inkStrong, textAlign: 'center', marginBottom: SPACING.sm },
  description: {
    ...TYPE.body,
    color: COLORS.inkMuted,
    textAlign: 'center',
    maxWidth: 320,
  },
  action: { marginTop: SPACING.lg, alignSelf: 'stretch', maxWidth: 320 },
})
