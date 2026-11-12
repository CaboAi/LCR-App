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
import { COLORS, SPACING, TYPE, RADII } from "../theme/theme";
import { formatDate } from "../utils/format";
import { getLeadStatusLabel } from "../constants/statusOptions";
import { Lead, LeadStatus, Property } from "../types/database";
import ChatThread from "./ChatThread";
import { LeadListItem } from "./LeadListItem";
import ReviewSystem from "./ReviewSystem";
import { Session } from "@supabase/supabase-js";
import { isTablet } from "../utils/responsive";
import { MessageCircle, CheckCircle, TrendingUp } from "lucide-react-native";
import { Card, Button, Badge, Chip, EmptyState, Skeleton } from "../ui";

const IS_WEB = Platform.OS === "web";
const MAX_CONTENT_WIDTH = 800;

interface LeadWithProperty extends Lead {
  properties: Property;
  profiles: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  } | null;
}

const STATUS_ORDER: LeadStatus[] = [
  "Interested",
  "Contacted",
  "Viewing Scheduled",
  "Lease Sent",
];

// Lease completion is tracked separately in the lease dashboard.
function StatusStepper({
  current,
  disabled,
  onSelect,
}: {
  current: Lead["status"];
  disabled: boolean;
  onSelect: (s: LeadStatus) => void;
}) {
  const { t } = useTranslation();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[
        styles.stepperRow,
        disabled && styles.stepperDisabled,
      ]}
    >
      {STATUS_ORDER.map((status) => (
        <Chip
          key={status}
          label={getLeadStatusLabel(status, t)}
          selected={current === status}
          onPress={disabled ? undefined : () => onSelect(status)}
        />
      ))}
    </ScrollView>
  );
}

const MOCK_LEADS: any[] = [
  {
    id: "lead-1",
    property_id: "mock-1",
    renter_id: "renter-1",
    status: "Interested",
    message: "Hello! I love this villa. Is it available for a tour on Friday?",
    created_at: new Date().toISOString(),
    properties: {
      id: "mock-1",
      address: "Villa del Mar #45",
      city: "Cabo San Lucas",
      landlord_id: "landlord-1",
    },
    profiles: {
      id: "renter-1",
      full_name: "John Renter",
      avatar_url: "https://i.pravatar.cc/150?u=renter-1",
    },
  },
  {
    id: "lead-2",
    property_id: "mock-1",
    renter_id: "renter-2",
    status: "Contacted",
    message: "Interested in a long-term lease. Can we discuss the price?",
    created_at: new Date().toISOString(),
    properties: {
      id: "mock-1",
      address: "Villa del Mar #45",
      city: "Cabo San Lucas",
      landlord_id: "landlord-1",
    },
    profiles: {
      id: "renter-2",
      full_name: "Alice Smith",
      avatar_url: "https://i.pravatar.cc/150?u=renter-2",
    },
  },
  {
    id: "lead-3",
    property_id: "mock-2",
    renter_id: "renter-3",
    status: "Viewing Scheduled",
    message: "Moving from Monterrey next month, looking for something central.",
    created_at: new Date().toISOString(),
    properties: {
      id: "mock-2",
      address: "Condo Pacifico Penthouse",
      city: "San Jose del Cabo",
      landlord_id: "landlord-2",
    },
    profiles: {
      id: "renter-3",
      full_name: "Bob Jones",
      avatar_url: "https://i.pravatar.cc/150?u=renter-3",
    },
  },
  {
    id: "lead-4",
    property_id: "mock-3",
    renter_id: "renter-4",
    status: "Lease Sent",
    message: "Perfect for my remote work setup!",
    created_at: new Date().toISOString(),
    properties: {
      id: "mock-3",
      address: "Baja Sands Loft",
      city: "Cabo San Lucas",
      landlord_id: "landlord-1",
    },
    profiles: {
      id: "renter-4",
      full_name: "Charlie Brown",
      avatar_url: "https://i.pravatar.cc/150?u=renter-4",
    },
  },
];

