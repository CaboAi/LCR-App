import React, { useState } from 'react'
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Platform,
} from 'react-native'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { RatingCategory } from '../types/database'
import { COLORS, SPACING, TYPE, RADII, ELEVATION } from '../theme/theme'
import { Star } from 'lucide-react-native'
import { Input, Button } from '../ui'

const IS_WEB = Platform.OS === 'web'

interface ReviewSystemProps {
  propertyId?: string
  renterId?: string
  raterId: string
  category: RatingCategory
  onSubmitSuccess?: () => void
  onCancel?: () => void
}

export default function ReviewSystem({
  propertyId,
  renterId,
  raterId,
  category,
  onSubmitSuccess,
  onCancel,
}: ReviewSystemProps) {
  const { t } = useTranslation()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (rating === 0) {
      Alert.alert(t('review.selectionRequiredTitle'), t('review.selectionRequiredMessage'))
      return
    }

    try {
      setIsSubmitting(true)

      const { error } = await (supabase.from('ratings') as any).insert({
        property_id: propertyId,
        renter_id: renterId,
        rater_id: raterId,
        category,
        rating,
        comment: comment.trim() || null,
      })

      if (error) throw error

      if (!IS_WEB) {
        Alert.alert(t('review.thankYouTitle'), t('review.submittedMessage'))
      } else {
        console.log('Review submitted successfully')
      }

      if (onSubmitSuccess) onSubmitSuccess()
    } catch (error: any) {
      console.error('Error submitting review:', error)
      Alert.alert(t('common.alerts.error'), t('review.submitFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const renderStars = () => {
    return (
      <View style={styles.starsContainer}>
        {[1, 2, 3, 4, 5].map((star) => (
          <TouchableOpacity
            key={star}
            onPress={() => setRating(star)}
            style={styles.starButton}
          >
            <Star
              size={40}
              color={rating >= star ? COLORS.warning : COLORS.inkMuted}
              fill={rating >= star ? COLORS.warning : 'none'}
              strokeWidth={2}
            />
          </TouchableOpacity>
        ))}
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        {category === 'property' ? t('review.titleProperty') : t('review.titleRenter')}
      </Text>
      <Text style={styles.subtitle}>
        {category === 'property'
          ? t('review.subtitleProperty')
          : t('review.subtitleRenter')}
      </Text>

      {renderStars()}

      <Input
        containerStyle={styles.commentContainer}
        style={styles.commentInput}
        placeholder={t('review.commentPlaceholder')}
        multiline
        value={comment}
        onChangeText={setComment}
      />

      <View style={styles.buttonRow}>
        {onCancel && (
          <View style={styles.cancelSlot}>
            <Button
              variant="secondary"
              label={t('review.cancelButton')}
              onPress={onCancel}
              disabled={isSubmitting}
            />
          </View>
        )}
        <View style={styles.submitSlot}>
          <Button
            label={t('review.submitButton')}
            onPress={handleSubmit}
            loading={isSubmitting}
            disabled={rating === 0}
          />
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.xl,
    padding: SPACING.lg,
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    ...ELEVATION.e3,
  },
  title: {
    ...TYPE.h2,
    color: COLORS.inkStrong,
    textAlign: 'center',
    marginBottom: SPACING.sm,
  },
  subtitle: {
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
    textAlign: 'center',
    marginBottom: SPACING.lg,
  },
  starsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  starButton: {
    padding: 4,
  },
  commentContainer: {
    marginBottom: SPACING.lg,
  },
  commentInput: {
    minHeight: 120,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelSlot: { flex: 1 },
  submitSlot: { flex: 2 },
})
