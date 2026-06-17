import React, { useState, useEffect, useCallback } from 'react'
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Platform,
  RefreshControl,
} from 'react-native'
import { TrendingUp, Home, DollarSign } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useSession } from '../../src/providers/SessionProvider'
import { supabase } from '../../src/lib/supabase'
import { COLORS, SPACING, TYPE, RADII, NUMERIC } from '../../src/theme/theme'
import { formatPrice } from '../../src/utils/currency'
import { Card, EmptyState } from '../../src/ui'

interface PropertyIncome {
  propertyId: string
  address: string
  city: string
  totalReceived: number
  paymentCount: number
}

interface IncomeSummary {
  totalReceived: number
  byProperty: PropertyIncome[]
}

const IS_WEB = Platform.OS === 'web'
const MAX_CONTENT_WIDTH = 800

const MOCK_SUMMARY: IncomeSummary = {
  totalReceived: 240000,
  byProperty: [
    { propertyId: 'mock-1', address: 'Villa del Mar #45', city: 'Cabo San Lucas', totalReceived: 170000, paymentCount: 2 },
    { propertyId: 'mock-2', address: 'Condo Pacifico Penthouse', city: 'San Jose del Cabo', totalReceived: 70000, paymentCount: 1 },
  ],
}

export default function RentalIncomeScreen() {
  const { t } = useTranslation()
  const { session, role, isDemo } = useSession()
  const [summary, setSummary] = useState<IncomeSummary | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchIncome = useCallback(async () => {
    if (isDemo) {
      setSummary(MOCK_SUMMARY)
      setLoading(false)
      return
    }
    if (!session?.user.id) {
      setLoading(false)
      return
    }

    setLoading(true)
    const { data, error } = await supabase
      .from('payments')
      .select(`
        id,
        amount_mxn,
        payment_type,
        status,
        lease_id,
        lease:leases (
          id,
          property:properties (id, address, city)
        )
      `)
      .eq('recipient_id', session.user.id)
      .eq('status', 'completed')
      .order('created_at', { ascending: false })

    if (!error && data) {
      const byPropertyMap: Record<string, PropertyIncome> = {}
      let total = 0

      data.forEach((p: any) => {
        const property = p.lease?.property
        if (!property) return
        total += Number(p.amount_mxn)
        if (!byPropertyMap[property.id]) {
          byPropertyMap[property.id] = {
            propertyId: property.id,
            address: property.address,
            city: property.city,
            totalReceived: 0,
            paymentCount: 0,
          }
        }
        byPropertyMap[property.id].totalReceived += Number(p.amount_mxn)
        byPropertyMap[property.id].paymentCount += 1
      })

      setSummary({
        totalReceived: total,
        byProperty: Object.values(byPropertyMap),
      })
    }
    setLoading(false)
  }, [session?.user.id, isDemo])

  useEffect(() => {
    fetchIncome()
  }, [fetchIncome])

  if (!role || (role !== 'landlord' && role !== 'agent')) return null

  return (
    <View style={styles.mainWrapper}>
      <View style={styles.container}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={fetchIncome}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
        >
          <Text style={styles.screenTitle}>{t('payment.income.screenTitle')}</Text>

          {loading ? (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
          ) : (
            <>
              {/* Total received card */}
              <View style={styles.totalCard}>
                <View style={styles.totalIconWrap}>
                  <TrendingUp size={28} color={COLORS.white} strokeWidth={2} />
                </View>
                <View style={styles.totalInfo}>
                  <Text style={styles.totalLabel}>{t('payment.income.totalReceivedLabel')}</Text>
                  <Text style={styles.totalAmount}>
                    {formatPrice(summary?.totalReceived ?? 0)}
                  </Text>
                  <Text style={styles.totalSub}>{t('payment.income.totalSubLabel')}</Text>
                </View>
              </View>

              {/* Per-property breakdown */}
              <Text style={styles.sectionTitle}>{t('payment.income.byPropertyTitle')}</Text>

              {(summary?.byProperty.length ?? 0) === 0 ? (
                <EmptyState
                  icon={<DollarSign size={48} color={COLORS.inkMuted} strokeWidth={1.5} />}
                  title={t('payment.income.emptyTitle')}
                  description={t('payment.income.emptySubtitle')}
                />
              ) : (
                summary!.byProperty.map((prop) => (
                  <Card key={prop.propertyId} padded style={styles.propertyCard}>
                    <View style={styles.propertyIconWrap}>
                      <Home size={20} color={COLORS.primary} strokeWidth={2} />
                    </View>
                    <View style={styles.propertyInfo}>
                      <Text style={styles.propertyAddress} numberOfLines={1}>
                        {prop.address}
                      </Text>
                      <Text style={styles.propertyCity}>{prop.city}</Text>
                      <Text style={styles.propertyPayments}>
                        {t('payment.income.paymentCount', { count: prop.paymentCount })}
                      </Text>
                    </View>
                    <Text style={styles.propertyAmount}>
                      {formatPrice(prop.totalReceived)}
                    </Text>
                  </Card>
                ))
              )}
            </>
          )}
        </ScrollView>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  mainWrapper: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: COLORS.page,
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    backgroundColor: COLORS.surface,
    ...(IS_WEB
      ? {
          shadowColor: COLORS.inkStrong,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.08,
          shadowRadius: 12,
        }
      : {}),
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 60,
  },
  screenTitle: {
    ...TYPE.h1,
    color: COLORS.inkStrong,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
  },
  centered: {
    paddingVertical: 80,
    alignItems: 'center',
  },
  // Hero card uses primaryPressed (deeper terracotta) so full-opacity white text
  // clears AA at every size (~6.1:1). Hierarchy via size/weight, not opacity.
  totalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryPressed,
    borderRadius: RADII.xl,
    padding: SPACING.lg,
    marginBottom: SPACING.xl,
    shadowColor: COLORS.primaryPressed,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  totalIconWrap: {
    width: 52,
    height: 52,
    borderRadius: RADII.full,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
  },
  totalInfo: {
    flex: 1,
  },
  totalLabel: {
    ...TYPE.bodyMedium,
    color: COLORS.white,
    marginBottom: 2,
  },
  totalAmount: {
    ...TYPE.display,
    color: COLORS.white,
    ...NUMERIC,
  },
  totalSub: {
    ...TYPE.caption,
    color: COLORS.white,
    marginTop: 2,
  },
  sectionTitle: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    marginBottom: SPACING.md,
  },
  propertyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  propertyIconWrap: {
    width: 40,
    height: 40,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
  },
  propertyInfo: {
    flex: 1,
  },
  propertyAddress: {
    ...TYPE.bodyMedium,
    color: COLORS.inkStrong,
    marginBottom: 1,
  },
  propertyCity: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
    marginBottom: 2,
  },
  propertyPayments: {
    ...TYPE.micro,
    color: COLORS.inkMuted,
  },
  propertyAmount: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    marginLeft: SPACING.sm,
    ...NUMERIC,
  },
})
