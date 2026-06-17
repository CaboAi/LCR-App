// Input — labeled text field with focus ring, helper + inline error states.
// Replaces ad-hoc TextInput styling and Alert()-based validation. Label/helper/
// error/placeholder are passed in already translated.
import React, { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { COLORS, RADII, SPACING, TYPE } from '../theme/theme'

type InputProps = TextInputProps & {
  label?: string
  helper?: string
  error?: string
  containerStyle?: StyleProp<ViewStyle>
}

export function Input({
  label,
  helper,
  error,
  containerStyle,
  style,
  multiline,
  onFocus,
  onBlur,
  placeholderTextColor,
  ...rest
}: InputProps) {
  const [focused, setFocused] = useState(false)
  const borderColor = error ? COLORS.error : focused ? COLORS.primary : COLORS.border

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        {...rest}
        multiline={multiline}
        placeholderTextColor={placeholderTextColor ?? COLORS.inkMuted}
        onFocus={(e) => {
          setFocused(true)
          onFocus?.(e)
        }}
        onBlur={(e) => {
          setFocused(false)
          onBlur?.(e)
        }}
        style={[
          styles.input,
          multiline && styles.multiline,
          { borderColor, borderWidth: focused ? 1.5 : 1 },
          style,
        ]}
      />
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : helper ? (
        <Text style={styles.helper}>{helper}</Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { marginBottom: SPACING.md },
  label: { ...TYPE.label, color: COLORS.ink, marginBottom: SPACING.xs },
  input: {
    ...TYPE.bodyLg,
    backgroundColor: COLORS.surface,
    color: COLORS.inkStrong,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    minHeight: 48,
  },
  multiline: { minHeight: 88, paddingTop: 12, textAlignVertical: 'top' },
  helper: { ...TYPE.caption, color: COLORS.inkMuted, marginTop: SPACING.xs },
  error: { ...TYPE.caption, color: COLORS.error, marginTop: SPACING.xs },
})
