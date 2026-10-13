import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  Dimensions,
  Platform,
} from "react-native";
import { supabase } from "../lib/supabase";
import { Property, Rating } from "../types/database";
import { useTranslation } from "react-i18next";
import { getPropertyTypeLabel } from "../constants/propertyOptions";
import { COLORS, SPACING, TYPE, RADII, NUMERIC, TONES } from "../theme/theme";
import { formatPrice } from "../utils/currency";
import { formatDate } from "../utils/format";
import { X, Star, BedDouble, ShowerHead, Home } from "lucide-react-native";
import { Card, Button, Badge, Skeleton } from "../ui";

const { width: WINDOW_WIDTH } = Dimensions.get("window");
const IS_WEB = Platform.OS === "web";
const MAX_CONTENT_WIDTH = 800;

interface PropertyDetailProps {
  property: Property;
  onClose: () => void;
}

export default function PropertyDetail({
  property,
  onClose,
}: PropertyDetailProps) {
  const { t } = useTranslation();
  const [reviews, setReviews] = useState<any[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [avgRating, setAvgRating] = useState(0);

  useEffect(() => {
    fetchReviews();
  }, [property.id]);

  const fetchReviews = async () => {
    try {
      const { data, error } = await (supabase.from("ratings") as any)
        .select("*")
        .eq("property_id", property.id)
        .eq("category", "property")
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (data && data.length > 0) {
        setReviews(data);
        const sum = data.reduce(
          (acc: number, curr: any) => acc + curr.rating,
          0,
        );
        setAvgRating(sum / data.length);
      }
    } catch (error) {
      console.error("Error fetching reviews:", error);
    } finally {
      setLoadingReviews(false);
    }
  };

  const renderReview = ({ item }: { item: any }) => (
    <Card padded elevation="e1" style={styles.reviewCard}>
      <View style={styles.reviewHeader}>
        <View style={styles.reviewerInfo}>
          <Image
            source={{
              uri:
                item.profiles?.avatar_url ||
                `https://i.pravatar.cc/100?u=${item.rater_id}`,
            }}
            style={styles.avatar}
          />
          <View>
            <Text style={styles.reviewerName}>
              {item.profiles?.full_name ||
                t("listing.detail.anonymousReviewer")}
            </Text>
            <Text style={styles.reviewDate}>{formatDate(item.created_at)}</Text>
          </View>
        </View>
        <Badge
          tone="warning"
          label={String(item.rating)}
          icon={
            <Star
              size={12}
              color={TONES.warning.fg}
              fill={TONES.warning.fg}
              strokeWidth={2}
            />
          }
        />
      </View>
      {item.comment && <Text style={styles.reviewComment}>{item.comment}</Text>}
    </Card>
  );

  return (
    <View style={styles.overlay}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Button
            variant="secondary"
            size="sm"
            fullWidth={false}
            label={t("listing.detail.closeButton")}
            onPress={onClose}
            icon={<X size={14} color={COLORS.inkStrong} strokeWidth={2} />}
          />
          <Text style={styles.headerTitle} numberOfLines={1}>
            {property.address}
          </Text>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <Image
            source={{
              uri:
                property.photos?.[0] ||
                `https://picsum.photos/seed/${property.id}/800/600`,
            }}
            style={styles.heroImage}
          />

          <View style={styles.content}>
            <View style={styles.mainInfo}>
              <View style={styles.mainInfoText}>
                <Text style={styles.price}>
                  {formatPrice(property.monthly_rent_mxn)}
                  <Text style={styles.priceLabel}>
                    /{t("listing.perMonthAbbrev")}
                  </Text>
                </Text>
                <Text style={styles.address}>
                  {property.address}, {property.city}
                </Text>
              </View>
              {avgRating > 0 && (
                <View style={styles.avgRatingBadge}>
                  <View style={styles.avgRatingInner}>
                    <Star
                      size={20}
                      color={COLORS.warning}
                      fill={COLORS.warning}
                      strokeWidth={2}
                    />
                    <Text style={styles.avgRatingText}>
                      {avgRating.toFixed(1)}
                    </Text>
                  </View>
                  <Text style={styles.reviewCount}>
                    {t("listing.detail.reviewCount", { count: reviews.length })}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <BedDouble size={24} color={COLORS.inkStrong} strokeWidth={2} />
                <Text style={styles.statText}>
                  {t("listing.bedCount", { count: property.bedrooms })}
                </Text>
              </View>
              <View style={styles.statItem}>
                <ShowerHead
                  size={24}
                  color={COLORS.inkStrong}
                  strokeWidth={2}
                />
                <Text style={styles.statText}>
                  {t("listing.bathCount", { count: property.bathrooms })}
                </Text>
              </View>
              <View style={styles.statItem}>
                <Home size={24} color={COLORS.inkStrong} strokeWidth={2} />
                <Text style={styles.statText}>
                  {getPropertyTypeLabel(property.property_type, t)}
                </Text>
              </View>
            </View>

            <Text style={styles.sectionTitle}>
              {t("listing.detail.aboutTitle")}
            </Text>
            <Text style={styles.description}>
              {property.description || t("listing.detail.descriptionFallback")}
            </Text>

            <View style={styles.reviewsSection}>
              <Text style={styles.sectionTitle}>
                {t("listing.detail.reviewsTitle")}
              </Text>
              {loadingReviews ? (
                <View style={styles.reviewSkeleton}>
                  <Skeleton width="60%" height={16} />
                  <Skeleton width="90%" height={14} />
                  <Skeleton width="80%" height={14} />
                </View>
              ) : reviews.length === 0 ? (
                <Text style={styles.emptyReviews}>
                  {t("listing.detail.noReviews")}
                </Text>
              ) : (
                reviews.map((review) => (
                  <View key={review.id}>{renderReview({ item: review })}</View>
                ))
              )}
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.5)",
    zIndex: 1000,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.surface,
    marginTop: IS_WEB ? 40 : 60,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: "hidden",
    width: "100%",
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: {
    flex: 1,
    ...TYPE.h3,
    color: COLORS.inkStrong,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  heroImage: {
    width: "100%",
    height: 300,
  },
  content: {
    padding: SPACING.lg,
  },
  mainInfo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  mainInfoText: {
    flex: 1,
  },
  price: {
    ...TYPE.display,
    color: COLORS.inkStrong,
    ...NUMERIC,
  },
  priceLabel: {
    ...TYPE.bodyLg,
    color: COLORS.inkMuted,
  },
  address: {
    ...TYPE.bodyLg,
    color: COLORS.inkMuted,
    marginTop: 4,
  },
  avgRatingBadge: {
    alignItems: "flex-end",
  },
  avgRatingInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  avgRatingText: {
    ...TYPE.h2,
    color: COLORS.inkStrong,
    ...NUMERIC,
  },
  reviewCount: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
  },
  statsRow: {
    flexDirection: "row",
    backgroundColor: COLORS.sand,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    justifyContent: "space-around",
    marginBottom: 30,
  },
  statItem: {
    alignItems: "center",
    gap: 4,
  },
  statText: {
    ...TYPE.bodyMedium,
    color: COLORS.inkStrong,
    textAlign: "center",
  },
  sectionTitle: {
    ...TYPE.h2,
    color: COLORS.inkStrong,
    marginBottom: SPACING.md,
  },
  description: {
    ...TYPE.bodyLg,
    color: COLORS.ink,
    marginBottom: 30,
  },
  reviewsSection: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 30,
  },
  reviewSkeleton: {
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  reviewCard: {
    marginBottom: SPACING.md,
  },
  reviewHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: SPACING.sm,
    marginBottom: 12,
  },
  reviewerInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  reviewerName: {
    ...TYPE.bodyMedium,
    color: COLORS.inkStrong,
  },
  reviewDate: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
  },
  reviewComment: {
    ...TYPE.body,
    color: COLORS.ink,
  },
  emptyReviews: {
    ...TYPE.body,
    color: COLORS.inkMuted,
    fontStyle: "italic",
    textAlign: "center",
    marginTop: SPACING.md,
  },
});
