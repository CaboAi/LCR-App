import React, { useState, useEffect, useCallback } from 'react'
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Image,
  FlatList,
  Dimensions,
  Platform,
  ScrollView,
} from 'react-native'
import Animated from 'react-native-reanimated'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../src/lib/supabase'
import { COLORS, SPACING, FONTS, TYPE, RADII, NUMERIC } from '../../src/theme/theme'
import type { Property as DBProperty } from '../../src/types/database'
import { getPropertyTypeLabel } from '../../src/constants/propertyOptions'
import SearchFilterModal from '../../src/components/SearchFilterModal'
import type { SearchFilters } from '../../src/components/SearchFilterModal'
import { formatPrice } from '../../src/utils/currency'
import { formatDate } from '../../src/utils/format'
import {
  Search as SearchIcon,
  X,
  SlidersHorizontal,
  BedDouble,
  ShowerHead,
  Star,
  Home,
  Calendar,
  Heart,
} from 'lucide-react-native'
import { useSavedProperties } from '../../src/hooks/useSavedProperties'
import { useSession } from '../../src/providers/SessionProvider'
import { Card, Button, Badge, EmptyState, Skeleton, staggeredEntering } from '../../src/ui'

interface PropertyWithRating extends DBProperty {
  avg_rating?: number
  review_count?: number
}

const DEFAULT_FILTERS: SearchFilters = {
  priceMin: 0,
  priceMax: 100000,
  bedrooms: null,
  moveInDate: null,
}

const { width: WINDOW_WIDTH } = Dimensions.get('window')
const MAX_CONTENT_WIDTH = 800
const IS_WEB = Platform.OS === 'web'
const CARD_WIDTH = IS_WEB
  ? Math.min(WINDOW_WIDTH - 32, MAX_CONTENT_WIDTH)
  : WINDOW_WIDTH - 32

function hasActiveFilters(filters: SearchFilters): boolean {
  return (
    filters.priceMin > 0 ||
    filters.priceMax < 100000 ||
    filters.bedrooms !== null ||
    filters.moveInDate !== null
  )
}

function countActiveFilters(filters: SearchFilters): number {
  let count = 0
  if (filters.priceMin > 0 || filters.priceMax < 100000) count++
  if (filters.bedrooms !== null) count++
  if (filters.moveInDate !== null) count++
  return count
}

function formatChipDate(date: Date): string {
  return formatDate(date, {
    month: 'short',
    day: 'numeric',
  })
}

function SkeletonCard() {
  return (
    <View style={styles.skeletonCard}>
      <Skeleton height={220} radius={0} />
      <View style={styles.skeletonBody}>
        <Skeleton width="40%" height={22} />
        <Skeleton width="70%" height={16} />
        <Skeleton width="50%" height={16} />
      </View>
    </View>
  )
}

