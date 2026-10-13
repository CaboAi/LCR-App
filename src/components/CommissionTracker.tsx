import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";
import { COLORS, SPACING, TYPE, RADII, NUMERIC } from "../theme/theme";
import { Commission } from "../types/database";
import { formatPrice } from "../utils/currency";
import { formatDate } from "../utils/format";
import { Banknote } from "lucide-react-native";
import { Card, Chip, StatusBadge, EmptyState } from "../ui";

const MAX_CONTENT_WIDTH = 800;

interface CommissionWithLease extends Commission {
  leases: {
    id: string;
    property_id: string;
    renter_id: string;
    properties: {
      address: string;
      city: string;
    };
  };
}

const MOCK_COMMISSIONS: any[] = [
  {
    id: "comm-1",
    amount_mxn: 15000,
    status: "paid",
    paid_at: new Date(2026, 0, 15).toISOString(),
    created_at: new Date(2026, 0, 10).toISOString(),
    leases: {
      properties: { address: "Villa del Mar #45", city: "Cabo San Lucas" },
      renter_id: "renter-1",
    },
  },
  {
    id: "comm-2",
    amount_mxn: 5250,
    status: "paid",
    paid_at: new Date(2026, 1, 5).toISOString(),
    created_at: new Date(2026, 1, 1).toISOString(),
    leases: {
      properties: {
        address: "Condo Pacifico Penthouse",
        city: "San Jose del Cabo",
      },
      renter_id: "renter-3",
    },
  },
  {
    id: "comm-3",
    amount_mxn: 2775,
    status: "pending",
    paid_at: null,
    created_at: new Date(2026, 1, 10).toISOString(),
    leases: {
      properties: { address: "Baja Sands Loft", city: "Cabo San Lucas" },
      renter_id: "renter-4",
    },
  },
];

const MONTH_KEYS = [
  "commission.months.allTime",
  "commission.months.january",
  "commission.months.february",
  "commission.months.march",
  "commission.months.april",
  "commission.months.may",
  "commission.months.june",
  "commission.months.july",
  "commission.months.august",
  "commission.months.september",
  "commission.months.october",
  "commission.months.november",
  "commission.months.december",
];

