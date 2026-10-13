import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  SafeAreaView,
} from "react-native";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";
import { Notification } from "../types/database";
import { COLORS, SPACING, TYPE, RADII } from "../theme/theme";
import { formatDate } from "../utils/format";
import { getLeadStatusLabel } from "../constants/statusOptions";
import {
  MessageCircle,
  TrendingUp,
  FilePen,
  Bell,
  BellOff,
} from "lucide-react-native";
import { Card, Button, EmptyState, ScreenContainer } from "../ui";

interface NotificationCenterProps {
  onClose: () => void;
  onAction: (type: string, metadata: any) => void;
  userId: string;
}

export default function NotificationCenter({
  onClose,
  onAction,
  userId,
}: NotificationCenterProps) {
  const { t } = useTranslation();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchNotifications();
    subscribeToNotifications();

    return () => {
      supabase.channel(`notifications:${userId}`).unsubscribe();
    };
  }, [userId]);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) throw error;
      setNotifications(data || []);
    } catch (error) {
      console.error("Error fetching notifications:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const subscribeToNotifications = () => {
    supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const newNotif = payload.new as Notification;
          setNotifications((prev) => [newNotif, ...prev.slice(0, 19)]);
        },
      )
      .subscribe();
  };

  const markAsRead = async (id: string) => {
    try {
      const { error } = await (supabase as any)
        .from("notifications")
        .update({ is_read: true })
        .eq("id", id);

      if (error) throw error;
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)),
      );
    } catch (error) {
      console.error("Error marking notification as read:", error);
    }
  };

  const renderNotification = ({ item }: { item: Notification }) => {
    const time = formatDate(item.created_at, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    const getIcon = (type: string) => {
      const iconProps = {
        size: 20,
        color: COLORS.inkStrong,
        strokeWidth: 2,
      } as const;
      switch (type) {
        case "new_message":
          return <MessageCircle {...iconProps} />;
        case "lease_sent":
          return <FilePen {...iconProps} />;
        case "new_lead":
        case "lead_status_update":
          return <TrendingUp {...iconProps} />;
        default:
          return <Bell {...iconProps} />;
      }
    };

    // Localize copy from the canonical type + params at read time. Status params
    // route through the label helper so they localize too. Falls back to the
    // legacy stored title/content (or a generic title) for unknown types.
    const rawParams = (item.params ?? {}) as Record<string, unknown>;
    const renderParams: Record<string, unknown> = { ...rawParams };
    if (typeof rawParams.status === "string") {
      renderParams.status = getLeadStatusLabel(rawParams.status, t);
    }
    renderParams.renterName =
      rawParams.renterName || t("notifications.fallbackName");
    renderParams.senderName =
      rawParams.senderName || t("notifications.fallbackName");
    renderParams.propertyName =
      rawParams.propertyName || t("notifications.fallbackProperty");

    const title = t(`notifications.types.${item.type}.title`, {
      ...renderParams,
      defaultValue: item.title ?? t("notifications.fallbackTitle"),
    });
    const body = t(`notifications.types.${item.type}.body`, {
      ...renderParams,
      defaultValue: item.content ?? "",
    });

    return (
      <Card
        elevation="e1"
        style={[styles.notificationCard, !item.is_read && styles.unreadCard]}
        onPress={() => {
          markAsRead(item.id);
          onAction(item.type, item.metadata);
        }}
      >
        <View style={styles.iconContainer}>{getIcon(item.type)}</View>
        <View style={styles.contentContainer}>
          <View style={styles.notifHeader}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            {!item.is_read && <View style={styles.unreadDot} />}
          </View>
          <Text style={styles.content} numberOfLines={2}>
            {body}
          </Text>
          <Text style={styles.timestamp}>{time}</Text>
        </View>
      </Card>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScreenContainer fill width="content">
        <View style={styles.header}>
          <Text style={styles.headerTitle}>
            {t("notifications.headerTitle")}
          </Text>
          <Button
            variant="secondary"
            size="sm"
            fullWidth={false}
            label={t("notifications.doneButton")}
            onPress={onClose}
          />
        </View>

        {loading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          <FlatList
            data={notifications}
            renderItem={renderNotification}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            onRefresh={fetchNotifications}
            refreshing={refreshing}
            ListEmptyComponent={
              <EmptyState
                icon={
                  <BellOff size={48} color={COLORS.inkMuted} strokeWidth={2} />
                }
                title={t("notifications.emptyState")}
              />
            }
          />
        )}
      </ScreenContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.page,
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 200,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: {
    ...TYPE.h2,
    color: COLORS.inkStrong,
    flex: 1,
  },
  listContent: {
    padding: 12,
    flexGrow: 1,
  },
  notificationCard: {
    flexDirection: "row",
    marginBottom: 12,
  },
  unreadCard: {
    backgroundColor: COLORS.trustTint,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.trust,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surfaceAlt,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  contentContainer: {
    flex: 1,
  },
  notifHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  title: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.trust,
    marginLeft: 8,
  },
  content: {
    ...TYPE.bodyMedium,
    color: COLORS.ink,
    marginBottom: 6,
  },
  timestamp: {
    ...TYPE.micro,
    color: COLORS.inkMuted,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});
