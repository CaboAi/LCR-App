import React, { useEffect, useCallback, useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
  Switch,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTranslation } from "react-i18next";
import i18n from "../../src/i18n";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withSequence,
  withDelay,
  interpolate,
  Easing,
  runOnJS,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useSession } from "../../src/providers/SessionProvider";
import { supabase } from "../../src/lib/supabase";
import * as profileService from "../../src/services/profileService";
import type { AccountProfile } from "../../src/types/database";
import {
  COLORS,
  FONTS,
  SPACING,
  TYPE,
  RADII,
  ELEVATION,
  NUMERIC,
} from "../../src/theme/theme";
import { formatDate } from "../../src/utils/format";
import { Card, Badge, Chip, VerifiedTag, ScreenContainer } from "../../src/ui";

const CARD_BORDER_RADIUS = 20;
const AVATAR_SIZE = 88;
const FLIP_DURATION = 500;

// ─── Hooks ───────────────────────────────────────────────

function useProfileData(userId: string | undefined, isDemo: boolean) {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const profileRequest = useRef(0);
  const [stats, setStats] = useState({
    listings: 0,
    applications: 0,
    rating: 0,
  });

  const reload = useCallback(() => {
    const request = (profileRequest.current += 1);
    setProfile(null);
    setStats({ listings: 0, applications: 0, rating: 0 });
    if (!userId) return;
    if (isDemo) {
      setProfile({
        id: "demo-user-id",
        role: "renter",
        full_name: "Demo User",
        first_name: "Demo",
        last_name: "User",
        email: "demo@caborentals.com",
        phone_number: null,
        bio: null,
        avatar_url: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      setStats({ listings: 3, applications: 5, rating: 4.8 });
      return;
    }

    profileService.fetchProfile(userId).then((p) => {
      if (request === profileRequest.current) setProfile(p);
    });

    supabase
      .from("properties")
      .select("id", { count: "exact", head: true })
      .eq("landlord_id", userId)
      .then(({ count }) => {
        if (request === profileRequest.current)
          setStats((prev) => ({ ...prev, listings: count ?? 0 }));
      });

    supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("renter_id", userId)
      .then(({ count }) => {
        if (request === profileRequest.current)
          setStats((prev) => ({ ...prev, applications: count ?? 0 }));
      });

    supabase
      .from("ratings")
      .select("rating")
      .eq("rater_id", userId)
      .then(({ data }) => {
        if (request === profileRequest.current && data && data.length > 0) {
          const avg = data.reduce((sum, r) => sum + r.rating, 0) / data.length;
          setStats((prev) => ({ ...prev, rating: Math.round(avg * 10) / 10 }));
        }
      });
  }, [userId, isDemo]);

  useEffect(() => {
    reload();
    return () => {
      profileRequest.current += 1;
    };
  }, [reload]);

  return {
    profile: profile?.id === userId ? profile : null,
    setProfile,
    stats,
    reload,
  };
}

// ─── Sub-components ──────────────────────────────────────

function HolographicShine() {
  const shimmer = useSharedValue(0);

  useEffect(() => {
    shimmer.value = withTiming(0, { duration: 0 });
    const run = () => {
      shimmer.value = withTiming(
        1,
        { duration: 3000, easing: Easing.inOut(Easing.ease) },
        () => {
          shimmer.value = 0;
          runOnJS(run)();
        },
      );
    };
    run();
  }, [shimmer]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(shimmer.value, [0, 1], [-200, 400]) },
    ],
  }));

  return (
    <Animated.View style={[styles.shine, animatedStyle]}>
      <LinearGradient
        colors={[
          "transparent",
          "rgba(255,255,255,0.08)",
          "rgba(255,255,255,0.18)",
          "rgba(255,255,255,0.08)",
          "transparent",
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

function AvatarInitials({ name }: { name: string }) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <LinearGradient
      colors={[COLORS.primary, COLORS.sandDeep]}
      style={styles.avatarFallback}
    >
      <Text style={styles.avatarInitials}>{initials || "?"}</Text>
    </LinearGradient>
  );
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <Card elevation="e1" style={styles.statChip}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Card>
  );
}