export default function LeadDashboard({
  onClose,
  isDemo,
  session,
}: {
  onClose?: () => void;
  isDemo?: boolean;
  session: Session;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [leads, setLeads] = useState<LeadWithProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [activeChatLeadId, setActiveChatLeadId] = useState<string | null>(null);
  const [expandedLeadId, setExpandedLeadId] = useState<string | null>(null);
  const [ratingTarget, setRatingTarget] = useState<{
    propertyId?: string;
    renterId: string;
    leadId: string;
  } | null>(null);

  const formatLeadDate = (iso: string) =>
    formatDate(iso, { month: "short", day: "numeric", year: "numeric" });

  const fetchLeads = useCallback(async () => {
    try {
      if (isDemo) {
        setLeads(MOCK_LEADS as any);
        setLoading(false);
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      // Fetch leads for properties owned by this user
      const { data, error } = await supabase
        .from("leads")
        .select(
          `
          *,
          properties!inner(*),
          profiles(id,full_name,avatar_url)
        `,
        )
        .or(`landlord_id.eq.${user.id},agent_id.eq.${user.id}`, {
          foreignTable: "properties",
        })
        .order("created_at", { ascending: false });

      if (error) throw error;
      setLeads(data || []);
    } catch (error: any) {
      console.error("Error fetching leads:", error);
      if (!IS_WEB) Alert.alert(t("common.alerts.error"), t("leads.loadFailed"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchLeads();
  };

  const executeLease = async (propertyId: string, renterId: string) => {
    try {
      if (isDemo) {
        console.log("Demo Mode: Simulating lease execution for", renterId);
        return { data: { message: "Demo: Lease sent" }, error: null };
      }

      const { data, error } = await supabase.functions.invoke(
        "lease-execution",
        {
          body: { property_id: propertyId, renter_id: renterId },
        },
      );

      if (error) throw error;
      return { data, error: null };
    } catch (error: any) {
      console.error("Lease execution error:", error);
      return { data: null, error };
    }
  };

  const updateLeadStatus = async (leadId: string, newStatus: LeadStatus) => {
    try {
      setUpdatingId(leadId);

      const lead = leads.find((l) => l.id === leadId);
      if (!lead) return;

      // 1. Update the Lead status in Supabase first
      if (!isDemo) {
        const { error } = await supabase
          .from("leads")
          .update({ status: newStatus, updated_at: new Date().toISOString() })
          .eq("id", leadId);

        if (error) throw error;
      }

      // 2. If moving to 'Lease Sent', trigger the edge function and open the lease dashboard
      if (newStatus === "Lease Sent") {
        const { data: leaseData, error: leaseError } = await executeLease(
          lead.property_id,
          lead.renter_id,
        );
        if (leaseError && !isDemo) {
          console.warn(
            "Lease execution failed but status was updated:",
            leaseError,
          );
          Alert.alert(
            t("leads.leaseExecNoteTitle"),
            t("leads.leaseExecFailedMessage", {
              status: getLeadStatusLabel(newStatus, t),
            }),
          );
        } else if (leaseData?.lease?.id) {
          // Auto-open the lease dashboard screen after lease execution
          setTimeout(() => router.push("/(tabs)/leases"), 500);
        }
      }

      // 3. Optimistic local state update
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, status: newStatus } : l)),
      );

      if (IS_WEB) {
        console.log(
          `Status updated to ${newStatus}. Notification sent to renter.`,
        );
      } else {
        const msg =
          newStatus === "Lease Sent"
            ? t("leads.leaseSentMessage")
            : t("leads.notifiedOfChange", {
                status: getLeadStatusLabel(newStatus, t),
              });
        Alert.alert(t("leads.statusUpdatedTitle"), msg);
      }
    } catch (error: any) {
      console.error("Error updating status:", error);
      Alert.alert(
        t("common.alerts.error"),
        error.message || t("leads.updateStatusFailed"),
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const renderLeadCard = (lead: LeadWithProperty) => {
    const isExpanded = expandedLeadId === lead.id;
    const renterName = lead.profiles?.full_name || lead.renter_id.slice(0, 8);
    const propertyTitle = `${lead.properties.address}${lead.properties.city ? `, ${lead.properties.city}` : ""}`;

    return (
      <Card key={lead.id} style={styles.leadCard}>
        <LeadListItem
          renterName={renterName}
          propertyTitle={propertyTitle}
          status={lead.status}
          date={formatLeadDate(lead.created_at)}
          onPress={() => setExpandedLeadId(isExpanded ? null : lead.id)}
          embedded
        />

        {isExpanded && (
          <View style={styles.expandedContent}>
            {lead.message && (
              <Text style={styles.leadMessage} numberOfLines={3}>
                &quot;{lead.message}&quot;
              </Text>
            )}

            <View style={styles.actionRow}>
              <Text style={styles.updateLabel}>
                {t("leads.updateStatusLabel")}
              </Text>
              <StatusStepper
                current={lead.status}
                disabled={updatingId === lead.id}
                onSelect={(s) => updateLeadStatus(lead.id, s)}
              />
            </View>

            <View style={styles.actionRow}>
              <Button
                size="sm"
                fullWidth={false}
                label={t("leads.chatButton")}
                icon={
                  <MessageCircle
                    size={14}
                    color={COLORS.white}
                    strokeWidth={2}
                  />
                }
                onPress={() => {
                  setExpandedLeadId(null);
                  setActiveChatLeadId(lead.id);
                }}
                style={styles.inlineAction}
              />
            </View>

            {lead.status === "Lease Sent" && (
              <View
                style={[styles.actionRow, { borderTopWidth: 0, paddingTop: 8 }]}
              >
                <Button
                  size="sm"
                  fullWidth={false}
                  loading={updatingId === lead.id}
                  label={t("leads.completeLeaseButton")}
                  icon={
                    <CheckCircle
                      size={14}
                      color={COLORS.white}
                      strokeWidth={2}
                    />
                  }
                  onPress={() => {
                    setRatingTarget({
                      propertyId: lead.property_id,
                      renterId: lead.renter_id,
                      leadId: lead.id,
                    });
                  }}
                />
              </View>
            )}
          </View>
        )}
      </Card>
    );
  };

  const activeLeads = leads.filter((l) => l.status !== "Lease Sent");

  if (loading && !refreshing) {
    return (
      <View style={styles.container}>
        <View style={styles.scrollContent}>
          {[0, 1, 2].map((i) => (
            <Skeleton
              key={i}
              height={88}
              radius={RADII.lg}
              style={styles.skeletonRow}
            />
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {onClose && (
        <View style={styles.header}>
          <Text style={styles.title}>{t("leads.managementTitle")}</Text>
          <Button
            variant="secondary"
            size="sm"
            fullWidth={false}
            label={t("leads.doneButton")}
            onPress={onClose}
          />
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              {t("leads.activeLeadsTitle")}
            </Text>
            <Badge tone="primary" label={String(activeLeads.length)} />
          </View>

          {activeLeads.length === 0 ? (
            <Text style={styles.emptyActiveLeadsText}>
              {t("leads.noActiveLeads")}
            </Text>
          ) : (
            <View
              style={[
                styles.activeLeadsGrid,
                isTablet && styles.activeLeadsGridTablet,
              ]}
            >
              {activeLeads.map((lead) => (
                <Card
                  key={lead.id}
                  style={[
                    styles.activeLeadCard,
                    isTablet && styles.activeLeadCardTablet,
                  ]}
                >
                  <LeadListItem
                    renterName={
                      lead.profiles?.full_name || lead.renter_id.slice(0, 8)
                    }
                    propertyTitle={`${lead.properties.address}${lead.properties.city ? `, ${lead.properties.city}` : ""}`}
                    status={lead.status}
                    date={formatLeadDate(lead.created_at)}
                    onPress={() =>
                      setExpandedLeadId(
                        expandedLeadId === lead.id ? null : lead.id,
                      )
                    }
                    embedded
                  />

                  {expandedLeadId === lead.id && (
                    <View style={styles.expandedContent}>
                      {lead.message && (
                        <Text style={styles.leadMessage} numberOfLines={3}>
                          &quot;{lead.message}&quot;
                        </Text>
                      )}

                      <View style={styles.actionRow}>
                        <Text style={styles.updateLabel}>
                          {t("leads.updateStatusLabel")}
                        </Text>
                        <StatusStepper
                          current={lead.status}
                          disabled={updatingId === lead.id}
                          onSelect={(s) => updateLeadStatus(lead.id, s)}
                        />
                      </View>

                      <View style={styles.actionRow}>
                        <Button
                          size="sm"
                          fullWidth={false}
                          label={t("leads.chatButton")}
                          icon={
                            <MessageCircle
                              size={14}
                              color={COLORS.white}
                              strokeWidth={2}
                            />
                          }
                          onPress={() => {
                            setExpandedLeadId(null);
                            setActiveChatLeadId(lead.id);
                          }}
                          style={styles.inlineAction}
                        />
                      </View>
                    </View>
                  )}
                </Card>
              ))}
            </View>
          )}
        </View>

        {STATUS_ORDER.map((status) => {
          const statusLeads = leads.filter((l) => l.status === status);
          if (statusLeads.length === 0) return null;

          return (
            <View key={status} style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                  {getLeadStatusLabel(status, t)}
                </Text>
                <Badge tone="primary" label={String(statusLeads.length)} />
              </View>
              {statusLeads.map(renderLeadCard)}
            </View>
          );
        })}

        {leads.length === 0 && (
          <EmptyState
            icon={
              <TrendingUp size={64} color={COLORS.inkMuted} strokeWidth={2} />
            }
            title={t("leads.emptyTitle")}
            description={t("leads.emptySubtitle")}
          />
        )}
      </ScrollView>

      {ratingTarget && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ReviewSystem
              raterId={session.user.id}
              renterId={ratingTarget.renterId}
              category="renter"
              onSubmitSuccess={() => {
                updateLeadStatus(ratingTarget.leadId, "Lease Sent"); // Keep status or add 'Archived'
                setRatingTarget(null);
                Alert.alert(
                  t("common.alerts.success"),
                  t("leads.leaseCompletedRated"),
                );
              }}
              onCancel={() => setRatingTarget(null)}
            />
          </View>
        </View>
      )}

      {activeChatLeadId && (
        <ChatThread
          leadId={activeChatLeadId}
          currentUserId={session.user.id}
          onClose={() => setActiveChatLeadId(null)}
        />
      )}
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
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: {
    ...TYPE.h2,
    color: COLORS.inkStrong,
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 40,
  },
  skeletonRow: {
    marginBottom: SPACING.md,
  },
  activeLeadsGrid: {
    width: "100%",
  },
  activeLeadsGridTablet: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  activeLeadCard: {
    marginBottom: SPACING.sm,
  },
  activeLeadCardTablet: {
    width: "48%",
  },
  emptyActiveLeadsText: {
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
  },
  section: {
    marginBottom: SPACING.lg,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    gap: 8,
  },
  sectionTitle: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
  },
  leadCard: {
    marginBottom: SPACING.sm,
  },
  expandedContent: {
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  leadMessage: {
    ...TYPE.bodyMedium,
    color: COLORS.ink,
    fontStyle: "italic",
    marginBottom: SPACING.md,
    backgroundColor: COLORS.surfaceAlt,
    padding: SPACING.sm,
    borderRadius: RADII.sm,
  },
  actionRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 12,
  },
  updateLabel: {
    ...TYPE.label,
    color: COLORS.inkMuted,
    marginBottom: SPACING.sm,
  },
  stepperRow: {
    flexDirection: "row",
    gap: SPACING.sm,
  },
  stepperDisabled: {
    opacity: 0.5,
  },
  inlineAction: {
    alignSelf: "flex-start",
  },
  modalOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 20,
    zIndex: 2000,
  },
  modalContent: {
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
  },
});