export default function SearchScreen() {
  const router = useRouter()
  const { t } = useTranslation()
  const { session, role } = useSession()
  const { toggleSave, isPropertySaved } = useSavedProperties(session?.user?.id ?? null)
  const [properties, setProperties] = useState<PropertyWithRating[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [showFilterModal, setShowFilterModal] = useState(false)
  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS)

  const fetchProperties = useCallback(async () => {
    try {
      setLoading(true)
      let query = supabase.from('properties').select('*').eq('status', 'active')

      if (searchQuery.trim()) {
        query = query.or(
          `address.ilike.%${searchQuery.trim()}%,city.ilike.%${searchQuery.trim()}%`
        )
      }

      query = query
        .gte('monthly_rent_mxn', filters.priceMin)
        .lte('monthly_rent_mxn', filters.priceMax)

      if (filters.bedrooms !== null) {
        if (filters.bedrooms === 4) {
          query = query.gte('bedrooms', 3)
        } else {
          query = query.eq('bedrooms', filters.bedrooms)
        }
      }

      if (filters.moveInDate !== null) {
        const moveInDateStr = filters.moveInDate.toISOString().split('T')[0]
        query = query.lte('available_from', moveInDateStr)
      }

      const { data, error } = await query.order('created_at', {
        ascending: false,
      })

      if (!error && data && data.length > 0) {
        const propertyIds = data.map((p: any) => p.id)
        const { data: ratingsData } = await (
          supabase.from('ratings') as any
        )
          .select('property_id, rating')
          .in('property_id', propertyIds)
          .eq('category', 'property')

        const withRatings: PropertyWithRating[] = data.map((p: any) => {
          const pRatings =
            ratingsData?.filter((r: any) => r.property_id === p.id) || []
          const avg =
            pRatings.length > 0
              ? pRatings.reduce((acc: number, r: any) => acc + r.rating, 0) /
                pRatings.length
              : undefined
          return {
            ...p,
            avg_rating: avg,
            review_count: pRatings.length,
          }
        })
        setProperties(withRatings)
      } else {
        setProperties([])
      }
    } catch (err) {
      console.error('Error fetching search properties:', err)
      setProperties([])
    } finally {
      setLoading(false)
    }
  }, [searchQuery, filters])

  useEffect(() => {
    const debounce = setTimeout(() => {
      fetchProperties()
    }, 300)
    return () => clearTimeout(debounce)
  }, [fetchProperties])

  const handleApplyFilters = (newFilters: SearchFilters) => {
    setFilters(newFilters)
  }

  const removePriceFilter = () => {
    setFilters((prev) => ({ ...prev, priceMin: 0, priceMax: 100000 }))
  }

  const removeBedroomFilter = () => {
    setFilters((prev) => ({ ...prev, bedrooms: null }))
  }

  const removeDateFilter = () => {
    setFilters((prev) => ({ ...prev, moveInDate: null }))
  }

  const handleCardPress = (property: PropertyWithRating) => {
    router.push(`/listing/${property.id}`)
  }

  const renderFilterChips = () => {
    const chips: React.ReactNode[] = []
    const hasPriceFilter = filters.priceMin > 0 || filters.priceMax < 100000
    if (hasPriceFilter) {
      chips.push(
        <TouchableOpacity
          key="price"
          style={styles.chip}
          onPress={removePriceFilter}
        >
          <Text style={styles.chipText}>
            {formatPrice(filters.priceMin)} - {formatPrice(filters.priceMax)}
          </Text>
          <X size={14} color={COLORS.primary} strokeWidth={2} />
        </TouchableOpacity>
      )
    }
    if (filters.bedrooms !== null) {
      chips.push(
        <TouchableOpacity
          key="bedrooms"
          style={styles.chip}
          onPress={removeBedroomFilter}
        >
          <Text style={styles.chipText}>
            {t('search.bedroomChipLabel', { label: filters.bedrooms === 4 ? t('search.bedrooms3Plus') : filters.bedrooms })}
          </Text>
          <X size={14} color={COLORS.primary} strokeWidth={2} />
        </TouchableOpacity>
      )
    }
    if (filters.moveInDate !== null) {
      chips.push(
        <TouchableOpacity
          key="date"
          style={styles.chip}
          onPress={removeDateFilter}
        >
          <Calendar size={14} color={COLORS.primary} strokeWidth={2} />
          <Text style={styles.chipText}>
            {formatChipDate(filters.moveInDate)}
          </Text>
          <X size={14} color={COLORS.primary} strokeWidth={2} />
        </TouchableOpacity>
      )
    }
    return chips
  }

  const renderCard = ({ item, index }: { item: PropertyWithRating; index: number }) => {
    const photos =
      item.photos && item.photos.length > 0
        ? item.photos
        : [
            `https://picsum.photos/seed/${item.id}-1/800/600`,
            `https://picsum.photos/seed/${item.id}-2/800/600`,
          ]

    return (
      <Animated.View entering={staggeredEntering(index)}>
        <Card padded={false} onPress={() => handleCardPress(item)} style={styles.card}>
          <View style={styles.photoContainer}>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
            >
              {photos.map((photo, photoIndex) => (
                <Image
                  key={photoIndex}
                  source={{ uri: photo }}
                  style={styles.photo}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
            {photos.length > 1 && (
              <View style={styles.indicatorContainer}>
                {photos.map((_, photoIndex) => (
                  <View
                    key={photoIndex}
                    style={[styles.indicator, photoIndex === 0 && styles.indicatorActive]}
                  />
                ))}
              </View>
            )}
            {role === 'renter' && (
              <TouchableOpacity
                style={styles.heartButton}
                onPress={() => toggleSave(item.id)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Heart
                  size={18}
                  color={isPropertySaved(item.id) ? COLORS.primary : COLORS.inkMuted}
                  fill={isPropertySaved(item.id) ? COLORS.primary : 'none'}
                  strokeWidth={2}
                />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.cardContent}>
            <View style={styles.priceRow}>
              <Text style={styles.price}>
                {formatPrice(item.monthly_rent_mxn)}
                <Text style={styles.priceLabel}>/{t('listing.perMonth', 'mo')}</Text>
              </Text>
              <Badge label={getPropertyTypeLabel(item.property_type, t)} tone="neutral" />
            </View>

            <View style={styles.ratingRow}>
              <View style={styles.ratingInner}>
                <Star
                  size={14}
                  color={COLORS.warning}
                  fill={COLORS.warning}
                  strokeWidth={2}
                />
                <Text style={styles.ratingText}>
                  {item.avg_rating ? item.avg_rating.toFixed(1) : t('listing.card.ratingNew')}
                  {item.review_count ? ` (${item.review_count})` : ''}
                </Text>
              </View>
            </View>

            <Text style={styles.address} numberOfLines={1}>
              {item.address}
            </Text>
            <Text style={styles.city}>{item.city}</Text>

            <View style={styles.detailsRow}>
              <View style={styles.detailItem}>
                <BedDouble size={18} color={COLORS.inkMuted} strokeWidth={2} />
                <Text style={styles.detailText}>
                  {t('listing.bedCount', { count: item.bedrooms })}
                </Text>
              </View>
              <View style={styles.detailItem}>
                <ShowerHead size={18} color={COLORS.inkMuted} strokeWidth={2} />
                <Text style={styles.detailText}>
                  {t('listing.bathCount', { count: item.bathrooms })}
                </Text>
              </View>
            </View>
          </View>
        </Card>
      </Animated.View>
    )
  }

  const activeCount = countActiveFilters(filters)
  const filterChips = renderFilterChips()

  return (
    <View style={styles.mainWrapper}>
      <View style={styles.container}>
        {/* Search bar + filter button */}
        <View style={styles.searchContainer}>
          <View style={styles.searchBar}>
            <SearchIcon
              size={16}
              color={COLORS.inkMuted}
              strokeWidth={2}
              style={{ marginRight: SPACING.sm }}
            />
            <TextInput
              style={styles.searchInput}
              placeholder={t('search.placeholder', 'Search by address or city...')}
              placeholderTextColor={COLORS.inkMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="words"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={16} color={COLORS.inkMuted} strokeWidth={2} />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={[
              styles.filterButton,
              activeCount > 0 && styles.filterButtonActive,
            ]}
            onPress={() => setShowFilterModal(true)}
          >
            <SlidersHorizontal
              size={20}
              color={activeCount > 0 ? COLORS.white : COLORS.inkMuted}
              strokeWidth={2}
            />
            {activeCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{activeCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Active filter chips */}
        {filterChips.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipContainer}
          >
            {filterChips}
          </ScrollView>
        )}

        {/* Results count */}
        {!loading && (
          <View style={styles.resultsContainer}>
            <Text style={styles.resultsText}>
              {t('listing.feed.resultsCount', { count: properties.length })}
            </Text>
          </View>
        )}

        {/* Content area */}
        {loading ? (
          <View style={styles.listContent}>
            {[0, 1, 2].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </View>
        ) : properties.length === 0 ? (
          <EmptyState
            icon={<Home size={64} color={COLORS.inkMuted} strokeWidth={2} />}
            title={t('search.emptyTitle')}
            description={t('listing.feed.emptySubtitle')}
            action={
              hasActiveFilters(filters) ? (
                <Button
                  label={t('search.clearAllFilters')}
                  onPress={() => setFilters(DEFAULT_FILTERS)}
                />
              ) : undefined
            }
          />
        ) : (
          <FlatList
            data={properties}
            renderItem={renderCard}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )}

        <SearchFilterModal
          visible={showFilterModal}
          onClose={() => setShowFilterModal(false)}
          onApply={handleApplyFilters}
          initialFilters={filters}
        />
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
  searchContainer: {
    flexDirection: 'row',
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.md,
    height: 48,
  },
  searchInput: {
    flex: 1,
    ...TYPE.bodyLg,
    color: COLORS.inkStrong,
    outlineStyle: 'none',
  } as any,
  filterButton: {
    width: 48,
    height: 48,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterButtonActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.surface,
  },
  filterBadgeText: {
    color: COLORS.white,
    fontSize: 11,
    fontFamily: FONTS.bold,
  },
  chipContainer: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: 8,
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryTint,
    borderRadius: RADII.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: {
    ...TYPE.bodyMedium,
    color: COLORS.primary,
  },
  resultsContainer: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    backgroundColor: COLORS.surfaceAlt,
  },
  resultsText: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.lg,
  },
  card: { overflow: 'hidden' },
  skeletonCard: { backgroundColor: COLORS.surface, borderRadius: RADII.lg, overflow: 'hidden' },
  skeletonBody: { padding: SPACING.md, gap: SPACING.sm },
  photoContainer: {
    width: '100%',
    height: 280,
    backgroundColor: COLORS.surfaceAlt,
    position: 'relative' as const,
  },
  heartButton: {
    position: 'absolute' as const,
    top: 8,
    right: 8,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    zIndex: 10,
  },
  photo: {
    width: CARD_WIDTH,
    height: 280,
  },
  indicatorContainer: {
    position: 'absolute',
    bottom: SPACING.md,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  indicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  indicatorActive: {
    backgroundColor: COLORS.white,
    width: 8,
    height: 8,
  },
  cardContent: {
    padding: SPACING.md,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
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
  ratingRow: {
    marginBottom: SPACING.sm,
  },
  ratingInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    ...TYPE.bodyMedium,
    color: COLORS.inkStrong,
    ...NUMERIC,
  },
  address: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    marginBottom: SPACING.xs,
  },
  city: {
    ...TYPE.body,
    color: COLORS.inkMuted,
    marginBottom: SPACING.md,
  },
  detailsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailText: {
    ...TYPE.bodyMedium,
    color: COLORS.ink,
  },
})
