import React, { useState, useCallback, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  Building,
  Pencil,
  Pause,
  Play,
  Trash2,
  Plus,
} from "lucide-react-native";
import { COLORS, SPACING, TYPE, RADII, NUMERIC } from "../../src/theme/theme";
import { useSession } from "../../src/providers/SessionProvider";
import { supabase } from "../../src/lib/supabase";
import { deleteProperty } from "../../src/services/propertyService";
import { formatPrice } from "../../src/utils/currency";
import type { Property, PropertyStatus } from "../../src/types/database";
import { Card, Button, StatusBadge, EmptyState } from "../../src/ui";

const MAX_CONTENT_WIDTH = 800;
const IS_WEB = Platform.OS === "web";

function ListingCard({
  item,
  onEdit,
  onToggleStatus,
  onDelete,
}: {
  item: Property;
  onEdit: (p: Property) => void;
  onToggleStatus: (p: Property) => void;
  onDelete?: (p: Property) => void;
}) {
  const { t } = useTranslation();
  const photo =
    item.photos && item.photos.length > 0
      ? item.photos[0]
      : `https://picsum.photos/seed/${item.id}/800/600`;

  return (
    <Card padded={false} style={styles.card}>
      <Image
        source={{ uri: photo }}
        style={styles.cardImage}
        resizeMode="cover"
      />

      <View style={styles.cardBody}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardPrice}>
              {formatPrice(item.monthly_rent_mxn)}
              <Text style={styles.cardPriceLabel}>
                /{t("listing.perMonthAbbrev")}
              </Text>
            </Text>
          </View>
          <StatusBadge domain="property" value={item.status} />
        </View>

        <Text style={styles.cardAddress} numberOfLines={1}>
          {item.address}
        </Text>
        <Text style={styles.cardCity}>{item.city}</Text>

        <View style={styles.cardActions}>
          <Button
            size="sm"
            style={styles.actionBtn}
            label={t("listing.myListings.editButton")}
            icon={<Pencil size={16} color={COLORS.white} strokeWidth={2} />}
            onPress={() => onEdit(item)}
          />
          <Button
            size="sm"
            variant="secondary"
            style={styles.actionBtn}
            label={
              item.status === "paused"
                ? t("listing.myListings.activateButton")
                : t("listing.myListings.pauseButton")
            }
            icon={
              item.status === "paused" ? (
                <Play size={16} color={COLORS.inkStrong} strokeWidth={2} />
              ) : (
                <Pause size={16} color={COLORS.inkStrong} strokeWidth={2} />
              )
            }
            onPress={() => onToggleStatus(item)}
          />
          {onDelete && (
            <Button
              size="sm"
              variant="destructive"
              style={styles.actionBtn}
              label={t("listing.myListings.deleteButton")}
              icon={<Trash2 size={16} color={COLORS.white} strokeWidth={2} />}
              onPress={() => onDelete(item)}
            />
          )}
        </View>
      </View>
    </Card>
  );
}