function MenuItem({
  label,
  onPress,
  destructive,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress}>
      <Text
        style={[styles.menuItemText, destructive && styles.menuItemDestructive]}
      >
        {label}
      </Text>
      <ChevronRight
        size={18}
        color={destructive ? COLORS.error : COLORS.inkMuted}
        strokeWidth={2}
      />
    </TouchableOpacity>
  );
}

// ─── Verified Stamp Overlay ──────────────────────────────

function VerifiedStamp({ visible }: { visible: boolean }) {
  const { t } = useTranslation();
  const scale = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      opacity.value = 1;
      scale.value = withSpring(1, { damping: 8, stiffness: 180 });
      opacity.value = withDelay(1200, withTiming(0, { duration: 600 }));
      scale.value = withDelay(1200, withTiming(0, { duration: 600 }));
    }
  }, [visible, scale, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  if (!visible) return null;

  return (
    <Animated.View style={[styles.stampOverlay, animatedStyle]}>
      <View style={styles.stampCircle}>
        <Text style={styles.stampText}>{t("profile.verifiedBadge")}</Text>
      </View>
    </Animated.View>
  );
}

// ─── Main Screen ─────────────────────────────────────────

export default function ProfileScreen() {
  const { session, isDemo } = useSession();
  // Remount all draft/edit state when the account changes, including private phone input.
  return (
    <ProfileContent
      key={`${isDemo ? "demo" : "account"}:${session?.user.id ?? "signed-out"}`}
    />
  );
}

