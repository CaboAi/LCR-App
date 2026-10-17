import React from "react";
import type { ColorValue } from "react-native";
import { Tabs, useRouter } from "expo-router";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTranslation } from "react-i18next";
import { useSession } from "../../src/providers/SessionProvider";

import { COLORS, FONTS, SPACING } from "../../src/theme/theme";
import i18n from "../../src/i18n";
import {
  Home,
  Heart,
  Building,
  Users,
  FileText,
  Banknote,
  User,
  Bell,
  MessageSquare,
} from "lucide-react-native";

// Use the full tab width, including the button's default inset, for long labels.
const renderTabLabel = (label: string) =>
  function TabLabel({ color }: { color: ColorValue }) {
    return (
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.9}
        style={[styles.tabLabel, { color }]}
      >
        {label}
      </Text>
    );
  };

function HeaderRight() {
  const { signOut } = useSession();
  const router = useRouter();
  const { t } = useTranslation();

  return (
    <View style={styles.headerRight}>
      <TouchableOpacity
        style={styles.notificationButton}
        onPress={() => router.push("/notifications")}
      >
        <Bell size={22} color={COLORS.inkStrong} strokeWidth={2} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.languageToggle}
        onPress={async () => {
          const newLang = i18n.language === "en" ? "es" : "en";
          await i18n.changeLanguage(newLang);
          await AsyncStorage.setItem("app_language", newLang);
        }}
      >
        <Text style={styles.languageToggleText}>
          {i18n.language.toUpperCase()}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.signOutButton} onPress={signOut}>
        <Text style={styles.signOutButtonText}>{t("common.signOut")}</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function TabsLayout() {
  const { role } = useSession();
  const { t } = useTranslation();

  const isRenter = role === "renter";
  const isLandlord = role === "landlord";
  const isAgent = role === "agent";

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.inkMuted,
        tabBarLabelStyle: {
          fontFamily: FONTS.semiBold,
          fontSize: 11,
        },
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
          height: Platform.OS === "ios" ? 88 : 70,
          paddingTop: 10,
          paddingBottom: Platform.OS === "ios" ? 30 : 10,
        },
        headerStyle: {
          backgroundColor: COLORS.surface,
        },
        headerTitleStyle: {
          fontFamily: FONTS.bold,
          color: COLORS.inkStrong,
        },
        headerRight: () => <HeaderRight />,
      }}
    >
      <Tabs.Screen name="search" options={{ href: null }} />
      {/* Renter-only tabs */}
      <Tabs.Screen
        name="index"
        options={{
          title: t("listing.feedTitle"),
          tabBarLabel: renderTabLabel(t("listing.feedTitle")),
          headerTitle: "LCR App",
          href: isRenter ? undefined : null,
          tabBarIcon: ({ color }) => (
            <Home size={22} color={color} strokeWidth={2} />
          ),
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          title: t("common.nav.saved"),
          tabBarLabel: renderTabLabel(t("common.nav.saved")),
          href: isRenter ? undefined : null,
          tabBarIcon: ({ color }) => (
            <Heart size={22} color={color} strokeWidth={2} />
          ),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: t("common.nav.messages"),
          tabBarLabel: renderTabLabel(t("common.nav.messages")),
          href: isRenter ? undefined : null,
          tabBarIcon: ({ color }) => (
            <MessageSquare size={22} color={color} strokeWidth={2} />
          ),
        }}
      />
      {/* Landlord / Agent tabs */}
      <Tabs.Screen
        name="my-listings"
        options={{
          title: t("common.nav.myListings"),
          tabBarLabel: renderTabLabel(t("common.nav.myListings")),
          href: isLandlord || isAgent ? undefined : null,
          tabBarIcon: ({ color }) => (
            <Building size={22} color={color} strokeWidth={2} />
          ),
        }}
      />
      <Tabs.Screen
        name="leads"
        options={{
          title: t("leads.navTitle"),
          tabBarLabel: renderTabLabel(t("leads.navTitle")),
          href: isLandlord || isAgent ? undefined : null,
          tabBarIcon: ({ color }) => (
            <Users size={22} color={color} strokeWidth={2} />
          ),
        }}
      />
      <Tabs.Screen
        name="leases"
        options={{
          title: t("common.nav.leases"),
          tabBarLabel: renderTabLabel(t("common.nav.leases")),
          tabBarIcon: ({ color }) => (
            <FileText size={22} color={color} strokeWidth={2} />
          ),
        }}
      />
      {/* Agent-only */}
      <Tabs.Screen
        name="commissions"
        options={{
          title: t("commission.navTitle"),
          tabBarLabel: renderTabLabel(t("commission.navTitle")),
          href: isAgent ? undefined : null,
          tabBarIcon: ({ color }) => (
            <Banknote size={22} color={color} strokeWidth={2} />
          ),
        }}
      />
      {/* All roles */}
      <Tabs.Screen
        name="profile"
        options={{
          title: t("common.nav.profile"),
          tabBarLabel: renderTabLabel(t("common.nav.profile")),
          tabBarIcon: ({ color }) => (
            <User size={22} color={color} strokeWidth={2} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 10,
    maxWidth: "120%",
    marginHorizontal: -5,
    textAlign: "center",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginRight: SPACING.md,
  },
  notificationButton: {
    padding: 4,
  },
  languageToggle: {
    backgroundColor: COLORS.surfaceAlt,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: 6,
  },
  languageToggleText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.inkMuted,
  },
  signOutButton: {
    paddingHorizontal: 12,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  signOutButtonText: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.primary,
  },
});
