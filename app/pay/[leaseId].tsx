import React, { useState, useEffect, useCallback } from 'react'
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Image,
  Platform,
} from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { LinearGradient } from 'expo-linear-gradient'
import { loadStripe } from '@stripe/stripe-js'
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js'
import { useSession } from '../../src/providers/SessionProvider'
import { supabase } from '../../src/lib/supabase'
import { createPaymentIntent, confirmPayment, markDepositPaidMock } from '../../src/services/paymentService'
import { formatPrice } from '../../src/utils/currency'
import { Home } from 'lucide-react-native'
import { COLORS, SPACING, TYPE, RADII, ELEVATION, NUMERIC } from '../../src/theme/theme'
import CaboCelebration from '../../src/components/CaboCelebration'
import { PAYMENTS_MOCK } from '../../src/constants/config'
import { Button, Card, ScreenContainer } from '../../src/ui'
import type { Lease, Property, Profile } from '../../src/types/database'

type Phase = 'summary' | 'card_input' | 'processing' | 'celebration'

const STRIPE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY || ''
const stripePromise = loadStripe(STRIPE_PUBLISHABLE_KEY)

const CARD_ELEMENT_STYLE = {
  base: {
    fontSize: '16px',
    fontFamily: 'Poppins, sans-serif',
    color: COLORS.inkStrong,
    '::placeholder': { color: COLORS.inkMuted },
  },
  invalid: { color: COLORS.error },
}

const DEMO_LEASE = {
  id: 'demo-lease-1',
  property_id: 'demo-prop-1',
  renter_id: 'demo-renter',
  start_date: new Date().toISOString().split('T')[0],
  end_date: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
  status: 'active',
  monthly_rent: 25000,
  deposit_amount: 25000,
  envelope_id: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

const DEMO_PROPERTY = {
  id: 'demo-prop-1',
  address: '123 Calle Marina, Cabo San Lucas',
  city: 'Cabo San Lucas',
  description: 'Modern Oceanfront Villa',
  photos: [],
  monthly_rent_mxn: 25000,
  property_type: 'villa',
  bedrooms: 3,
  bathrooms: 2,
}

const DEMO_LANDLORD = {
  full_name: 'Carlos Rodriguez',
}

// ─── Card Form (mounted inside <Elements>) ──────────────
// Uses useStripe/useElements hooks — must be a child of <Elements>.
// clientSecret is NOT passed to <Elements options>; it's used only
// inside confirmCardPayment so Stripe doesn't auto-confirm.

function CardForm({
  depositAmount,
  renterName,
  paymentId,
  clientSecret,
  onSuccess,
  onError,
}: {
  depositAmount: number
  renterName: string
  paymentId: string
  clientSecret: string
  onSuccess: () => void
  onError: (msg: string) => void
}) {
  const { t } = useTranslation()
  const stripe = useStripe()
  const elements = useElements()
  const [paying, setPaying] = useState(false)
  const [cardReady, setCardReady] = useState(false)

  const handleConfirmPayment = async () => {
    if (!stripe || !elements) return

    const cardElement = elements.getElement(CardElement)
    if (!cardElement) {
      onError(t('payment.cardNotFound'))
      return
    }

    setPaying(true)

    try {
      const { error, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
        payment_method: {
          card: cardElement,
          billing_details: { name: renterName || 'Renter' },
        },
        return_url: Platform.OS === 'web'
          ? window.location.href
          : undefined,
      })

      if (error) {
        console.error('[Stripe] confirmCardPayment error:', error.message)
        onError(error.message || t('payment.paymentFailedFallback'))
        return
      }

      if (paymentIntent?.status === 'succeeded') {
        await confirmPayment(paymentId, paymentIntent.id)
        onSuccess()
      } else {
        onError(t('payment.unexpectedStatus', { status: paymentIntent?.status }))
      }
    } catch (e: any) {
      console.error('[Payment] error:', e)
      onError(t('payment.processFailed'))
    } finally {
      setPaying(false)
    }
  }

  return (
    <View style={styles.cardFormContainer}>
      <Text style={styles.cardFormTitle}>{t('payment.enterCardDetails')}</Text>
      <View style={styles.cardElementWrapper}>
        <CardElement
          options={{ style: CARD_ELEMENT_STYLE }}
          onChange={(e) => setCardReady(e.complete)}
        />
      </View>
      <Button
        label={t('payment.confirmPaymentButton', { amount: formatPrice(depositAmount) })}
        onPress={handleConfirmPayment}
        loading={paying}
        disabled={!cardReady}
      />
      <View style={styles.stripeBadge}>
        <Text style={styles.stripeBadgeText}>{t('payment.securedByStripe')}</Text>
      </View>
    </View>
  )
}

