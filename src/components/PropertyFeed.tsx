import React, { useState, useEffect, useCallback } from 'react'
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Image,
  Dimensions,
  ScrollView,
  FlatList,
  Platform,
  Alert,
} from 'react-native'
import Animated from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import { getErrorMessage } from '../i18n/errors'
import { supabase } from '../lib/supabase'
import { COLORS, SPACING, FONTS, TYPE, RADII, NUMERIC } from '../theme/theme'
import { UserRole, Property as DBProperty } from '../types/database'
import { getPropertyTypeLabel } from '../constants/propertyOptions'
import SearchFilterModal, { SearchFilters } from './SearchFilterModal'
import PropertyDetail from './PropertyDetail'
import { Session } from '@supabase/supabase-js'
import { formatPrice } from '../utils/currency'
import { BedDouble, ShowerHead, Star, Search as SearchIcon, X, SlidersHorizontal, Home, Heart } from 'lucide-react-native'
import { useSavedProperties } from '../hooks/useSavedProperties'
import { useSession } from '../providers/SessionProvider'
import { Card, Button, Chip, Badge, EmptyState, Skeleton, staggeredEntering } from '../ui'

interface Property extends DBProperty {
  avg_rating?: number
  review_count?: number
}

const { width: WINDOW_WIDTH } = Dimensions.get('window')
const MAX_CONTENT_WIDTH = 800
const IS_WEB = Platform.OS === 'web'
const CARD_WIDTH = IS_WEB ? Math.min(WINDOW_WIDTH - 32, MAX_CONTENT_WIDTH) : WINDOW_WIDTH - 32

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

const PropertyCard = ({
  item,
  role,
  isDemo,
  onOpenDetail,
  onToggleSave,
  isSaved,
}: {
  item: Property;
  role?: UserRole;
  isDemo?: boolean;
  onOpenDetail: (p: Property) => void;
  onToggleSave?: (propertyId: string) => void;
  isSaved?: boolean;
}) => {
  const { t } = useTranslation()
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0)
  const [sendingLead, setSendingLead] = useState(false)

  const handleInterest = async () => {
    try {
      setSendingLead(true)
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        Alert.alert(t('listing.interest.signInTitle'), t('listing.interest.signInMessage'))
        return
      }

      if (isDemo) {
        Alert.alert(t('listing.interest.successTitleDemo'), t('listing.interest.notifiedMessage'))
        return
      }

      // Check for existing lead to prevent duplicates
      const { data: existing } = await supabase
        .from('leads')
        .select('id')
        .eq('property_id', item.id)
        .eq('renter_id', user.id)
        .maybeSingle()

      if (existing) {
        Alert.alert(t('listing.interest.alreadySentTitle'), t('listing.interest.alreadySentMessage'))
        return
      }

      const { error } = await supabase
        .from('leads')
        .insert({
          property_id: item.id,
          renter_id: user.id,
          status: 'Interested',
          message: t('listing.interest.defaultMessage'),
        } as any)

      if (error) {
        console.error('[Lead] insert error:', error.message, error.details)
        throw error
      }

      Alert.alert(t('common.alerts.success'), t('listing.interest.notifiedMessage'))
    } catch (error: any) {
      console.error('[Lead] handleInterest failed:', error?.message || error)
      Alert.alert(t('common.alerts.error'), getErrorMessage('errors.interestFailed', t))
    } finally {
      setSendingLead(false)
    }
  }

  const handleScroll = (event: any) => {
    const offsetX = event.nativeEvent.contentOffset.x
    const index = Math.round(offsetX / CARD_WIDTH)
    setCurrentPhotoIndex(index)
  }

  const photos = item.photos && item.photos.length > 0
    ? item.photos
    : [
        `https://picsum.photos/seed/${item.id}-1/800/600`,
        `https://picsum.photos/seed/${item.id}-2/800/600`,
        `https://picsum.photos/seed/${item.id}-3/800/600`,
      ]

  return (
    <Card padded={false} onPress={() => onOpenDetail(item)} style={styles.card}>
      <View style={styles.photoCarousel}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={handleScroll}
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
                  currentPhotoIndex === index && styles.indicatorActive,
                ]}
              />
            ))}
          </View>
        )}
        {role === 'renter' && onToggleSave && (
          <TouchableOpacity
            style={styles.heartButton}
            onPress={() => onToggleSave(item.id)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Heart
              size={18}
              color={isSaved ? COLORS.primary : COLORS.inkMuted}
              fill={isSaved ? COLORS.primary : 'none'}
              strokeWidth={2}
            />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.cardContent}>
        <View style={styles.priceRow}>
          <Text style={styles.price}>
            {formatPrice(item.monthly_rent_mxn)}
            <Text style={styles.priceLabel}>/{t('listing.perMonth')}</Text>
          </Text>
          <Badge label={getPropertyTypeLabel(item.property_type, t)} tone="neutral" />
        </View>

        <View style={styles.ratingRow}>
          <View style={styles.ratingInner}>
            <Star size={14} color={COLORS.warning} fill={COLORS.warning} strokeWidth={2} />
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
            <Text style={styles.detailText}>{t('listing.bedCount', { count: item.bedrooms })}</Text>
          </View>
          <View style={styles.detailItem}>
            <ShowerHead size={18} color={COLORS.inkMuted} strokeWidth={2} />
            <Text style={styles.detailText}>{t('listing.bathCount', { count: item.bathrooms })}</Text>
          </View>
        </View>

        {role === 'renter' && (
          <Button
            label={t('listing.expressInterestButton')}
            onPress={handleInterest}
            loading={sendingLead}
            style={styles.interestButton}
          />
        )}
      </View>
    </Card>
  )
}

