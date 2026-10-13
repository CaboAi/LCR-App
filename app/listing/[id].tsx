import { View, Text, ActivityIndicator, StyleSheet } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import PropertyDetail from "../../src/components/PropertyDetail";
import { supabase } from "../../src/lib/supabase";
import { COLORS, TYPE } from "../../src/theme/theme";

export default function ListingDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [property, setProperty] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    supabase
      .from("properties")
      .select("*")
      .eq("id", id)
      .single()
      .then(({ data, error }) => {
        if (error) console.error("Error fetching property:", error);
        setProperty(data);
        setLoading(false);
      });
  }, [id]);

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ title: t("listing.detail.screenTitle") }} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </>
    );
  }

  if (!property) {
    return (
      <>
        <Stack.Screen options={{ title: t("listing.detail.notFoundTitle") }} />
        <View style={styles.center}>
          <Text style={styles.notFoundText}>
            {t("listing.detail.notFoundMessage")}
          </Text>
        </View>
      </>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: property.title || t("listing.detail.screenTitle"),
          headerShown: false,
        }}
      />
      <PropertyDetail property={property} onClose={() => router.back()} />
    </>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.page,
  },
  notFoundText: {
    ...TYPE.body,
    color: COLORS.inkStrong,
  },
});
