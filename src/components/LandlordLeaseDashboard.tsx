import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  RefreshControl,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { canSignLeaseSignature } from "../services/leaseFinalization";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";
import { openLeaseDocument } from "../services/leaseDocumentService";
import type { Session } from "@supabase/supabase-js";
import { COLORS, SPACING, TYPE, RADII, NUMERIC } from "../theme/theme";
import { formatPrice } from "../utils/currency";
import { formatDate } from "../utils/format";
import { MapPin, FileText, Building, User } from "lucide-react-native";
import {
  Card,
  Button,
  StatusBadge,
  EmptyState,
  Skeleton,
  ScreenContainer,
} from "../ui";

interface LandlordLeaseDashboardProps {
  session: Session;
  isDemo?: boolean;
}

export default function LandlordLeaseDashboard({
  session,
  isDemo,
}: LandlordLeaseDashboardProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [leases, setLeases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchLeases = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await (supabase.from("leases") as any)
        .select(
          `
          *,
          properties:property_id(id, address, city, landlord_id, agent_id),
          renter:renter_id(id, full_name, email, avatar_url)
        `,
        )
        .order("created_at", { ascending: false });

      if (error) throw error;
      let result = data || [];

      // Supabase embedded filters may return rows with null joins; filter them out
      result = result.filter(
        (l: any) =>
          l.properties &&
          (l.properties.landlord_id === session.user.id ||
            l.properties.agent_id === session.user.id),
      );

      if (isDemo && result.length === 0) {
        result = [
          {
            id: "demo-lease-1",
            property_id: "demo-prop-1",
            renter_id: "demo-renter-1",
            start_date: new Date().toISOString().split("T")[0],
            end_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
              .toISOString()
              .split("T")[0],
            status: "active",
            monthly_rent: 45000,
            document_url: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            properties: {
              id: "demo-prop-1",
              address: "El Tezal, Cabo San Lucas",
              city: "Cabo San Lucas",
              landlord_id: session.user.id,
              agent_id: null,
            },
            renter: {
              id: "demo-renter-1",
              full_name: "Sarah Johnson",
              email: "sarah@example.com",
              avatar_url: null,
            },
          },
        ];
      }
      setLeases(result);
    } catch (error) {
      console.error("Error fetching landlord leases:", error);
      if (!isDemo) Alert.alert(t("common.alerts.error"), t("lease.loadFailed"));

      // Fallback: try using the service-layer query which uses landlord_id/agent_id columns on leases table
      try {
        const { data: fallbackData } = await (supabase.from("leases") as any)
          .select(
            `
            *,
            properties:property_id(id, address, city, landlord_id, agent_id),
            renter:renter_id(id, full_name, email, avatar_url)
          `,
          )
          .order("created_at", { ascending: false });

        if (fallbackData) {
          const filtered = fallbackData.filter((l: any) => {
            const prop = l.properties;
            return (
              prop &&
              (prop.landlord_id === session.user.id ||
                prop.agent_id === session.user.id)
            );
          });
          setLeases(filtered);
        }
      } catch (_) {
        // fallback also failed, keep empty
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.user.id, isDemo]);

  useEffect(() => {
    fetchLeases();
  }, [fetchLeases]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchLeases();
  };

  const handleViewDocument = async (lease: any) => {
    if (lease.document_url) {
      try {
        await openLeaseDocument(lease.id, lease.document_url);
      } catch {
        if (Platform.OS === "web") window.alert(t("lease.downloadFailed"));
        else Alert.alert(t("common.alerts.error"), t("lease.downloadFailed"));
      }
    } else {
      Alert.alert(
        t("lease.pendingSignatureTitle"),
        t("lease.pendingSignatureMessage"),
      );
    }
  };

  const renderLeaseCard = (lease: any) => {
    const property = lease.properties;
    const renter = lease.renter;

    return (
      <Card key={lease.id} padded style={styles.cardSpacing}>
        {/* Property info */}
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.propertyTitle} numberOfLines={1}>
              {property?.address || t("lease.propertyFallback")}
            </Text>
            <View style={styles.addressRow}>
              <MapPin size={14} color={COLORS.inkMuted} strokeWidth={2} />
              <Text style={styles.address}>{property?.city || ""}</Text>
            </View>
          </View>
          <StatusBadge domain="lease" value={lease.status} />
        </View>

        <View style={styles.divider} />

        {/* Renter info */}
        <View style={styles.renterRow}>
          <View style={styles.renterAvatar}>
            <User size={16} color={COLORS.inkMuted} strokeWidth={2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{t("lease.renterLabel")}</Text>
            <Text style={styles.renterName}>
              {renter?.full_name || t("lease.unknownRenter")}
            </Text>
          </View>
        </View>

        {/* Lease details */}
        <View style={styles.row}>
          <View>
            <Text style={styles.label}>{t("lease.monthlyRentLabel")}</Text>
            <Text style={styles.value}>
              {formatPrice(lease.monthly_rent || 0)}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.label}>{t("lease.leasePeriodLabel")}</Text>
            <Text style={styles.value}>
              {lease.start_date
                ? formatDate(lease.start_date, {
                    month: "short",
                    day: "numeric",
                  })
                : "—"}
              {" - "}
              {lease.end_date
                ? formatDate(lease.end_date, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })
                : "—"}
            </Text>
          </View>
        </View>

        {canSignLeaseSignature(lease, session.user) && (
          <Button
            label={t("lease.countersignButton")}
            onPress={() => router.push(`/sign/${lease.id}`)}
            style={styles.viewDocButton}
          />
        )}
        {/* View Document button */}
        <Button
          variant="secondary"
          label={
            lease.document_url
              ? t("lease.viewDocumentButton")
              : t("lease.pendingSignatureButton")
          }
          icon={
            <FileText
              size={18}
              color={lease.document_url ? COLORS.primary : COLORS.inkMuted}
              strokeWidth={2}
            />
          }
          onPress={() => handleViewDocument(lease)}
          style={styles.viewDocButton}
        />
      </Card>
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <ScreenContainer width="content">
          <Text style={styles.title}>{t("lease.landlordTitle")}</Text>
          <Text style={styles.subtitle}>{t("lease.landlordSubtitle")}</Text>

          {loading && !refreshing ? (
            <View style={styles.skeletonWrap}>
              <Skeleton height={160} radius={RADII.lg} />
              <Skeleton height={160} radius={RADII.lg} />
            </View>
          ) : leases.length === 0 ? (
            <EmptyState
              icon={
                <Building size={64} color={COLORS.inkMuted} strokeWidth={2} />
              }
              title={t("lease.emptyTitleLandlord")}
              description={t("lease.emptySubtitleLandlord")}
            />
          ) : (
            leases.map(renderLeaseCard)
          )}
        </ScreenContainer>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.page,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: 40,
  },
  title: {
    ...TYPE.display,
    color: COLORS.inkStrong,
    marginBottom: 4,
  },
  subtitle: {
    ...TYPE.bodyLg,
    color: COLORS.inkMuted,
    marginBottom: SPACING.lg,
  },
  cardSpacing: {
    marginBottom: SPACING.lg,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: SPACING.sm,
  },
  propertyTitle: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
  },
  addressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  address: {
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.md,
  },
  renterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: SPACING.md,
  },
  renterAvatar: {
    width: 36,
    height: 36,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  renterName: {
    ...TYPE.bodyMedium,
    color: COLORS.inkStrong,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  label: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
  },
  value: {
    ...TYPE.bodyMedium,
    color: COLORS.inkStrong,
    marginTop: 2,
    ...NUMERIC,
  },
  viewDocButton: {
    marginTop: SPACING.lg,
  },
  skeletonWrap: {
    gap: SPACING.lg,
    marginTop: SPACING.md,
  },
});