function ProfileContent() {
  const { t } = useTranslation();
  const { session, role, isDemo, signOut } = useSession();
  const router = useRouter();
  const { profile, setProfile, stats, reload } = useProfileData(
    session?.user.id,
    isDemo,
  );

  // Flip state
  const [isEditing, setIsEditing] = useState(false);
  const flipProgress = useSharedValue(0);

  // Edit form state
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editBio, setEditBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [localAvatarUri, setLocalAvatarUri] = useState<string | null>(null);

  // Stamp state
  const [showStamp, setShowStamp] = useState(false);

  // Settings state
  const [notifMessages, setNotifMessages] = useState(true);
  const [notifLeads, setNotifLeads] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    AsyncStorage.multiGet(["notif_messages", "notif_leads"]).then((pairs) => {
      const map = Object.fromEntries(pairs.map(([k, v]) => [k, v]));
      if (map.notif_messages !== null)
        setNotifMessages(map.notif_messages === "true");
      if (map.notif_leads !== null) setNotifLeads(map.notif_leads === "true");
    });
  }, []);

  async function handleLanguageToggle() {
    const newLang = i18n.language === "en" ? "es" : "en";
    await i18n.changeLanguage(newLang);
    await AsyncStorage.setItem("app_language", newLang);
  }

  async function handleNotifMessages(value: boolean) {
    setNotifMessages(value);
    await AsyncStorage.setItem("notif_messages", String(value));
  }

  async function handleNotifLeads(value: boolean) {
    setNotifLeads(value);
    await AsyncStorage.setItem("notif_leads", String(value));
  }

  const displayName =
    profile?.full_name ||
    session?.user.email?.split("@")[0] ||
    t("profile.defaultDisplayName");
  const memberSince = profile?.created_at
    ? formatDate(profile.created_at, {
        month: "short",
        year: "numeric",
      })
    : "";

  const isVerified =
    !isDemo &&
    !!profile?.first_name &&
    !!profile?.last_name &&
    !!profile?.avatar_url;

  const isRenter = role === "renter";
  const isAgent = role === "agent";

  const isWeb = Platform.OS === "web";

  // ── Animation styles ──
  // Web: crossfade (3D transforms are unreliable on react-native-web)
  // Native: 3D card flip

  const frontAnimatedStyle = useAnimatedStyle(() => {
    if (isWeb) {
      return {
        opacity: interpolate(flipProgress.value, [0, 0.5, 1], [1, 0, 0]),
      };
    }
    const rotateY = interpolate(flipProgress.value, [0, 1], [0, 180]);
    return {
      transform: [{ perspective: 1000 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: "hidden" as const,
    };
  });

  const backAnimatedStyle = useAnimatedStyle(() => {
    if (isWeb) {
      return {
        opacity: interpolate(flipProgress.value, [0, 0.5, 1], [0, 0, 1]),
      };
    }
    const rotateY = interpolate(flipProgress.value, [0, 1], [180, 360]);
    return {
      transform: [{ perspective: 1000 }, { rotateY: `${rotateY}deg` }],
      backfaceVisibility: "hidden" as const,
    };
  });

  // ── Handlers ──

  function handleEdit() {
    setEditFirstName(profile?.first_name ?? "");
    setEditLastName(profile?.last_name ?? "");
    setEditPhone(profile?.phone_number ?? "");
    setEditBio(profile?.bio ?? "");
    setLocalAvatarUri(null);
    setIsEditing(true);
    flipProgress.value = withTiming(1, {
      duration: FLIP_DURATION,
      easing: Easing.inOut(Easing.ease),
    });
  }

  function handleCancel() {
    setLocalAvatarUri(null);
    flipProgress.value = withTiming(
      0,
      {
        duration: FLIP_DURATION,
        easing: Easing.inOut(Easing.ease),
      },
      () => {
        runOnJS(setIsEditing)(false);
      },
    );
  }

  async function handleSave() {
    if (!session?.user.id) return;

    if (isDemo) {
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              first_name: editFirstName || null,
              last_name: editLastName || null,
              full_name:
                [editFirstName, editLastName].filter(Boolean).join(" ") || null,
              phone_number: editPhone || null,
              bio: editBio || null,
              avatar_url: localAvatarUri || prev.avatar_url,
            }
          : prev,
      );
      const nowVerified =
        !!editFirstName &&
        !!editLastName &&
        !!(localAvatarUri || profile?.avatar_url);
      flipProgress.value = withTiming(
        0,
        {
          duration: FLIP_DURATION,
          easing: Easing.inOut(Easing.ease),
        },
        () => {
          runOnJS(setIsEditing)(false);
          if (nowVerified) {
            runOnJS(setShowStamp)(true);
          }
        },
      );
      return;
    }

    setSaving(true);
    const result = await profileService.updateProfile(session.user.id, {
      first_name: editFirstName || null,
      last_name: editLastName || null,
      phone_number: editPhone || null,
      bio: editBio || null,
    });
    setSaving(false);

    if (!result.success) {
      console.error("Profile save failed:", result.error);
      Alert.alert(t("common.alerts.error"), t("profile.saveFailedMessage"));
      return;
    }

    reload();

    const nowVerified =
      !!editFirstName &&
      !!editLastName &&
      !!(localAvatarUri || profile?.avatar_url);

    flipProgress.value = withTiming(
      0,
      {
        duration: FLIP_DURATION,
        easing: Easing.inOut(Easing.ease),
      },
      () => {
        runOnJS(setIsEditing)(false);
        if (nowVerified) {
          runOnJS(setShowStamp)(true);
        }
      },
    );
  }

  async function handleAvatarUpload() {
    if (!session?.user.id) return;

    if (isDemo) {
      setLocalAvatarUri("https://i.pravatar.cc/200?u=demo");
      return;
    }

    setUploadingAvatar(true);
    try {
      const result = await profileService.uploadAvatar(session.user.id);
      if (result.success && result.publicUrl) {
        setLocalAvatarUri(result.publicUrl);
        setProfile((prev) =>
          prev ? { ...prev, avatar_url: result.publicUrl! } : prev,
        );
      } else if (!result.cancelled) {
        console.error("Avatar upload failed:", result.error);
        Alert.alert(
          t("profile.uploadErrorTitle"),
          t("profile.uploadFailedMessage"),
        );
      }
    } catch (e) {
      console.error("Avatar upload error:", e);
      Alert.alert(
        t("profile.uploadErrorTitle"),
        t("profile.uploadFailedMessage"),
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  function handleSignOut() {
    Alert.alert(t("common.signOut"), t("profile.signOutConfirmMessage"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("common.signOut"), style: "destructive", onPress: signOut },
    ]);
  }

  // Reset stamp after it plays
  useEffect(() => {
    if (showStamp) {
      const timer = setTimeout(() => setShowStamp(false), 2200);
      return () => clearTimeout(timer);
    }
  }, [showStamp]);

  const currentAvatarUrl = localAvatarUri || profile?.avatar_url;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
    >
      <ScreenContainer width="content">
        {/* === FLIP CARD === */}
        <View style={styles.cardOuter}>
          {/* FRONT FACE — flows normally when !isEditing, absolute when isEditing */}
          <Animated.View
            style={[
              styles.cardFace,
              isEditing && styles.cardFaceHidden,
              frontAnimatedStyle,
            ]}
            pointerEvents={isEditing ? "none" : "auto"}
          >
            <LinearGradient
              colors={[COLORS.primary, COLORS.sandDeep, COLORS.sand]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.cardGradient}
            >
              <HolographicShine />

              <View style={styles.cardTopRow}>
                <Text style={styles.cardBrand}>LCR</Text>
                <View style={styles.cardTopRight}>
                  {isVerified ? (
                    <VerifiedTag label={t("profile.verifiedBadge")} />
                  ) : (
                    <Badge
                      tone="neutral"
                      label={t("profile.unverifiedBadge")}
                    />
                  )}
                  <Chip label={t("profile.editBadge")} onPress={handleEdit} />
                </View>
              </View>

              <View style={styles.cardBody}>
                <View style={styles.avatarContainer}>
                  {currentAvatarUrl ? (
                    <Image
                      source={{ uri: currentAvatarUrl }}
                      style={styles.avatar}
                    />
                  ) : (
                    <AvatarInitials name={displayName} />
                  )}
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.cardName} numberOfLines={1}>
                    {displayName}
                  </Text>
                  <Text style={styles.cardEmail} numberOfLines={1}>
                    {profile?.email || session?.user.email}
                  </Text>
                  <View style={styles.cardRolePill}>
                    <Text style={styles.cardRoleText}>
                      {role
                        ? t(`auth.roles.${role}`)
                        : t("common.notAvailable")}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.cardFooter}>
                <Text style={styles.cardFooterLabel}>
                  {t("profile.memberSinceLabel")}
                </Text>
                <Text style={styles.cardFooterValue}>{memberSince}</Text>
              </View>
            </LinearGradient>

            <VerifiedStamp visible={showStamp} />
          </Animated.View>

          {/* BACK FACE — flows normally when isEditing, absolute when !isEditing */}
          <Animated.View
            style={[
              styles.cardFace,
              !isEditing && styles.cardFaceHidden,
              backAnimatedStyle,
            ]}
            pointerEvents={isEditing ? "auto" : "none"}
          >
            <LinearGradient
              colors={[COLORS.sandDeep, COLORS.primary, COLORS.sand]}
              start={{ x: 1, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={styles.cardGradient}
            >
              <HolographicShine />

              <Text style={styles.backTitle}>{t("profile.editProfile")}</Text>

              {/* Avatar upload */}
              <TouchableOpacity
                style={styles.backAvatarContainer}
                onPress={handleAvatarUpload}
                disabled={uploadingAvatar}
              >
                {uploadingAvatar ? (
                  <View style={styles.avatarFallback}>
                    <ActivityIndicator size="small" color={COLORS.white} />
                  </View>
                ) : currentAvatarUrl ? (
                  <Image
                    source={{ uri: currentAvatarUrl }}
                    style={styles.avatar}
                  />
                ) : (
                  <AvatarInitials name={editFirstName || displayName} />
                )}
                <View style={styles.avatarEditHint}>
                  <Text style={styles.avatarEditHintText}>
                    {t("profile.avatarTapHint")}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Form fields */}
              <View style={styles.formRow}>
                <TextInput
                  style={[styles.formInput, { flex: 1, marginRight: 8 }]}
                  placeholder={t("profile.firstNamePlaceholder")}
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  value={editFirstName}
                  onChangeText={setEditFirstName}
                />
                <TextInput
                  style={[styles.formInput, { flex: 1 }]}
                  placeholder={t("profile.lastNamePlaceholder")}
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  value={editLastName}
                  onChangeText={setEditLastName}
                />
              </View>

              <TextInput
                style={styles.formInput}
                placeholder={t("profile.phonePlaceholder")}
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={editPhone}
                onChangeText={setEditPhone}
                keyboardType="phone-pad"
              />

              <TextInput
                style={[styles.formInput, styles.formTextarea]}
                placeholder={t("profile.bioPlaceholder")}
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={editBio}
                onChangeText={setEditBio}
                multiline
                numberOfLines={3}
              />

              {/* Action buttons */}
              <View style={styles.formActions}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={handleCancel}
                  disabled={saving}
                >
                  <Text style={styles.cancelButtonText}>
                    {t("common.cancel")}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={handleSave}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color={COLORS.white} />
                  ) : (
                    <Text style={styles.saveButtonText}>
                      {t("common.save")}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </LinearGradient>
          </Animated.View>
        </View>

        {/* === STAT CHIPS === */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statsRow}
        >
          {isRenter ? (
            <>
              <StatChip
                label={t("profile.statApplications")}
                value={String(stats.applications)}
              />
              <StatChip
                label={t("profile.statAvgRating")}
                value={stats.rating > 0 ? String(stats.rating) : "--"}
              />
            </>
          ) : (
            <>
              <StatChip
                label={t("profile.statListings")}
                value={String(stats.listings)}
              />
              <StatChip
                label={t("profile.statApplications")}
                value={String(stats.applications)}
              />
              {isAgent && (
                <StatChip
                  label={t("profile.statAvgRating")}
                  value={stats.rating > 0 ? String(stats.rating) : "--"}
                />
              )}
            </>
          )}
        </ScrollView>

        {/* === MENU === */}
        <View style={styles.menuCard}>
          <MenuItem label={t("profile.editProfile")} onPress={handleEdit} />
          {isRenter ? (
            <MenuItem
              label={t("profile.menuMyApplications")}
              onPress={() => router.push("/(tabs)/leases")}
            />
          ) : (
            <MenuItem
              label={t("profile.menuMyListings")}
              onPress={() => router.push("/(tabs)/my-listings")}
            />
          )}
          <MenuItem
            label={t("profile.menuLanguage", {
              lang: i18n.language.toUpperCase(),
            })}
            onPress={handleLanguageToggle}
          />
          <MenuItem
            label={t("profile.menuNotifications")}
            onPress={() => setShowSettings((v) => !v)}
          />
          {showSettings && (
            <View style={styles.notifContainer}>
              <View style={styles.notifRow}>
                <Text style={styles.notifLabel}>
                  {t("profile.notifNewMessages")}
                </Text>
                <Switch
                  value={notifMessages}
                  onValueChange={handleNotifMessages}
                  trackColor={{ false: COLORS.border, true: COLORS.primary }}
                  thumbColor={COLORS.white}
                />
              </View>
              <View style={styles.notifRow}>
                <Text style={styles.notifLabel}>
                  {t("profile.notifLeadUpdates")}
                </Text>
                <Switch
                  value={notifLeads}
                  onValueChange={handleNotifLeads}
                  trackColor={{ false: COLORS.border, true: COLORS.primary }}
                  thumbColor={COLORS.white}
                />
              </View>
            </View>
          )}
          <MenuItem
            label={t("common.signOut")}
            onPress={handleSignOut}
            destructive
          />
        </View>
      </ScreenContainer>
    </ScrollView>
  );
}