export default function MyListingsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { session, role, isDemo } = useSession();
  const [properties, setProperties] = useState<Property[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const userId = session?.user?.id ?? null;

  useEffect(() => {
    if (role && role !== "landlord" && role !== "agent") {
      router.replace("/(tabs)");
    }
  }, [role]);

  const fetchMyListings = useCallback(
    async (silent = false) => {
      if (!userId) {
        setProperties([]);
        setIsLoading(false);
        return;
      }

      if (!silent) setIsLoading(true);
      setError(null);

      try {
        if (isDemo) {
          setProperties([]);
          setIsLoading(false);
          setIsRefreshing(false);
          return;
        }

        const { data, error: queryError } = await supabase
          .from("properties")
          .select("*")
          .or(`landlord_id.eq.${userId},agent_id.eq.${userId}`)
          .order("created_at", { ascending: false });

        if (queryError) {
          console.error("Fetch listings failed:", queryError);
          setError(t("listing.myListings.fetchFailed"));
        } else {
          setProperties((data as Property[]) ?? []);
        }
      } catch (err) {
        console.error("Fetch listings error:", err);
        setError(t("listing.myListings.fetchFailed"));
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [userId, isDemo],
  );

  useFocusEffect(
    useCallback(() => {
      fetchMyListings();
    }, [fetchMyListings]),
  );

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    fetchMyListings(true);
  }, [fetchMyListings]);

  const handleEdit = useCallback(
    (property: Property) => {
      router.push(`/edit-listing/${property.id}`);
    },
    [router],
  );

  const handleToggleStatus = useCallback(
    async (property: Property) => {
      const newStatus: PropertyStatus =
        property.status === "paused" ? "active" : "paused";
      const confirmTitle =
        newStatus === "active"
          ? t("listing.myListings.activateTitle")
          : t("listing.myListings.pauseTitle");
      const confirmMessage =
        newStatus === "active"
          ? t("listing.myListings.activateConfirm")
          : t("listing.myListings.pauseConfirm");

      const doToggle = async () => {
        try {
          const { error: updateError } = await supabase
            .from("properties")
            .update({ status: newStatus })
            .eq("id", property.id);

          if (updateError) {
            console.error("Toggle status failed:", updateError);
            Alert.alert(
              t("common.alerts.error"),
              t("listing.myListings.updateFailed"),
            );
            return;
          }

          setProperties((prev) =>
            prev.map((p) =>
              p.id === property.id ? { ...p, status: newStatus } : p,
            ),
          );
        } catch (err) {
          console.error("Toggle status error:", err);
          Alert.alert(
            t("common.alerts.error"),
            t("listing.myListings.updateFailed"),
          );
        }
      };

      if (IS_WEB) {
        if (window.confirm(confirmMessage)) {
          await doToggle();
        }
      } else {
        Alert.alert(confirmTitle, confirmMessage, [
          { text: t("common.cancel"), style: "cancel" },
          { text: t("common.yes"), onPress: doToggle },
        ]);
      }
    },
    [t],
  );

  const handleDelete = useCallback(
    async (property: Property) => {
      const doDelete = async () => {
        try {
          const result = await deleteProperty(property.id);

          if (!result.success) {
            Alert.alert(
              t("common.alerts.error"),
              t("listing.myListings.deleteFailed"),
            );
            return;
          }

          setProperties((prev) => prev.filter((p) => p.id !== property.id));
        } catch (err) {
          console.error("Delete listing error:", err);
          Alert.alert(
            t("common.alerts.error"),
            t("listing.myListings.deleteFailed"),
          );
        }
      };

      if (IS_WEB) {
        if (window.confirm(t("listing.myListings.deleteConfirm"))) {
          await doDelete();
        }
      } else {
        Alert.alert(
          t("listing.myListings.deleteTitle"),
          t("listing.myListings.deleteConfirm"),
          [
            { text: t("common.cancel"), style: "cancel" },
            {
              text: t("common.delete"),
              style: "destructive",
              onPress: doDelete,
            },
          ],
        );
      }
    },
    [t],
  );

  const renderItem = useCallback(
    ({ item }: { item: Property }) => (
      <ListingCard
        item={item}
        onEdit={handleEdit}
        onToggleStatus={handleToggleStatus}
        onDelete={item.landlord_id === userId ? handleDelete : undefined}
      />
    ),
    [handleEdit, handleToggleStatus, handleDelete, userId],
  );

  if (!role || (role !== "landlord" && role !== "agent")) return null;

  return (
    <View style={styles.mainWrapper}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>
            {t("listing.myListings.screenTitle")}
          </Text>
          <Button
            size="sm"
            fullWidth={false}
            label={t("common.new")}
            icon={<Plus size={20} color={COLORS.white} strokeWidth={2} />}
            onPress={() => router.push("/create-listing")}
          />
        </View>

        {isLoading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : error ? (
          <View style={styles.centered}>
            <Text style={styles.errorText}>{error}</Text>
            <Button
              fullWidth={false}
              label={t("listing.myListings.retryButton")}
              onPress={() => fetchMyListings()}
            />
          </View>
        ) : properties.length === 0 ? (
          <EmptyState
            icon={
              <Building size={64} color={COLORS.inkMuted} strokeWidth={1.5} />
            }
            title={t("listing.myListings.emptyTitle")}
            description={t("listing.myListings.emptySubtitle")}
            action={
              <Button
                label={t("listing.myListings.createButton")}
                icon={<Plus size={20} color={COLORS.white} strokeWidth={2} />}
                onPress={() => router.push("/create-listing")}
              />
            }
          />
        ) : (
          <FlatList
            data={properties}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={handleRefresh}
                tintColor={COLORS.primary}
                colors={[COLORS.primary]}
              />
            }
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mainWrapper: {
    flex: 1,
    alignItems: "center",
    backgroundColor: COLORS.page,
  },
  container: {
    flex: 1,
    width: "100%",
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
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: {
    ...TYPE.h1,
    color: COLORS.inkStrong,
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.xl,
    minHeight: 400,
    gap: SPACING.md,
  },
  errorText: {
    ...TYPE.bodyMedium,
    color: COLORS.error,
    textAlign: "center",
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.lg,
  },
  card: {
    overflow: "hidden",
    marginBottom: SPACING.sm,
  },
  cardImage: {
    width: "100%",
    height: 200,
    backgroundColor: COLORS.surfaceAlt,
  },
  cardBody: {
    padding: SPACING.md,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  cardPrice: {
    ...TYPE.h2,
    color: COLORS.inkStrong,
    ...NUMERIC,
  },
  cardPriceLabel: {
    ...TYPE.body,
    color: COLORS.inkMuted,
  },
  cardAddress: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    marginBottom: 4,
  },
  cardCity: {
    ...TYPE.body,
    color: COLORS.inkMuted,
    marginBottom: SPACING.md,
  },
  cardActions: {
    flexDirection: "row",
    gap: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: SPACING.md,
  },
  actionBtn: {
    flex: 1,
  },
});
