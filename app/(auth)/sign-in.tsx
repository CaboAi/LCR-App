import React, { useState } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  SafeAreaView,
} from 'react-native'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../src/lib/supabase'
import { useSession } from '../../src/providers/SessionProvider'
import { getErrorMessage } from '../../src/i18n/errors'
import type { UserRole } from '../../src/types/database'
import { COLORS, SPACING, TYPE, RADII } from '../../src/theme/theme'
import { Input, Button, Chip, ScreenContainer } from '../../src/ui'

export default function SignInScreen() {
  const { t } = useTranslation()
  const { enterDemo } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('renter')
  const [loading, setLoading] = useState(false)
  const [isSignUp, setIsSignUp] = useState(false)
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [passwordError, setPasswordError] = useState('')

  async function handleForgotPassword() {
    if (!email.trim()) {
      setEmailError(t('auth.alerts.emailRequiredMessage'))
      return
    }
    setLoading(true)
    try {
      const redirectTo =
        typeof window !== 'undefined'
          ? window.location.origin + '/update-password'
          : undefined
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      })
      if (error) throw error
      setResetSent(true)
    } catch (error) {
      console.error('Password reset error:', error)
      Alert.alert(t('common.alerts.error'), t('auth.alerts.resetFailedMessage'))
    } finally {
      setLoading(false)
    }
  }

  async function handleAuth() {
    if (password.length < 6) {
      setPasswordError(t('auth.alerts.weakPasswordMessage'))
      return
    }

    setLoading(true)
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { role } },
        })

        if (error) throw error

        if (data.user) {
          const { error: profileError } = await supabase
            .from('profiles')
            .upsert({
              id: data.user.id,
              role,
              updated_at: new Date().toISOString(),
            })

          if (profileError) console.error('Sign-up profile error:', profileError)

          Alert.alert(
            t('auth.alerts.confirmEmailTitle'),
            t('auth.alerts.confirmEmailMessage', { email })
          )
        }
      } else {
        console.log('[Auth] signInWithPassword starting…')
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })
        console.log('[Auth] signInWithPassword returned', {
          hasSession: !!data?.session,
          hasUser: !!data?.user,
          error: error?.message ?? null,
        })

        if (error) {
          if (error.message.includes('Email not confirmed')) {
            console.error('Sign-in blocked — email not confirmed:', error)
            Alert.alert(t('auth.alerts.authErrorTitle'), getErrorMessage('errors.emailNotConfirmed', t))
            return
          }
          throw error
        }

        if (!data.session) {
          console.error('Sign-in returned no session')
          Alert.alert(t('auth.alerts.authErrorTitle'), getErrorMessage('errors.noSession', t))
          return
        }

        console.log('[Auth] Sign-in successful, session active. Waiting for navigation…')

        // Update role if user selected a different one
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single()

        if (profile && profile.role !== role) {
          await supabase
            .from('profiles')
            .update({ role, updated_at: new Date().toISOString() })
            .eq('id', data.user.id)
        }
      }
    } catch (error) {
      console.error('Auth Full Error:', error)
      Alert.alert(t('auth.alerts.authErrorTitle'), getErrorMessage('errors.generic', t))
    } finally {
      setLoading(false)
    }
  }

  if (showForgotPassword) {
    return (
      <SafeAreaView style={styles.container}>
        <ScreenContainer width="auth" style={styles.content}>
          <Text style={styles.header}>{t('auth.appTitle')}</Text>
          <Text style={styles.subHeader}>{t('auth.resetSubtitle')}</Text>

          {resetSent ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>
                {t('auth.resetSentMessage', { email })}
              </Text>
            </View>
          ) : (
            <>
              <Text style={styles.resetInstructions}>
                {t('auth.resetInstructions')}
              </Text>
              <Input
                placeholder={t('auth.emailPlaceholder')}
                value={email}
                onChangeText={(v) => {
                  setEmail(v)
                  if (emailError) setEmailError('')
                }}
                error={emailError || undefined}
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <Button
                label={t('auth.sendResetButton')}
                onPress={handleForgotPassword}
                loading={loading}
              />
            </>
          )}

          <TouchableOpacity
            style={styles.toggleButton}
            onPress={() => {
              setShowForgotPassword(false)
              setResetSent(false)
            }}
          >
            <Text style={styles.toggleText}>{t('auth.backToSignIn')}</Text>
          </TouchableOpacity>
        </ScreenContainer>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScreenContainer width="auth" style={styles.content}>
        <Text style={styles.header}>{t('auth.appTitle')}</Text>
        <Text style={styles.subHeader}>
          {isSignUp ? t('auth.signUpSubtitle') : t('auth.signInSubtitle')}
        </Text>

        <Input
          placeholder={t('auth.emailPlaceholder')}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />

        <Input
          placeholder={t('auth.passwordPlaceholder')}
          value={password}
          onChangeText={(v) => {
            setPassword(v)
            if (passwordError) setPasswordError('')
          }}
          error={passwordError || undefined}
          secureTextEntry
        />

        <View style={styles.roleContainer}>
          <Text style={styles.roleLabel}>
            {isSignUp ? t('auth.roleLabelSignUp') : t('auth.roleLabelSignIn')}
          </Text>
          <View style={styles.roleSelector}>
            {(['renter', 'landlord', 'agent'] as UserRole[]).map((r) => (
              <Chip
                key={r}
                label={t(`auth.roles.${r}`)}
                selected={role === r}
                onPress={() => setRole(r)}
              />
            ))}
          </View>
        </View>

        <Button
          label={isSignUp ? t('auth.signUpButton') : t('auth.signInButton')}
          onPress={handleAuth}
          loading={loading}
        />

        <Button
          variant="secondary"
          label={t('auth.enterDemoButton')}
          onPress={() => enterDemo(role)}
          disabled={loading}
          style={styles.demoButton}
        />

        {!isSignUp && (
          <TouchableOpacity
            style={styles.forgotButton}
            onPress={() => {
              setShowForgotPassword(true)
              setResetSent(false)
            }}
          >
            <Text style={styles.forgotText}>{t('auth.forgotPasswordLink')}</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.toggleButton}
          onPress={() => setIsSignUp(!isSignUp)}
        >
          <Text style={styles.toggleText}>
            {isSignUp ? t('auth.toggleToSignIn') : t('auth.toggleToSignUp')}
          </Text>
        </TouchableOpacity>
      </ScreenContainer>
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
  roleContainer: {
    marginBottom: SPACING.lg,
  },
  roleLabel: {
    ...TYPE.label,
    color: COLORS.ink,
    marginBottom: 12,
  },
  roleSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  demoButton: {
    marginTop: 12,
  },
  toggleButton: {
    marginTop: SPACING.lg,
    alignItems: 'center',
  },
  toggleText: {
    ...TYPE.bodyMedium,
    color: COLORS.trust,
  },
  forgotButton: {
    alignItems: 'center',
    marginTop: SPACING.md,
  },
  forgotText: {
    ...TYPE.bodyMedium,
    color: COLORS.trust,
  },
  resetInstructions: {
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
    textAlign: 'center',
    marginBottom: SPACING.lg,
  },
  successBox: {
    backgroundColor: COLORS.successTint,
    borderRadius: RADII.md,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  successText: {
    ...TYPE.bodyMedium,
    color: COLORS.success,
    textAlign: 'center',
  },
})
