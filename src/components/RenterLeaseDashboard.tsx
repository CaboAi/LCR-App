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
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";
import { openLeaseDocument } from "../services/leaseDocumentService";
import { Session } from "@supabase/supabase-js";
import {
  fetchDepositPayment,
  isDepositPaidMock,
} from "../services/paymentService";
import { PAYMENTS_MOCK } from "../constants/config";
import ReviewSystem from "./ReviewSystem";
import ChatThread from "./ChatThread";
import { COLORS, SPACING, TYPE, RADII, NUMERIC } from "../theme/theme";
import { formatPrice } from "../utils/currency";
import { formatDate } from "../utils/format";
import {
  MapPin,
  PenLine,
  Check,
  FileText,
  FilePen,
  MessageCircle,
  Star,
  Building,
} from "lucide-react-native";
import {
  Card,
  Button,
  Badge,
  StatusBadge,
  EmptyState,
  Skeleton,
  ScreenContainer,
} from "../ui";

interface RenterLeaseDashboardProps {
  session: Session;
  isDemo?: boolean;
}

function getNextRentDue(startDate: string): string {
  const start = new Date(startDate);
  const next = new Date(
    start.getFullYear(),
    start.getMonth() + 1,
    start.getDate(),
  );
  return formatDate(next, { month: "long", day: "numeric", year: "numeric" });
}