// ─── Main Screen ────────────────────────────────────────

export default function PaymentScreen() {
  const { t } = useTranslation()
  const { leaseId } = useLocalSearchParams<{ leaseId: string }>()
  const { session, isDemo } = useSession()
  const router = useRouter()

  const [phase, setPhase] = useState<Phase>('summary')
  const [lease, setLease] = useState<Lease | null>(null)
  const [property, setProperty] = useState<Partial<Property> | null>(null)
  const [landlord, setLandlord] = useState<Partial<Profile> | null>(null)
  const [loading, setLoading] = useState(true)
  const [firstName, setFirstName] = useState('')

  // Stripe intent data — populated when user clicks "Pay Deposit",
  // consumed by CardForm's "Confirm Payment" button only.
  const [clientSecret, setClientSecret] = useState<string | null>(null)
  const [paymentId, setPaymentId] = useState<string | null>(null)

  const fetchLeaseData = useCallback(async () => {
    try {
      if (isDemo) {
        setLease(DEMO_LEASE as any)
        setProperty(DEMO_PROPERTY as any)
        setLandlord(DEMO_LANDLORD as any)
        setFirstName('Demo')
        setLoading(false)
        return
      }

      const { data: leaseData, error: leaseError } = await (supabase
        .from('leases') as any)
        .select(`
          *,
          properties:property_id(
            id, address, city, description, photos, monthly_rent_mxn,
            property_type, bedrooms, bathrooms, landlord_id
          )
        `)
        .eq('id', leaseId)
        .single()

      if (leaseError || !leaseData) {
        throw new Error('Lease not found')
      }

      setLease(leaseData)
      setProperty(leaseData.properties)

      if (leaseData.properties?.landlord_id) {
        const { data: landlordData } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', leaseData.properties.landlord_id)
          .single()
        setLandlord(landlordData)
      }

      if (session?.user?.id) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('first_name, full_name')
          .eq('id', session.user.id)
          .single()
        setFirstName(profile?.first_name || profile?.full_name?.split(' ')[0] || '')
      }
    } catch (error: any) {
      console.error('Error fetching lease data:', error)
      Alert.alert(t('common.alerts.error'), t('payment.loadFailed'))
      router.back()
    } finally {
      setLoading(false)
    }
  }, [leaseId, isDemo, session])

  useEffect(() => {
    fetchLeaseData()
  }, [fetchLeaseData])

  const [intentLoading, setIntentLoading] = useState(false)

  const handlePayDeposit = async () => {
    if (!lease || !session) return

    // Demo accounts and the PAYMENTS_MOCK flag both skip Stripe: brief loading
    // → celebration, no PaymentIntent and no card form. Flip PAYMENTS_MOCK to
    // false (src/constants/config.ts) to restore the real Stripe flow below.
    if (isDemo || PAYMENTS_MOCK) {
      setPhase('processing')
      await new Promise(resolve => setTimeout(resolve, 2000))
      markDepositPaidMock(lease.id)
      setPhase('celebration')
      return
    }

    try {
      setIntentLoading(true)
      const result = await createPaymentIntent(lease.id, session.user.id)
      setClientSecret(result.clientSecret)
      setPaymentId(result.paymentId)
      setPhase('card_input')
    } catch (error: any) {
      console.error('Payment intent error:', error)
      Alert.alert(t('payment.paymentFailedTitle'), t('payment.somethingWrong'))
    } finally {
      setIntentLoading(false)
    }
  }

  const handlePaymentSuccess = () => {
    setPhase('celebration')
  }

  const handlePaymentError = (msg: string) => {
    Alert.alert(t('payment.paymentFailedTitle'), msg)
    setPhase('card_input') // stay on card form so user can retry
  }

  const handleDismissCelebration = () => {
    router.replace('/(tabs)/leases')
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    )
  }

  if (phase === 'celebration') {
    return (
      <CaboCelebration
        firstName={firstName}
        onDismiss={handleDismissCelebration}
      />
    )
  }

  const depositAmount = lease?.deposit_amount || lease?.monthly_rent || 0
  const monthlyRent = lease?.monthly_rent || 0
  const leaseMonths = lease?.start_date && lease?.end_date
    ? Math.round((new Date(lease.end_date).getTime() - new Date(lease.start_date).getTime()) / (30.44 * 86400000))
    : 12
  const photoUrl = (property as any)?.photos?.[0]

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ScreenContainer width="content">
        {/* Back Button */}
        <Button
          variant="secondary"
          size="sm"
          fullWidth={false}
          label={t('payment.backButton')}
          onPress={() => phase === 'card_input' ? setPhase('summary') : router.back()}
          style={styles.backButton}
        />

        {/* Property Hero Image */}
        {photoUrl ? (
          <Image source={{ uri: photoUrl }} style={styles.heroImage} />
        ) : (
          <LinearGradient
            colors={[COLORS.primary, COLORS.sandDeep]}
            style={styles.heroImage}
          >
            <Home size={48} color="#FFFFFF" strokeWidth={2} />
          </LinearGradient>
        )}

        {/* Payment Summary Card */}
        <Card padded={false} elevation="e3" style={styles.card}>
          <Text style={styles.propertyAddress}>
            {property?.address || t('payment.propertyFallback')}
          </Text>
          <Text style={styles.propertyCity}>{property?.city}</Text>

          <View style={styles.divider} />

          <Text style={styles.depositLabel}>{t('payment.securityDepositLabel')}</Text>
          <Text style={styles.depositAmount}>{formatPrice(depositAmount)}</Text>

          <View style={styles.divider} />

          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}>{t('payment.monthlyRentLabel')}</Text>
            <Text style={styles.breakdownValue}>{formatPrice(monthlyRent)}</Text>
          </View>
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}>{t('payment.leaseTermLabel')}</Text>
            <Text style={styles.breakdownValue}>{t('payment.leaseTermMonths', { count: leaseMonths })}</Text>
          </View>
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}>{t('payment.landlordLabel')}</Text>
            <Text style={styles.breakdownValue}>{landlord?.full_name || '—'}</Text>
          </View>
        </Card>

        {/* Phase: Summary → show Pay button */}
        {phase === 'summary' && (
          <View style={styles.ctaWrap}>
            <Button
              label={t('payment.payDepositButton', { amount: formatPrice(depositAmount) })}
              onPress={handlePayDeposit}
              loading={intentLoading}
            />
            <View style={styles.stripeBadge}>
              <Text style={styles.stripeBadgeText}>{t('payment.securedByStripe')}</Text>
            </View>
          </View>
        )}

        {/* Phase: Card Input → show Stripe CardElement, then Confirm button */}
        {phase === 'card_input' && clientSecret && paymentId && (
          <View style={styles.cardInputWrap}>
            <Elements stripe={stripePromise}>
              <CardForm
                depositAmount={depositAmount}
                renterName={firstName}
                paymentId={paymentId}
                clientSecret={clientSecret}
                onSuccess={handlePaymentSuccess}
                onError={handlePaymentError}
              />
            </Elements>
          </View>
        )}
        </ScreenContainer>
      </ScrollView>

      {/* Processing Overlay */}
      {phase === 'processing' && (
        <View style={styles.processingOverlay}>
          <ActivityIndicator size="large" color={COLORS.white} />
          <Text style={styles.processingText}>{t('payment.processingPayment')}</Text>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.page,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.page,
  },
  scrollContent: {
    paddingBottom: 60,
  },
  backButton: {
    position: 'absolute',
    top: Platform.OS === 'web' ? 20 : 50,
    left: 20,
    zIndex: 10,
  },
  heroImage: {
    width: '100%',
    height: 220,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    marginHorizontal: SPACING.lg,
    marginTop: -30,
    padding: SPACING.xl,
  },
  propertyAddress: {
    ...TYPE.h2,
    color: COLORS.inkStrong,
  },
  propertyCity: {
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
    marginTop: 4,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.md,
  },
  depositLabel: {
    ...TYPE.label,
    color: COLORS.inkMuted,
  },
  depositAmount: {
    ...TYPE.display,
    color: COLORS.inkStrong,
    marginTop: 4,
    ...NUMERIC,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: 8,
  },
  breakdownLabel: {
    ...TYPE.body,
    color: COLORS.inkMuted,
  },
  breakdownValue: {
    ...TYPE.bodyMedium,
    color: COLORS.inkStrong,
    ...NUMERIC,
  },
  ctaWrap: {
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.xl,
  },
  cardInputWrap: {
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.xl,
  },
  // ── Card form ──
  cardFormContainer: {
    marginTop: SPACING.sm,
  },
  cardFormTitle: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    marginBottom: SPACING.md,
  },
  cardElementWrapper: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  stripeBadge: {
    alignItems: 'center',
    marginTop: SPACING.lg,
  },
  stripeBadgeText: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
  },
  processingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  processingText: {
    ...TYPE.h3,
    color: COLORS.white,
    marginTop: SPACING.md,
  },
})
