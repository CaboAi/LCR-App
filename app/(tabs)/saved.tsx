import React, { useCallback, useEffect } from 'react'
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
  Platform,
  ScrollView,
} from 'react-native'
import Animated from 'react-native-reanimated'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Heart, BedDouble, ShowerHead, MapPin } from 'lucide-react-native'
import { useSession } from '../../src/providers/SessionProvider'
import { useSavedProperties } from '../../src/hooks/useSavedProperties'
import { getPropertyTypeLabel } from '../../src/constants/propertyOptions'
import { COLORS, SPACING, TYPE, RADII, NUMERIC } from '../../src/theme/theme'
import { formatPrice } from '../../src/utils/currency'
import { Card, Badge, EmptyState, staggeredEntering, ScreenContainer } from '../../src/ui'
import type { SavedPropertyWithDetails } from '../../src/services/savedPropertyService'

const { width: WINDOW_WIDTH } = Dimensions.get('window')
const MAX_CONTENT_WIDTH = 800
const IS_WEB = Platform.OS === 'web'
const CARD_WIDTH = IS_WEB
  ? Math.min(WINDOW_WIDTH - 32, MAX_CONTENT_WIDTH)
  : WINDOW_WIDTH - 32

function SavedPropertyCard({
  item,
  onPress,
  onUnsave,
}: {
  item: SavedPropertyWithDetails
  onPress: () => void
  onUnsave: () => void
}) {
  const { t } = useTranslation()
  const property = item.property
  const photos =
    property.photos && property.photos.length > 0
      ? property.photos
      : [`https://picsum.photos/seed/${property.id}-1/800/600`]

  return (
    <Card padded={false} onPress={onPress} style={styles.card}>
      <View style={styles.photoContainer}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
        >
          {photos.map((photo, index) => (
            <Image
              key={index}
              source={{ uri: photo }}
              style={styles.photo}
              resizeMode="cover"
            />
          ))}
        </ScrollView>
        {photos.length > 1 && (
          <View style={styles.indicatorContainer}>
            {photos.map((_, index) => (
              <View
                key={index}
                style={[
                  styles.indicator,
                  index === 0 && styles.indicatorActive,
                ]}
              />
            ))}
          </View>
        )}
        <TouchableOpacity
          style={styles.unsaveButton}
          onPress={(e) => {
            e.stopPropagation()
            onUnsave()
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Heart size={22} color={COLORS.primary} strokeWidth={2} fill={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.cardContent}>
        <View style={styles.priceRow}>
          <Text style={styles.price}>
            {formatPrice(property.monthly_rent_mxn)}
            <Text style={styles.priceLabel}>/{t('listing.perMonthAbbrev')}</Text>
          </Text>
          <Badge label={getPropertyTypeLabel(property.property_type, t)} tone="neutral" />
        </View>

        <View style={styles.addressRow}>
          <MapPin size={14} color={COLORS.inkMuted} strokeWidth={2} />
          <Text style={styles.address} numberOfLines={1}>
            {property.address}, {property.city}
          </Text>
        </View>

        <View style={styles.detailsRow}>
          <View style={styles.detailItem}>
            <BedDouble size={16} color={COLORS.inkMuted} strokeWidth={2} />
            <Text style={styles.detailText}>{t('listing.bedCount', { count: property.bedrooms })}</Text>
          </View>
          <View style={styles.detailItem}>
            <ShowerHead size={16} color={COLORS.inkMuted} strokeWidth={2} />
            <Text style={styles.detailText}>{t('listing.bathCount', { count: property.bathrooms })}</Text>
          </View>
        </View>
      </View>
    </Card>
  )
}

export default function SavedScreen() {
  const router = useRouter()
  const { t } = useTranslation()
  const { session, role, isDemo } = useSession()
  const userId = session?.user.id ?? null
  const { savedProperties, isLoading, error, refetch, toggleSave } =
    useSavedProperties(isDemo ? null : userId)

  useEffect(() => {
    if (role && role !== 'renter') {
      router.replace('/(tabs)')
    }
  }, [role])

  const handleCardPress = useCallback(
    (propertyId: string) => {
      router.push(`/listing/${propertyId}`)
    },
    [router]
  )

  const handleUnsave = useCallback(
    (propertyId: string) => {
      toggleSave(propertyId)
    },
    [toggleSave]
  )

  const renderItem = useCallback(
    ({ item, index }: { item: SavedPropertyWithDetails; index: number }) => (
      <Animated.View entering={staggeredEntering(index)}>
        <SavedPropertyCard
          item={item}
          onPress={() => handleCardPress(item.property_id)}
          onUnsave={() => handleUnsave(item.property_id)}
        />
      </Animated.View>
    ),
    [handleCardPress, handleUnsave]
  )

  if (!role || role !== 'renter') return null

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    )
  }

  if (isDemo) {
    return (
      <View style={styles.centered}>
        <EmptyState
          icon={<Heart size={64} color={COLORS.inkMuted} strokeWidth={1.5} />}
          title={t('listing.saved.demoTitle')}
          description={t('listing.saved.demoSubtitle')}
        />
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <ScreenContainer fill width="wide">
      <Text style={styles.screenTitle}>{t('listing.saved.screenTitle')}</Text>
      {error && <Text style={styles.errorText}>{t('errors.savedLoadFailed')}</Text>}
      <FlatList
        data={savedProperties}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={[
          styles.listContent,
          savedProperties.length === 0 && styles.listEmpty,
        ]}
        ListEmptyComponent={
          <EmptyState
            icon={<Heart size={64} color={COLORS.inkMuted} strokeWidth={1.5} />}
            title={t('listing.saved.emptyTitle')}
            description={t('listing.saved.emptySubtitle')}
          />
        }
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={refetch}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
        showsVerticalScrollIndicator={false}
      />
      </ScreenContainer>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.page,
  },
  screenTitle: {
    ...TYPE.h1,
    color: COLORS.inkStrong,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.sm,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.page,
    padding: SPACING.xl,
  },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.xl,
    gap: SPACING.md,
  },
  listEmpty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    ...TYPE.bodyMedium,
    color: COLORS.error,
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  card: {
    overflow: 'hidden',
    ...(IS_WEB
      ? { maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' as const, width: '100%' as any }
      : {}),
  },
  photoContainer: {
    position: 'relative',
    width: '100%',
    height: 200,
  },
  photo: {
    width: CARD_WIDTH,
    height: 200,
  },
  indicatorContainer: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  indicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  indicatorActive: {
    backgroundColor: COLORS.white,
  },
  unsaveButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardContent: {
    padding: SPACING.md,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  price: {
    ...TYPE.h2,
    color: COLORS.inkStrong,
    ...NUMERIC,
  },
  priceLabel: {
    ...TYPE.body,
    color: COLORS.inkMuted,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: SPACING.sm,
  },
  address: {
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
    flex: 1,
  },
  detailsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  detailText: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
  },
})
