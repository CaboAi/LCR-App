import "react-native-url-polyfill/auto";
import "../src/safe-area.css";
import React, { useEffect, useState } from "react";
import {
  View,
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack, useRouter, useSegments } from "expo-router";
import {
  useFonts,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from "@expo-google-fonts/poppins";
import { SessionProvider, useSession } from "../src/providers/SessionProvider";
import { COLORS, SPACING, FONTS } from "../src/theme/theme";
import i18n from "../src/i18n";

function RootLayoutNav() {
  const { session, isLoading, hasConfig, enterDemo } = useSession();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    console.log("[Nav] guard check:", {
      isLoading,
      hasSession: !!session,
      segments,
    });
    if (isLoading) return;

    const inAuthGroup = segments[0] === "(auth)";

    if (!session && !inAuthGroup) {
      console.log("[Nav] → redirecting to sign-in");
      router.replace("/(auth)/sign-in");
    } else if (session && inAuthGroup) {
      console.log("[Nav] → redirecting to tabs");
      router.replace("/(tabs)");
    }
  }, [session, isLoading, segments]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!hasConfig && !session) {
    return (
      <View style={styles.configPrompt}>
        <Text style={styles.configTitle}>Configuration Required</Text>
        <Text style={styles.configText}>
          Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in
          Vercel Project Settings → Environment Variables.
        </Text>
        <TouchableOpacity
          style={styles.demoButton}
          onPress={() => enterDemo("renter")}
        >
          <Text style={styles.demoButtonText}>Try Demo Mode</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen
        name="create-listing"
        options={{ presentation: "modal", headerShown: false }}
      />
      <Stack.Screen
        name="edit-listing/[id]"
        options={{ presentation: "modal", headerShown: false }}
      />
      <Stack.Screen
        name="notifications"
        options={{ presentation: "modal", headerShown: false }}
      />
      <Stack.Screen name="listing/[id]" options={{ headerShown: false }} />
      <Stack.Screen
        name="sign/[leaseId]"
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen name="update-password" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    "Poppins-Regular": Poppins_400Regular,
    "Poppins-Medium": Poppins_500Medium,
    "Poppins-SemiBold": Poppins_600SemiBold,
    "Poppins-Bold": Poppins_700Bold,
  });

  // Resolve the persisted language BEFORE first paint (piggybacks on the existing
  // font-load spinner) so the UI never flashes the device locale before the saved choice.
  const [langReady, setLangReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem("app_language")
      .then((lang) => {
        if (lang && lang !== i18n.language) {
          return i18n.changeLanguage(lang);
        }
      })
      .finally(() => setLangReady(true));
  }, []);

  if (!fontsLoaded || !langReady) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <SessionProvider>
      <RootLayoutNav />
    </SessionProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.page,
  },
  configPrompt: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.xl,
    backgroundColor: COLORS.page,
  },
  configTitle: {
    fontSize: 20,
    fontFamily: FONTS.bold,
    color: COLORS.inkStrong,
    marginBottom: SPACING.sm,
    textAlign: "center",
  },
  configText: {
    fontSize: 14,
    fontFamily: FONTS.regular,
    color: COLORS.inkMuted,
    textAlign: "center",
    marginBottom: SPACING.xl,
  },
  demoButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: 16,
  },
  demoButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontFamily: FONTS.bold,
  },
});