interface PropertyFeedProps {
  role?: UserRole
  isDemo?: boolean
}

export default function PropertyFeed({ role, isDemo }: PropertyFeedProps) {
  const { t } = useTranslation()
  const { session } = useSession()
  const { toggleSave, isPropertySaved } = useSavedProperties(session?.user?.id ?? null)
  const [properties, setProperties] = useState<Property[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [showFilterModal, setShowFilterModal] = useState(false)
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null)
  const [showRatingModal, setShowRatingModal] = useState<{ propertyId: string, renterId: string } | null>(null)
  const [filters, setFilters] = useState<SearchFilters>({
    priceMin: 0,
    priceMax: 100000,
    bedrooms: null,
    moveInDate: null,
  })
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc'>('newest')

  const fetchProperties = useCallback(async () => {
    try {
      setLoading(true)
      let query = supabase.from('properties').select('*').eq('status', 'active')

      if (searchQuery.trim()) {
        query = query.ilike('city', `%${searchQuery.trim()}%`)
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

      const orderCol = sortBy === 'newest' ? 'created_at' : 'monthly_rent_mxn'
      const orderAsc = sortBy === 'price_asc'
      const { data, error } = isDemo ? { data: null, error: null } : await query.order(orderCol, { ascending: orderAsc })

      let finalProperties: Property[] = []

      if (!error && data && data.length > 0) {
        // Fetch ratings for these properties
        const propertyIds = data.map((p: any) => p.id)
        const { data: ratingsData } = await (supabase
          .from('ratings') as any)
          .select('property_id, rating')
          .in('property_id', propertyIds)
          .eq('category', 'property')

        finalProperties = data.map((p: any) => {
          const pRatings = ratingsData?.filter((r: any) => r.property_id === p.id) || []
          const avg = pRatings.length > 0
            ? pRatings.reduce((acc: number, r: any) => acc + r.rating, 0) / pRatings.length
            : undefined
          return {
            ...p,
            avg_rating: avg,
            review_count: pRatings.length
          }
        })
      } else {
        // Fallback mock data for a WOW factor if DB is empty
        const mockProperties: Property[] = [
          {
            id: 'mock-1',
            address: 'Villa del Mar #45',
            city: 'Cabo San Lucas',
            property_type: 'villa',
            bedrooms: 4,
            bathrooms: 4.5,
            monthly_rent_mxn: 85000,
            status: 'active',
            available_from: new Date().toISOString(),
            landlord_id: 'mock-landlord',
            agent_id: null,
            latitude: 0,
            longitude: 0,
            description: 'Luxury villa',
            house_rules: '',
            amenities: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            photos: [
              'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80',
              'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=800&q=80',
            ]
          },
          {
            id: 'mock-2',
            address: 'Condo Pacifico Penthouse',
            city: 'San Jose del Cabo',
            property_type: 'condo',
            bedrooms: 2,
            bathrooms: 2,
            monthly_rent_mxn: 35000,
            status: 'active',
            available_from: new Date().toISOString(),
            landlord_id: 'mock-landlord',
            agent_id: null,
            latitude: 0,
            longitude: 0,
            description: 'Beautiful condo',
            house_rules: '',
            amenities: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            photos: [
              'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80',
              'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=800&q=80',
            ]
          },
          {
            id: 'mock-3',
            address: 'Baja Sands Loft',
            city: 'Cabo San Lucas',
            property_type: 'apartment',
            bedrooms: 1,
            bathrooms: 1,
            monthly_rent_mxn: 18500,
            status: 'active',
            available_from: new Date().toISOString(),
            landlord_id: 'mock-landlord',
            agent_id: null,
            latitude: 0,
            longitude: 0,
            description: 'Cozy loft',
            house_rules: '',
            amenities: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            photos: [
              'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=800&q=80',
            ]
          }
        ]
        finalProperties = mockProperties
      }
      setProperties(finalProperties)
    } catch (error) {
      console.error('Error fetching properties:', error)
    } finally {
      setLoading(false)
    }
  }, [searchQuery, filters, sortBy])

  useEffect(() => {
    fetchProperties()
  }, [fetchProperties])

  const activeFilterCount = () => {
    let count = 0
    if (filters.bedrooms !== null) count++
    if (filters.priceMin > 0 || filters.priceMax < 100000) count++
    if (filters.moveInDate !== null) count++
    return count
  }

  return (
    <View style={styles.mainWrapper}>
      <View style={styles.container}>
        <View style={styles.searchContainer}>
          <View style={styles.searchBar}>
            <SearchIcon size={16} color={COLORS.inkMuted} strokeWidth={2} style={{ marginRight: SPACING.sm }} />
            <TextInput
              style={styles.searchInput}
              placeholder={t('search.placeholder')}
              placeholderTextColor={COLORS.inkMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="words"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <X size={16} color={COLORS.inkMuted} strokeWidth={2} />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={[styles.filterButton, activeFilterCount() > 0 && styles.filterButtonActive]}
            onPress={() => setShowFilterModal(true)}
          >
            <SlidersHorizontal size={20} color={activeFilterCount() > 0 ? COLORS.white : COLORS.inkMuted} strokeWidth={2} />
            {activeFilterCount() > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{activeFilterCount()}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.sortContainer}>
          {(['newest', 'price_asc', 'price_desc'] as const).map((option) => {
            const label = option === 'newest' ? t('listing.sort.newest') : option === 'price_asc' ? t('listing.sort.priceAsc') : t('listing.sort.priceDesc')
            return (
              <Chip
                key={option}
                label={label}
                selected={sortBy === option}
                onPress={() => setSortBy(option)}
              />
            )
          })}
        </View>

        {!loading && (
          <View style={styles.resultsContainer}>
            <Text style={styles.resultsText}>{t('listing.feed.resultsCount', { count: properties.length })}</Text>
          </View>
        )}

        {loading ? (
          <View style={styles.listContent}>
            {[0, 1, 2].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </View>
        ) : properties.length === 0 ? (
          <EmptyState
            icon={<Home size={64} color={COLORS.inkMuted} strokeWidth={2} />}
            title={t('listing.feed.emptyTitle')}
            description={t('listing.feed.emptySubtitle')}
          />
        ) : (
          <FlatList
            data={properties}
            renderItem={({ item, index }) => (
              <Animated.View entering={staggeredEntering(index)}>
                <PropertyCard
                  item={item}
                  role={role}
                  isDemo={isDemo}
                  onOpenDetail={(p) => setSelectedProperty(p)}
                  onToggleSave={(id) => toggleSave(id)}
                  isSaved={isPropertySaved(item.id)}
                />
              </Animated.View>
            )}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )}

        <SearchFilterModal
          visible={showFilterModal}
          onClose={() => setShowFilterModal(false)}
          onApply={(newFilters) => setFilters(newFilters)}
          initialFilters={filters}
        />

        {selectedProperty && (
          <PropertyDetail
            property={selectedProperty}
            onClose={() => setSelectedProperty(null)}
          />
        )}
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
    ...(IS_WEB ? {
      shadowColor: COLORS.inkStrong,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 12,
    } : {}),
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
  searchInput: { flex: 1, ...TYPE.bodyLg, color: COLORS.inkStrong, outlineStyle: 'none' } as any,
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
  filterBadgeText: { color: COLORS.white, fontSize: 11, fontFamily: FONTS.bold },
  sortContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  resultsContainer: { paddingHorizontal: SPACING.md, paddingVertical: 12, backgroundColor: COLORS.surfaceAlt },
  resultsText: { ...TYPE.caption, color: COLORS.inkMuted },
  listContent: { padding: SPACING.md, gap: SPACING.lg },
  card: { overflow: 'hidden' },
  skeletonCard: { backgroundColor: COLORS.surface, borderRadius: RADII.lg, overflow: 'hidden' },
  skeletonBody: { padding: SPACING.md, gap: SPACING.sm },
  photoCarousel: { width: '100%', height: 280, backgroundColor: COLORS.surfaceAlt, position: 'relative' as const },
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
  photo: { width: CARD_WIDTH, height: 280 },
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
  indicator: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255, 255, 255, 0.4)' },
  indicatorActive: { backgroundColor: COLORS.white, width: 8, height: 8 },
  cardContent: { padding: SPACING.md },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
  price: { ...TYPE.h2, color: COLORS.inkStrong, ...NUMERIC },
  priceLabel: { ...TYPE.body, color: COLORS.inkMuted },
  address: { ...TYPE.h3, color: COLORS.inkStrong, marginBottom: SPACING.xs },
  city: { ...TYPE.body, color: COLORS.inkMuted, marginBottom: SPACING.md },
  detailsRow: { flexDirection: 'row', gap: SPACING.md },
  detailItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailText: { ...TYPE.bodyMedium, color: COLORS.ink },
  interestButton: { marginTop: SPACING.md },
  ratingRow: {
    marginBottom: SPACING.sm,
  },
  ratingInner: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: {
    ...TYPE.bodyMedium,
    color: COLORS.inkStrong,
    ...NUMERIC,
  },
})
