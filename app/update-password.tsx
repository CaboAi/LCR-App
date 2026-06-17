import React, { useState } from 'react'
import {
  View,
  Text,
  StyleSheet,
  Alert,
  SafeAreaView,
} from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { supabase } from '../src/lib/supabase'
import { COLORS, SPACING, TYPE, RADII } from '../src/theme/theme'
import { Input, Button } from '../src/ui'

export default function UpdatePasswordScreen() {
  const { t } = useTranslation()
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [confirmError, setConfirmError] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  async function handleUpdatePassword() {
    setPasswordError('')
    setConfirmError('')

    if (password.length < 6) {
      setPasswordError(t('auth.alerts.weakPasswordMessage'))
      return
    }
    if (password !== confirm) {
      setConfirmError(t('auth.alerts.passwordMismatchMessage'))
      return
    }

    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      setDone(true)
      setTimeout(() => router.replace('/(tabs)'), 1500)
    } catch (error) {
      console.error('Update password error:', error)
      Alert.alert(t('common.alerts.error'), t('auth.alerts.updateFailedMessage'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.header}>{t('auth.appTitle')}</Text>
        <Text style={styles.subHeader}>{t('auth.updateSubtitle')}</Text>

        {done ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>
              {t('auth.updateSuccessMessage')}
            </Text>
          </View>
        ) : (
          <>
            <Input
              placeholder={t('auth.newPasswordPlaceholder')}
              value={password}
              onChangeText={(v) => {
                setPassword(v)
                if (passwordError) setPasswordError('')
              }}
              error={passwordError || undefined}
              secureTextEntry
            />
            <Input
              placeholder={t('auth.confirmPasswordPlaceholder')}
              value={confirm}
              onChangeText={(v) => {
                setConfirm(v)
                if (confirmError) setConfirmError('')
              }}
              error={confirmError || undefined}
              secureTextEntry
            />
            <Button
              label={t('auth.updatePasswordButton')}
              onPress={handleUpdatePassword}
              loading={loading}
              style={styles.submitButton}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.page,
  },
  content: {
    flex: 1,
    padding: SPACING.xl,
    justifyContent: 'center',
  },
  header: {
    ...TYPE.display,
    color: COLORS.primary,
    textAlign: 'center',
    marginBottom: SPACING.sm,
  },
  subHeader: {
    ...TYPE.bodyLg,
    color: COLORS.inkMuted,
    textAlign: 'center',
    marginBottom: SPACING.xl,
  },
  submitButton: {
    marginTop: SPACING.sm,
  },
  successBox: {
    backgroundColor: COLORS.successTint,
    borderRadius: RADII.md,
    padding: SPACING.lg,
  },
  successText: {
    ...TYPE.bodyMedium,
    color: COLORS.success,
    textAlign: 'center',
  },
})