// ─── Styles ──────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.page,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: 60,
  },

  // ── Flip Card Container ──
  cardOuter: {
    borderRadius: CARD_BORDER_RADIUS,
    ...ELEVATION.e3,
  },
  cardFace: {
    borderRadius: CARD_BORDER_RADIUS,
    overflow: "hidden",
  },
  cardFaceHidden: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  cardGradient: {
    borderRadius: CARD_BORDER_RADIUS,
    padding: SPACING.lg,
    overflow: "hidden",
  },
  shine: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 200,
    zIndex: 1,
  },

  // ── Front Face ──
  cardTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: SPACING.lg,
  },
  cardBrand: {
    fontSize: 18,
    fontFamily: FONTS.bold,
    color: COLORS.white,
    letterSpacing: 3,
    opacity: 0.9,
  },
  cardTopRight: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 8,
    marginLeft: SPACING.sm,
  },
  cardBody: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACING.lg,
  },
  avatarContainer: {
    marginRight: SPACING.md,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.5)",
  },
  avatarFallback: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.5)",
  },
  avatarInitials: {
    fontSize: 32,
    fontFamily: FONTS.bold,
    color: COLORS.white,
  },
  cardInfo: {
    flex: 1,
  },
  cardName: {
    fontSize: 20,
    fontFamily: FONTS.bold,
    color: COLORS.white,
    marginBottom: 2,
  },
  cardEmail: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    color: "rgba(255,255,255,0.75)",
    marginBottom: SPACING.sm,
  },
  cardRolePill: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADII.full,
  },
  cardRoleText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.white,
    letterSpacing: 1,
  },
  cardFooter: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.2)",
    paddingTop: SPACING.sm,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  cardFooterLabel: {
    fontSize: 11,
    fontFamily: FONTS.medium,
    color: "rgba(255,255,255,0.6)",
    letterSpacing: 1,
  },
  cardFooterValue: {
    fontSize: 11,
    fontFamily: FONTS.semiBold,
    color: COLORS.white,
  },

  // ── Verified Stamp ──
  stampOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  stampCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 4,
    borderColor: COLORS.white,
    backgroundColor: "rgba(200, 84, 59, 0.9)",
    justifyContent: "center",
    alignItems: "center",
    ...ELEVATION.e3,
  },
  stampText: {
    fontSize: 18,
    fontFamily: FONTS.bold,
    color: COLORS.white,
    letterSpacing: 3,
  },

  // ── Back Face (Edit Form) — on gradient, white-on-translucent ──
  backTitle: {
    fontSize: 16,
    fontFamily: FONTS.bold,
    color: COLORS.white,
    letterSpacing: 1,
    textAlign: "center",
    marginBottom: SPACING.md,
  },
  backAvatarContainer: {
    alignSelf: "center",
    marginBottom: SPACING.md,
    position: "relative",
  },
  avatarEditHint: {
    position: "absolute",
    bottom: 0,
    right: 0,
    backgroundColor: COLORS.primary,
    borderRadius: RADII.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.5)",
  },
  avatarEditHintText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.white,
    letterSpacing: 0.5,
  },
  formRow: {
    flexDirection: "row",
    marginBottom: SPACING.sm,
  },
  formInput: {
    backgroundColor: "rgba(255,255,255,0.15)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: FONTS.medium,
    color: COLORS.white,
    marginBottom: SPACING.sm,
  },
  formTextarea: {
    minHeight: 60,
    textAlignVertical: "top",
  },
  formActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: SPACING.xs,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "rgba(255,255,255,0.15)",
    borderRadius: RADII.md,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },
  cancelButtonText: {
    fontSize: 14,
    fontFamily: FONTS.semiBold,
    color: COLORS.white,
  },
  saveButton: {
    flex: 1,
    backgroundColor: "rgba(255,255,255,0.3)",
    borderRadius: RADII.md,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.5)",
  },
  saveButtonText: {
    fontSize: 14,
    fontFamily: FONTS.bold,
    color: COLORS.white,
  },

  // ── Stat Chips ──
  statsRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: SPACING.lg,
    paddingHorizontal: 2,
  },
  statChip: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    alignItems: "center",
    minWidth: 100,
  },
  statValue: {
    ...TYPE.h2,
    color: COLORS.primary,
    ...NUMERIC,
  },
  statLabel: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
    marginTop: 2,
  },

  // ── Menu ──
  menuCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    marginTop: SPACING.lg,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: SPACING.md,
  },
  menuItemText: {
    ...TYPE.body,
    color: COLORS.ink,
    flex: 1,
  },
  menuItemDestructive: {
    color: COLORS.error,
  },
  notifContainer: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
    backgroundColor: COLORS.surfaceAlt,
  },
  notifRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surface,
    gap: SPACING.md,
  },
  notifLabel: {
    ...TYPE.bodyMedium,
    color: COLORS.ink,
    flex: 1,
  },
});