export default function CommissionTracker({ isDemo }: { isDemo?: boolean }) {
  const { t } = useTranslation();
  const [commissions, setCommissions] = useState<CommissionWithLease[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(0); // 0 = All Time

  const fetchCommissions = useCallback(async () => {
    try {
      if (isDemo) {
        setCommissions(MOCK_COMMISSIONS as any);
        setLoading(false);
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from("commissions")
        .select(
          `
          *,
          leases!inner(
            *,
            properties!inner(address, city)
          )
        `,
        )
        .eq("agent_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setCommissions((data as any) || []);
    } catch (error) {
      console.error("Error fetching commissions:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isDemo]);

  useEffect(() => {
    fetchCommissions();
  }, [fetchCommissions]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchCommissions();
  };

  const filteredCommissions = commissions.filter((comm) => {
    if (selectedMonth === 0) return true;
    const date = new Date(comm.created_at);
    return date.getMonth() + 1 === selectedMonth;
  });

  const chartSeries = (() => {
    const now = new Date();
    const monthsBack = 6;
    const series = Array.from({ length: monthsBack }, (_, i) => {
      const d = new Date(
        now.getFullYear(),
        now.getMonth() - (monthsBack - 1 - i),
        1,
      );
      return { year: d.getFullYear(), monthIndex: d.getMonth() };
    });

    const data = series.map(({ year, monthIndex }) => {
      const total = commissions
        .filter((c) => {
          const d = new Date(c.created_at);
          return d.getFullYear() === year && d.getMonth() === monthIndex;
        })
        .reduce((sum, c) => sum + Number(c.amount_mxn), 0);

      return {
        label: formatDate(new Date(year, monthIndex, 1), { month: "short" }),
        value: total,
      };
    });

    const maxValue = Math.max(...data.map((d) => d.value), 1);
    return { data, maxValue };
  })();

  const totalEarned = filteredCommissions.reduce(
    (sum, c) => sum + Number(c.amount_mxn),
    0,
  );

  if (loading && !refreshing) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Summary Card */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>
            {t("commission.totalEarnedLabel")}
          </Text>
          <Text
            style={styles.summaryAmount}
            numberOfLines={1}
            adjustsFontSizeToFit={true}
          >
            {formatPrice(totalEarned)}
          </Text>
          <View style={styles.summaryFooter}>
            <View style={styles.footerItem}>
              <Text style={styles.footerLabel}>
                {t("commission.filteredByLabel")}
              </Text>
              <Text style={styles.footerValue}>
                {t(MONTH_KEYS[selectedMonth])}
              </Text>
            </View>
            <View style={styles.footerItem}>
              <Text style={styles.footerLabel}>
                {t("commission.totalRentalsLabel")}
              </Text>
              <Text style={styles.footerValue}>
                {filteredCommissions.length}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.recordNote}>{t("commission.recordOnlyNote")}</Text>
        {/* Commission Tracker Chart */}
        <Text style={styles.sectionTitle}>{t("commission.trackerTitle")}</Text>
        <Card padded style={styles.chartCard}>
          <View style={styles.chartArea}>
            {chartSeries.data.map((d) => {
              const pct =
                chartSeries.maxValue > 0
                  ? (d.value / chartSeries.maxValue) * 100
                  : 0;
              const isZero = d.value <= 0;

              return (
                <View key={d.label} style={styles.chartBarColumn}>
                  <View style={styles.chartBarTrack}>
                    <View
                      style={[
                        styles.chartBar,
                        { height: isZero ? "2%" : `${Math.max(3, pct)}%` },
                        isZero && styles.chartBarZero,
                      ]}
                    />
                  </View>
                  <Text style={styles.chartLabel}>{d.label}</Text>
                </View>
              );
            })}
          </View>
        </Card>

        {/* Month Filter */}
        <Text style={styles.sectionTitle}>
          {t("commission.filterByMonthTitle")}
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterBar}
        >
          {MONTH_KEYS.map((monthKey, index) => (
            <Chip
              key={monthKey}
              label={t(monthKey)}
              selected={selectedMonth === index}
              onPress={() => setSelectedMonth(index)}
            />
          ))}
        </ScrollView>

        {/* Completed Rentals List */}
        <Text style={styles.sectionTitle}>
          {t("commission.completedRentalsTitle")}
        </Text>
        {filteredCommissions.map((comm) => (
          <Card key={comm.id} padded style={styles.commCard}>
            <View style={styles.commHeader}>
              <View style={styles.propertyInfo}>
                <Text style={styles.address}>
                  {comm.leases.properties.address}
                </Text>
                <Text style={styles.renterName}>
                  {t("commission.renterIdLabel", {
                    id: comm.leases.renter_id.slice(0, 8),
                  })}
                </Text>
              </View>
              <StatusBadge domain="commission" value={comm.status} />
            </View>
            <View style={styles.commFooter}>
              <Text style={styles.date}>{formatDate(comm.created_at)}</Text>
              <Text style={styles.amount}>
                {formatPrice(Number(comm.amount_mxn))}
              </Text>
            </View>
          </Card>
        ))}

        {filteredCommissions.length === 0 && (
          <EmptyState
            icon={
              <Banknote size={64} color={COLORS.inkMuted} strokeWidth={2} />
            }
            title={t("commission.emptyTitle")}
            description={t("commission.emptySubtitle")}
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.page,
    width: "100%",
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: "center",
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: 40,
  },
  // Hero card uses primaryPressed (deeper terracotta) so full-opacity white text
  // clears AA at every size (~6.1:1). Hierarchy via size/weight, not opacity.
  summaryCard: {
    backgroundColor: COLORS.primaryPressed,
    borderRadius: RADII.xl,
    padding: SPACING.lg,
    marginBottom: 32,
    shadowColor: COLORS.primaryPressed,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  summaryLabel: {
    color: COLORS.white,
    ...TYPE.bodyMedium,
    marginBottom: SPACING.sm,
  },
  summaryAmount: {
    color: COLORS.white,
    ...TYPE.display,
    marginBottom: SPACING.lg,
    ...NUMERIC,
  },
  summaryFooter: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.35)",
    paddingTop: SPACING.md,
    gap: 32,
  },
  footerItem: {},
  footerLabel: {
    color: COLORS.white,
    ...TYPE.micro,
    marginBottom: 4,
  },
  recordNote: {
    color: COLORS.inkMuted,
    ...TYPE.caption,
    marginBottom: SPACING.lg,
  },
  footerValue: {
    color: COLORS.white,
    ...TYPE.bodyMedium,
  },
  sectionTitle: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    marginBottom: SPACING.md,
  },
  chartCard: {
    width: "100%",
    marginBottom: SPACING.lg,
    overflow: "hidden",
  },
  chartArea: {
    width: "100%",
    aspectRatio: 16 / 9,
    flexDirection: "row",
    paddingHorizontal: 8,
  },
  chartBarColumn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingHorizontal: 4,
  },
  chartBarTrack: {
    flex: 1,
    width: "100%",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  chartBar: {
    width: 24,
    maxWidth: "80%",
    borderRadius: RADII.sm,
    backgroundColor: COLORS.primary,
  },
  chartBarZero: {
    opacity: 0.25,
  },
  chartLabel: {
    ...TYPE.micro,
    color: COLORS.inkMuted,
  },
  filterBar: {
    flexDirection: "row",
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
    paddingVertical: 4,
  },
  commCard: {
    marginBottom: 12,
  },
  commHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 12,
  },
  propertyInfo: {
    flex: 1,
  },
  address: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    marginBottom: 2,
  },
  renterName: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
  },
  commFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 12,
  },
  date: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
  },
  amount: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    ...NUMERIC,
  },
});
