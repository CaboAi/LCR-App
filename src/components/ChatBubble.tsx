import React from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { COLORS, SPACING, TYPE, RADII, NUMERIC, ELEVATION } from '../theme/theme'

type ChatBubbleProps = {
  message: string
  isSender: boolean
  timestamp: string
}

export const ChatBubble = ({ message, isSender, timestamp }: ChatBubbleProps) => {
  return (
    <View style={[styles.container, isSender ? styles.senderContainer : styles.receiverContainer]}>
      <View style={[styles.bubble, isSender ? styles.senderBubble : styles.receiverBubble]}>
        <Text style={[styles.messageText, isSender ? styles.senderText : styles.receiverText]}>
          {message}
        </Text>
      </View>
      <Text style={styles.timestamp}>{timestamp}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    marginVertical: SPACING.xs,
    maxWidth: '80%',
  },
  senderContainer: {
    alignSelf: 'flex-end',
  },
  receiverContainer: {
    alignSelf: 'flex-start',
  },
  bubble: {
    padding: SPACING.md,
    borderRadius: RADII.xl,
    ...ELEVATION.e1,
  },
  // Sent: deep terracotta (primaryPressed) so white text clears AA (white on
  // the lighter `primary` is only ~4.27:1).
  senderBubble: {
    backgroundColor: COLORS.primaryPressed,
    borderBottomRightRadius: 4,
  },
  // Received: warm neutral surface with strong ink text — high contrast.
  receiverBubble: {
    backgroundColor: COLORS.surfaceAlt,
    borderBottomLeftRadius: 4,
  },
  messageText: {
    ...TYPE.body,
  },
  senderText: {
    color: COLORS.white,
  },
  receiverText: {
    color: COLORS.inkStrong,
  },
  timestamp: {
    ...TYPE.micro,
    color: COLORS.inkMuted,
    marginTop: 4,
    marginHorizontal: SPACING.sm,
    textAlign: 'right',
    ...NUMERIC,
  },
})