export default function RenterLeaseDashboard({
  session,
  isDemo,
}: RenterLeaseDashboardProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const [leases, setLeases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showRatingModal, setShowRatingModal] = useState<{
    propertyId: string;
    leaseId: string;
  } | null>(null);
  const [depositPaidMap, setDepositPaidMap] = useState<Record<string, boolean>>(
    {},
  );
  const [activeChatLeadId, setActiveChatLeadId] = useState<string | null>(null);

  const fetchLeases = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await (supabase.from("leases") as any)
        .select(
          `
          *,
          properties:property_id(*)
        `,
        )
        .eq("renter_id", session.user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      let result = data || [];
      if (isDemo && result.length === 0) {
        result = [
          {
            id: "demo-lease-1",
            property_id: "demo-prop-1",
            renter_id: session.user.id,
            start_date: new Date().toISOString().split("T")[0],
            end_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
              .toISOString()
              .split("T")[0],
            status: "sent_for_signature",
            monthly_rent: 45000,
            deposit_amount: 90000,
            envelope_id: null,
            signature_url: null,
            document_url: null,
            signed_at: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            properties: {
              address: "El Tezal, Cabo San Lucas",
              city: "Cabo San Lucas",
              description: "Modern Villa with Ocean View",
            },
          },
        ];
      }
      setLeases(result);

      // Check deposit payment status for each lease.
      if (isDemo || PAYMENTS_MOCK) {
        // Demo/mock: read the in-memory mock-paid store (set by the no-op pay
        // flow). No real Supabase payments lookup.
        const paidMap: Record<string, boolean> = {};
        for (const l of result) {
          paidMap[l.id] = isDepositPaidMock(l.id);
        }
        setDepositPaidMap(paidMap);
      } else {
        const paidMap: Record<string, boolean> = {};
        for (const l of result) {
          const payment = await fetchDepositPayment(l.id);
          paidMap[l.id] = !!payment;
        }
        setDepositPaidMap(paidMap);
      }
    } catch (error) {
      console.error("Error fetching renter leases:", error);
      if (!isDemo)
        Alert.alert(t("common.alerts.error"), t("lease.loadFailedRenter"));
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

  const handlePayDeposit = (leaseId: string) => {
    router.push(`/pay/${leaseId}`);
  };

  const handleSignLease = (leaseId: string) => {
    router.push(`/sign/${leaseId}`);
  };

  const handleViewLease = async (lease: any) => {
    if (lease.document_url) {
      try {
        await openLeaseDocument(lease.id, lease.document_url);
      } catch {
        if (Platform.OS === "web") window.alert(t("lease.downloadFailed"));
        else Alert.alert(t("common.alerts.error"), t("lease.downloadFailed"));
      }
    } else if (
      lease.status === "sent_for_signature" ||
      lease.status === "pending"
    ) {
      router.push(`/sign/${lease.id}`);
    } else {
      Alert.alert(
        t("lease.docUnavailableTitle"),
        t("lease.docUnavailableMessage"),
      );
    }
  };

  const handleContactLandlord = async (lease: any) => {
    try {
      const { data: lead } = await supabase
        .from("leads")
        .select("id")
        .eq("property_id", lease.property_id)
        .eq("renter_id", session.user.id)
        .maybeSingle();

      if (lead) {
        setActiveChatLeadId(lead.id);
      } else {
        Alert.alert(t("lease.noChatTitle"), t("lease.noChatMessage"));
      }
    } catch (err) {
      console.error("Error finding lead:", err);
      Alert.alert(t("common.alerts.error"), t("lease.chatOpenFailed"));
    }
  };

  const renderLeaseCard = (lease: any) => {
    const isCompleted = lease.status === "completed";
    const isActive = lease.status === "active";
    const isSigned = lease.status === "signed";
    const needsSignature =
      lease.status === "sent_for_signature" || lease.status === "pending";
    const hasSigned = !!lease.document_url;
    const property = lease.properties;
    const propertyTitle =
      property?.description?.slice(0, 50) ||
      property?.address ||
      t("lease.propertyFallback");
    const hasDepositPaid = depositPaidMap[lease.id] || false;
    const nextRentDue = lease.start_date
      ? getNextRentDue(lease.start_date)
      : t("common.notAvailable");

    return (
      <View key={lease.id} style={{ marginBottom: SPACING.xl }}>
        {/* Header Section */}
        <View style={styles.header}>
          <Text style={styles.sectionTitle}>
            {leases.length === 1
              ? t("lease.singleLeaseTitle")
              : property?.address || t("lease.leaseFallbackTitle")}
          </Text>
          <StatusBadge domain="lease" value={lease.status} />
        </View>

        {/* Property Overview Card */}
        <Card
          onPress={() =>
            needsSignature ? handleSignLease(lease.id) : handleViewLease(lease)
          }
          padded
          style={styles.cardSpacing}
        >
          <Text style={styles.propertyTitle}>{propertyTitle}</Text>
          <View style={styles.addressRow}>
            <MapPin size={14} color={COLORS.inkMuted} strokeWidth={2} />
            <Text style={styles.address}>
              {property?.address || "—"}, {property?.city || ""}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View>
              <Text style={styles.label}>{t("lease.startDateLabel")}</Text>
              <Text style={styles.value}>
                {lease.start_date
                  ? formatDate(lease.start_date)
                  : t("common.notAvailable")}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.label}>{t("lease.monthlyRentLabel")}</Text>
              <Text style={styles.value}>
                {formatPrice(lease.monthly_rent || 0)}
              </Text>
            </View>
          </View>
        </Card>

        {/* Sign Lease CTA */}
        {needsSignature && (
          <Button
            label={t("lease.signLeaseButton")}
            icon={<PenLine size={20} color={COLORS.white} strokeWidth={2} />}
            onPress={() => handleSignLease(lease.id)}
            style={styles.ctaSpacing}
          />
        )}

        {/* Financials Section */}
        <Text style={styles.sectionTitle}>{t("lease.financialsTitle")}</Text>
        <Card padded style={styles.cardSpacing}>
          <View style={styles.row}>
            <Text style={styles.infoLabel}>
              {t("lease.securityDepositLabel")}
            </Text>
            <Text
              style={[
                styles.infoValue,
                { color: hasDepositPaid ? COLORS.success : COLORS.inkMuted },
              ]}
            >
              {t(
                hasDepositPaid
                  ? "lease.depositStatusPaid"
                  : "lease.depositStatusPending",
              )}
            </Text>
          </View>
          <View style={[styles.row, { marginTop: SPACING.md }]}>
            <Text style={styles.infoLabel}>{t("lease.nextRentDueLabel")}</Text>
            <Text style={styles.infoValue}>{nextRentDue}</Text>
          </View>

          {(isActive || isSigned) && !hasDepositPaid && (
            <Button
              label={t("lease.payDepositButton", {
                amount: formatPrice(lease.deposit_amount || 0),
              })}
              onPress={() => handlePayDeposit(lease.id)}
              style={styles.ctaSpacing}
            />
          )}
          {isActive && hasDepositPaid && (
            <Badge
              tone="success"
              label={t("lease.depositPaidBadge")}
              icon={<Check size={14} color={COLORS.success} strokeWidth={2} />}
              style={styles.ctaSpacing}
            />
          )}
        </Card>

        {/* Management Section */}
        <Text style={styles.sectionTitle}>{t("lease.managementTitle")}</Text>
        <View style={styles.actionRow}>
          <Card
            onPress={() => handleViewLease(lease)}
            padded
            style={styles.smallCard}
          >
            {hasSigned ? (
              <FileText
                size={24}
                color={COLORS.primary}
                strokeWidth={2}
                style={styles.smallCardIcon}
              />
            ) : (
              <FilePen
                size={24}
                color={COLORS.primary}
                strokeWidth={2}
                style={styles.smallCardIcon}
              />
            )}
            <Text style={styles.actionText}>
              {hasSigned ? t("lease.viewSignedLease") : t("lease.viewLease")}
            </Text>
          </Card>
          <Card
            onPress={() => handleContactLandlord(lease)}
            padded
            style={styles.smallCard}
          >
            <MessageCircle
              size={24}
              color={COLORS.primary}
              strokeWidth={2}
              style={styles.smallCardIcon}
            />
            <Text style={styles.actionText}>{t("lease.contactLandlord")}</Text>
          </Card>
        </View>

        {isCompleted && (
          <Button
            label={t("lease.rateStayButton")}
            icon={
              <Star
                size={16}
                color={COLORS.white}
                fill={COLORS.white}
                strokeWidth={2}
              />
            }
            onPress={() =>
              setShowRatingModal({
                propertyId: lease.property_id,
                leaseId: lease.id,
              })
            }
            style={styles.ctaSpacing}
          />
        )}
      </View>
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
          <Text style={styles.title}>{t("lease.myLeasesTitle")}</Text>
          <Text style={styles.subtitle}>{t("lease.mySubtitle")}</Text>

          {loading && !refreshing ? (
            <View style={styles.skeletonWrap}>
              <Skeleton height={120} radius={RADII.lg} />
              <Skeleton height={120} radius={RADII.lg} />
            </View>
          ) : leases.length === 0 ? (
            <EmptyState
              icon={
                <Building size={64} color={COLORS.inkMuted} strokeWidth={2} />
              }
              title={t("lease.emptyTitleRenter")}
              description={t("lease.emptySubtitleRenter")}
            />
          ) : (
            leases.map(renderLeaseCard)
          )}
        </ScreenContainer>
      </ScrollView>

      {showRatingModal && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ReviewSystem
              raterId={session.user.id}
              propertyId={showRatingModal.propertyId}
              category="property"
              onSubmitSuccess={() => setShowRatingModal(null)}
              onCancel={() => setShowRatingModal(null)}
            />
          </View>
        </View>
      )}

      {activeChatLeadId && (
        <View style={styles.modalOverlay}>
          <View style={styles.chatModalContent}>
            <ChatThread
              leadId={activeChatLeadId}
              currentUserId={session.user.id}
              onClose={() => setActiveChatLeadId(null)}
            />
          </View>
        </View>
      )}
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
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  sectionTitle: {
    ...TYPE.h2,
    color: COLORS.inkStrong,
    flex: 1,
  },
  cardSpacing: {
    marginBottom: SPACING.lg,
  },
  ctaSpacing: {
    marginTop: SPACING.lg,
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
  infoLabel: {
    ...TYPE.body,
    color: COLORS.ink,
  },
  infoValue: {
    ...TYPE.bodyMedium,
    color: COLORS.inkStrong,
    ...NUMERIC,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: SPACING.lg,
  },
  smallCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  smallCardIcon: {
    marginBottom: 8,
  },
  actionText: {
    ...TYPE.bodyMedium,
    color: COLORS.ink,
    textAlign: "center",
  },
  skeletonWrap: {
    gap: SPACING.lg,
    marginTop: 40,
  },
  emptyContainer: {
    alignItems: "center",
    marginTop: 60,
    paddingHorizontal: SPACING.lg,
  },
  modalOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: SPACING.md,
    zIndex: 2000,
  },
  modalContent: {
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
  },
  chatModalContent: {
    width: "100%",
    maxWidth: 500,
    height: "80%",
    alignSelf: "center",
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    overflow: "hidden",
  },
});
