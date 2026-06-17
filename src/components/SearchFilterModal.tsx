import React, { useState } from 'react'
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  TextInput,
} from 'react-native'
import Slider from '@react-native-community/slider'
import { useTranslation } from 'react-i18next'
import { COLORS, SPACING, TYPE, RADII, NUMERIC } from '../theme/theme'
import { formatPrice } from '../utils/currency'
import { formatDate as formatLocaleDate } from '../utils/format'
import { X, Calendar } from 'lucide-react-native'
import { Button, Chip } from '../ui'

// Lazy-load DateTimePicker only on native — it doesn't work on web
let DateTimePicker: any = null
if (Platform.OS !== 'web') {
  DateTimePicker = require('@react-native-community/datetimepicker').default
}

export interface SearchFilters {
  priceMin: number
  priceMax: number
  bedrooms: number | null
  moveInDate: Date | null
}

interface SearchFilterModalProps {
  visible: boolean
  onClose: () => void
  onApply: (filters: SearchFilters) => void
  initialFilters?: SearchFilters
}

const DEFAULT_FILTERS: SearchFilters = {
  priceMin: 0,
  priceMax: 100000,
  bedrooms: null,
  moveInDate: null,
}

export default function SearchFilterModal({
  visible,
  onClose,
  onApply,
  initialFilters = DEFAULT_FILTERS,
}: SearchFilterModalProps) {
  const { t } = useTranslation()
  const [priceMin, setPriceMin] = useState(initialFilters.priceMin)
  const [priceMax, setPriceMax] = useState(initialFilters.priceMax)
  const [selectedBedrooms, setSelectedBedrooms] = useState<number | null>(
    initialFilters.bedrooms
  )
  const [moveInDate, setMoveInDate] = useState<Date | null>(
    initialFilters.moveInDate
  )
  const [showDatePicker, setShowDatePicker] = useState(false)

  const handleReset = () => {
    setPriceMin(DEFAULT_FILTERS.priceMin)
    setPriceMax(DEFAULT_FILTERS.priceMax)
    setSelectedBedrooms(DEFAULT_FILTERS.bedrooms)
    setMoveInDate(DEFAULT_FILTERS.moveInDate)
  }

  const handleApply = () => {
    onApply({
      priceMin,
      priceMax,
      bedrooms: selectedBedrooms,
      moveInDate,
    })
    onClose()
  }

  const formatDate = (date: Date | null) => {
    if (!date) return t('search.selectDate')
    return formatLocaleDate(date, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  const bedroomOptions = [1, 2, 3]

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>{t('search.filterTitle')}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={20} color={COLORS.inkMuted} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
          {/* Price Range Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('search.priceRangeLabel')}</Text>
            <View style={styles.priceDisplay}>
              <Text style={styles.priceText}>{formatPrice(priceMin)}</Text>
              <Text style={styles.priceSeparator}>—</Text>
              <Text style={styles.priceText}>{formatPrice(priceMax)}</Text>
            </View>

            {/* Min Price Slider */}
            <View style={styles.sliderContainer}>
              <Text style={styles.sliderLabel}>{t('search.minimumLabel')}</Text>
              <Slider
                style={styles.slider}
                minimumValue={0}
                maximumValue={100000}
                step={1000}
                value={priceMin}
                onValueChange={setPriceMin}
                minimumTrackTintColor={COLORS.primary}
                maximumTrackTintColor={COLORS.border}
                thumbTintColor={COLORS.primary}
              />
              <Text style={styles.sliderValue}>{formatPrice(priceMin)}</Text>
            </View>

            {/* Max Price Slider */}
            <View style={styles.sliderContainer}>
              <Text style={styles.sliderLabel}>{t('search.maximumLabel')}</Text>
              <Slider
                style={styles.slider}
                minimumValue={priceMin}
                maximumValue={200000}
                step={1000}
                value={priceMax}
                onValueChange={setPriceMax}
                minimumTrackTintColor={COLORS.primary}
                maximumTrackTintColor={COLORS.border}
                thumbTintColor={COLORS.primary}
              />
              <Text style={styles.sliderValue}>{formatPrice(priceMax)}</Text>
            </View>
          </View>

          {/* Bedrooms Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('search.bedroomsLabel')}</Text>
            <View style={styles.bedroomButtons}>
              {bedroomOptions.map((num) => (
                <Chip
                  key={num}
                  label={String(num)}
                  selected={selectedBedrooms === num}
                  onPress={() =>
                    setSelectedBedrooms(selectedBedrooms === num ? null : num)
                  }
                />
              ))}
              <Chip
                label={t('search.bedrooms3Plus')}
                selected={selectedBedrooms === 4}
                onPress={() =>
                  setSelectedBedrooms(selectedBedrooms === 4 ? null : 4)
                }
              />
            </View>
          </View>

          {/* Move-in Date Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{t('search.moveInDateLabel')}</Text>
              {moveInDate && (
                <TouchableOpacity onPress={() => setMoveInDate(null)}>
                  <Text style={styles.clearText}>{t('search.clearButton')}</Text>
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={styles.datePickerButton}
              onPress={() => setShowDatePicker(true)}
            >
              <Text style={styles.datePickerButtonText}>
                {formatDate(moveInDate)}
              </Text>
              <Calendar size={18} color={COLORS.inkStrong} strokeWidth={2} />
            </TouchableOpacity>

            {Platform.OS === 'web' ? (
              showDatePicker && (
                <TextInput
                  style={styles.webDateInput}
                  placeholder={t('search.dateInputPlaceholder')}
                  placeholderTextColor={COLORS.inkMuted}
                  defaultValue={moveInDate ? moveInDate.toISOString().split('T')[0] : ''}
                  onChangeText={(text) => {
                    const parsed = new Date(text)
                    if (!isNaN(parsed.getTime())) {
                      setMoveInDate(parsed)
                      setShowDatePicker(false)
                    }
                  }}
                  keyboardType="numeric"
                  autoFocus
                />
              )
            ) : (
              <>
                {showDatePicker && DateTimePicker && (
                  <DateTimePicker
                    value={moveInDate || new Date()}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    minimumDate={new Date()}
                    onChange={(event: any, selectedDate?: Date) => {
                      setShowDatePicker(Platform.OS === 'ios')
                      if (selectedDate) {
                        setMoveInDate(selectedDate)
                      }
                    }}
                  />
                )}
                {Platform.OS === 'ios' && showDatePicker && (
                  <TouchableOpacity
                    style={styles.doneButton}
                    onPress={() => setShowDatePicker(false)}
                  >
                    <Text style={styles.doneButtonText}>{t('search.doneButton')}</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>

          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.actionButtons}>
            <View style={styles.resetSlot}>
              <Button
                variant="secondary"
                label={t('search.resetButton')}
                onPress={handleReset}
              />
            </View>
            <View style={styles.applySlot}>
              <Button
                label={t('search.applyButton')}
                onPress={handleApply}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    paddingTop: SPACING.lg,
    paddingBottom: Platform.OS === 'ios' ? 40 : SPACING.lg,
    paddingHorizontal: SPACING.lg,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  headerTitle: {
    ...TYPE.h1,
    color: COLORS.inkStrong,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  section: {
    marginBottom: 28,
  },
  sectionTitle: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    marginBottom: SPACING.md,
  },
  priceDisplay: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
    paddingVertical: 12,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADII.md,
  },
  priceText: {
    ...TYPE.h2,
    color: COLORS.primary,
    ...NUMERIC,
  },
  priceSeparator: {
    ...TYPE.h2,
    color: COLORS.inkMuted,
    marginHorizontal: 12,
  },
  sliderContainer: {
    marginBottom: SPACING.md,
  },
  sliderLabel: {
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
    marginBottom: 4,
  },
  slider: {
    width: '100%',
    height: 40,
  },
  sliderValue: {
    ...TYPE.bodyMedium,
    color: COLORS.inkStrong,
    textAlign: 'right',
    marginTop: -4,
    ...NUMERIC,
  },
  bedroomButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  clearText: {
    ...TYPE.bodyMedium,
    color: COLORS.primary,
  },
  datePickerButton: {
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  datePickerButtonText: {
    ...TYPE.bodyLg,
    color: COLORS.ink,
  },
  doneButton: {
    alignSelf: 'flex-end',
    padding: SPACING.sm,
    marginTop: SPACING.sm,
  },
  doneButtonText: {
    ...TYPE.bodyLg,
    color: COLORS.primary,
  },
  webDateInput: {
    marginTop: SPACING.sm,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...TYPE.bodyLg,
    color: COLORS.inkStrong,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: SPACING.sm,
  },
  resetSlot: { flex: 1 },
  applySlot: { flex: 2 },
})
