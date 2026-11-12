import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  Image,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { LinearGradient } from "expo-linear-gradient";
import SignatureCanvas from "react-signature-canvas";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  Easing,
} from "react-native-reanimated";
import { useSession } from "../../src/providers/SessionProvider";
import { supabase } from "../../src/lib/supabase";
import {
  getLeaseTemplate,
  resolveLeaseLocale,
} from "../../src/templates/leaseTemplate";
import {
  generateLeasePdf,
  uploadSignature,
  uploadLeasePdf,
  finalizeLease,
  loadLeaseSignature,
} from "../../src/services/leaseDocumentService";
import { createLeaseDocumentVersion } from "../../src/services/leaseDocumentUploads";
import { parseLeaseContractSnapshot } from "../../src/services/leaseSnapshot";
import type { LeaseDocumentVersion } from "../../src/services/leaseDocumentUploads";
import {
  canSignLeaseSignature,
  leaseSignatureConsentContext,
  LEASE_SIGNATURE_CONSENT_VERSION,
} from "../../src/services/leaseFinalization";
import type { LeaseSignatureConsent } from "../../src/services/leaseFinalization";
import { formatPrice } from "../../src/utils/currency";
import { PenLine, X, Check } from "lucide-react-native";
import { COLORS, SPACING, FONTS, TYPE, NUMERIC } from "../../src/theme/theme";
import { Button, Card } from "../../src/ui";
import type { LeaseTemplateData } from "../../src/templates/leaseTemplate";

type Phase = "preview" | "signing" | "processing";
type PreparedSignature = {
  version: LeaseDocumentVersion;
  consent: LeaseSignatureConsent;
  signatureBase64: string;
  pdfBlob: Blob;
  signatureUploaded: boolean;
  pdfUploaded: boolean;
};

// Document-signing aesthetic constants — intentional "legal document" theme,
// kept distinct from the app's terracotta tokens.
const INK_BLUE = "#000080";
const PARCHMENT = "#F5F0E8";
const PARCHMENT_DARK = "#E8E0D0";
const SEAL_RED = "#8B0000";

// Dimensions are now read reactively inside components via useWindowDimensions()

const DEMO_LEASE_DATA = {
  id: "demo-lease-1",
  property_id: "demo-prop-1",
  renter_id: "demo-renter",
  start_date: new Date().toISOString().split("T")[0],
  end_date: new Date(Date.now() + 365 * 86400000).toISOString().split("T")[0],
  status: "sent_for_signature",
  monthly_rent: 25000,
};

function ProcessingScreen({ text }: { text: string }) {
  const penX = useSharedValue(0);
  const penRotate = useSharedValue(-15);
  const dotOpacity1 = useSharedValue(0);
  const dotOpacity2 = useSharedValue(0);
  const dotOpacity3 = useSharedValue(0);

  useEffect(() => {
    penX.value = withRepeat(
      withSequence(
        withTiming(60, {
          duration: 1200,
          easing: Easing.bezier(0.4, 0, 0.6, 1),
        }),
        withTiming(0, {
          duration: 1200,
          easing: Easing.bezier(0.4, 0, 0.6, 1),
        }),
      ),
      -1,
      false,
    );
    penRotate.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1200 }),
        withTiming(-15, { duration: 1200 }),
      ),
      -1,
      false,
    );
    dotOpacity1.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 400 }),
        withTiming(0.3, { duration: 400 }),
      ),
      -1,
      true,
    );
    dotOpacity2.value = withRepeat(
      withSequence(
        withTiming(0.3, { duration: 200 }),
        withTiming(1, { duration: 400 }),
        withTiming(0.3, { duration: 400 }),
      ),
      -1,
      true,
    );
    dotOpacity3.value = withRepeat(
      withSequence(
        withTiming(0.3, { duration: 400 }),
        withTiming(0.3, { duration: 200 }),
        withTiming(1, { duration: 400 }),
      ),
      -1,
      true,
    );
  }, []);

  const penStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: penX.value },
      { rotate: `${penRotate.value}deg` },
    ],
  }));

  const dot1 = useAnimatedStyle(() => ({ opacity: dotOpacity1.value }));
  const dot2 = useAnimatedStyle(() => ({ opacity: dotOpacity2.value }));
  const dot3 = useAnimatedStyle(() => ({ opacity: dotOpacity3.value }));

  return (
    <View style={styles.processingContainer}>
      <Card elevation="e3" style={styles.processingCard}>
        <Animated.View style={[styles.processingPen, penStyle]}>
          <PenLine size={40} color={COLORS.primary} strokeWidth={2} />
        </Animated.View>
        <View style={styles.processingLine} />
        <Text style={styles.processingText}>{text}</Text>
        <View style={styles.processingDots}>
          <Animated.View style={[styles.dot, dot1]} />
          <Animated.View style={[styles.dot, dot2]} />
          <Animated.View style={[styles.dot, dot3]} />
        </View>
      </Card>
    </View>
  );
}

function SigningPhase({
  sigCanvasRef,
  renterName,
  preparedSignature,
  onCancel,
  onClear,
  onDone,
}: {
  sigCanvasRef: React.RefObject<SignatureCanvas | null>;
  renterName: string;
  preparedSignature: string;
  onCancel: () => void;
  onClear: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 16);
  const [canvasSize, setCanvasSize] = useState({ width: 400, height: 300 });

  const handleCanvasLayout = useCallback(
    (e: { nativeEvent: { layout: { width: number; height: number } } }) => {
      const { width, height } = e.nativeEvent.layout;
      if (width > 0 && height > 0) {
        setCanvasSize({ width: Math.floor(width), height: Math.floor(height) });
      }
    },
    [],
  );

  return (
    <SafeAreaView style={styles.sigContainer} edges={["top", "left", "right"]}>
      {/* Top bar: Cancel (X) + Title */}
      <View style={styles.sigHeader}>
        <TouchableOpacity
          onPress={onCancel}
          style={styles.sigCancelBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <X size={18} color={COLORS.white} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={styles.sigTitle}>{t("lease.sign.signatureTitle")}</Text>
        <View style={{ width: 32 }} />
      </View>

      {/* Parchment signature area — flex: 1 fills available space */}
      <View style={styles.parchmentFrame}>
        <Text style={styles.parchmentLabel}>
          {t("lease.sign.signatureStatement", { name: renterName })}
        </Text>

        <View style={styles.parchmentRule} />

        {/* Canvas container: parchment background, touch-action: none */}
        <View style={styles.sigCanvasOuter} onLayout={handleCanvasLayout}>
          {preparedSignature ? (
            <Image
              source={{ uri: preparedSignature }}
              resizeMode="contain"
              style={{ width: "100%", height: "100%" }}
              accessibilityLabel={t("lease.sign.preparedSignatureLabel")}
            />
          ) : (
            <SignatureCanvas
              key={`${canvasSize.width}x${canvasSize.height}`}
              ref={sigCanvasRef}
              penColor={INK_BLUE}
              minWidth={1.5}
              maxWidth={3.5}
              velocityFilterWeight={0.7}
              canvasProps={{
                width: canvasSize.width,
                height: canvasSize.height,
                style: {
                  backgroundColor: "transparent",
                  touchAction: "none",
                  width: "100%",
                  height: "100%",
                },
              }}
            />
          )}
        </View>

        <View style={styles.signatureXRow}>
          <Text style={styles.signatureX}>X</Text>
          <View style={styles.signatureBaseline} />
        </View>
      </View>

      {/* Ink color indicator */}
      <View style={styles.inkIndicator}>
        <View style={[styles.inkDot, { backgroundColor: INK_BLUE }]} />
        <Text style={styles.inkLabel}>{t("lease.sign.inkBlue")}</Text>
      </View>

      {/* Sticky bottom control bar */}
      <View style={[styles.sigBottomBar, { paddingBottom: bottomPad }]}>
        <View style={styles.sigClearSlot}>
          <Button
            variant="secondary"
            label={t("lease.sign.clearButton")}
            onPress={onClear}
          />
        </View>
        <View style={styles.sigDoneSlot}>
          <Button
            label={t(
              preparedSignature
                ? "lease.sign.retryButton"
                : "lease.sign.completeButton",
            )}
            onPress={onDone}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const FLOATING_BAR_HEIGHT = 120;

function PreviewPhase({
  property,
  lease,
  previewHtml,
  agreed,
  onToggleAgreed,
  onSign,
  onBack,
}: {
  property: any;
  lease: any;
  previewHtml: string;
  agreed: boolean;
  onToggleAgreed: () => void;
  onSign: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 16);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: FLOATING_BAR_HEIGHT + bottomPad + 20 },
        ]}
      >
        {/* Back button */}
        <Button
          variant="secondary"
          size="sm"
          fullWidth={false}
          label={t("lease.sign.backButton")}
          onPress={onBack}
          style={styles.backButton}
        />

        {/* Document header */}
        <View style={styles.docHeader}>
          <View style={styles.sealBadge}>
            <Text style={styles.sealText}>LCR</Text>
          </View>
          <View style={styles.docHeaderText}>
            <Text style={styles.title}>{t("lease.sign.agreementTitle")}</Text>
            <Text style={styles.subtitle}>
              {property?.address}, {property?.city}
            </Text>
          </View>
        </View>

        {/* Quick terms summary */}
        <Card padded style={styles.termsSummary}>
          <View style={styles.termItem}>
            <Text style={styles.termLabel}>{t("lease.sign.rentLabel")}</Text>
            <Text style={styles.termValue}>
              {formatPrice(lease?.monthly_rent || 0)}
            </Text>
          </View>
          <View style={styles.termDivider} />
          <View style={styles.termItem}>
            <Text style={styles.termLabel}>{t("lease.sign.termLabel")}</Text>
            <Text style={styles.termValue}>
              {t("lease.sign.termMonthsAbbrev", {
                count: lease
                  ? Math.round(
                      (new Date(lease.end_date).getTime() -
                        new Date(lease.start_date).getTime()) /
                        (30.44 * 86400000),
                    )
                  : 12,
              })}
            </Text>
          </View>
        </Card>

        {/* Lease document preview */}
        <Card padded={false} elevation="e2" style={styles.leasePreviewCard}>
          <View style={styles.previewHeader}>
            <Text style={styles.previewHeaderText}>
              {t("lease.sign.fullAgreementHeader")}
            </Text>
            <View style={styles.previewHeaderLine} />
          </View>
          {Platform.OS === "web" ? (
            <div
              style={{
                fontSize: "12px",
                lineHeight: "1.6",
                maxHeight: 450,
                overflowY: "auto" as any,
                padding: "20px 24px",
                fontFamily: "Georgia, serif",
              }}
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          ) : (
            <Text style={styles.leasePreviewFallback}>
              {t("lease.sign.previewWebOnly")}
            </Text>
          )}
        </Card>

        {/* Agreement checkbox — stays inline so user scrolls to it */}
        <TouchableOpacity
          style={styles.checkboxRow}
          onPress={onToggleAgreed}
          activeOpacity={0.7}
        >
          <View style={[styles.checkbox, agreed && styles.checkboxChecked]}>
            {agreed && <Check size={16} color={COLORS.white} strokeWidth={2} />}
          </View>
          <Text style={styles.checkboxLabel}>
            {t("lease.sign.agreeCheckboxLabel")}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Floating Sign button with gradient fade */}
      <View style={[styles.floatingBar, { paddingBottom: bottomPad }]}>
        <LinearGradient
          colors={[
            "rgba(250,248,245,0)",
            "rgba(250,248,245,0.95)",
            COLORS.page,
          ]}
          style={styles.floatingBarGradient}
          pointerEvents="none"
        />
        <View style={styles.floatingBarContent}>
          <Button
            label={t("lease.sign.signButton")}
            icon={<PenLine size={20} color={COLORS.white} strokeWidth={2} />}
            onPress={onSign}
            disabled={!agreed}
          />
          <Text style={styles.legalNote}>{t("lease.sign.legalNote")}</Text>
        </View>
      </View>
    </View>
  );
}

export default function SignLeaseScreen() {
  const { t, i18n } = useTranslation();
  const { leaseId } = useLocalSearchParams<{ leaseId: string }>();
  const { session, isDemo } = useSession();
  const router = useRouter();
  const sigCanvasRef = useRef<SignatureCanvas>(null);
  const signingInProgress = useRef(false);
  const preparedSignature = useRef<PreparedSignature | null>(null);
  const consentEpoch = useRef(0);

  const [phase, setPhase] = useState<Phase>("preview");
  const [lease, setLease] = useState<any>(null);
  const [property, setProperty] = useState<any>(null);
  const [landlordName, setLandlordName] = useState("");
  const [renterName, setRenterName] = useState("");
  const [loading, setLoading] = useState(true);
  const [acceptedContext, setAcceptedContext] = useState<string | null>(null);
  const [retrySignature, setRetrySignature] = useState("");
  const [renterSignature, setRenterSignature] = useState("");
  const isLandlordSigner =
    !isDemo &&
    property?.landlord_id === session?.user.id &&
    lease?.renter_id !== session?.user.id;
  const leaseLanguage = resolveLeaseLocale(
    isLandlordSigner ? lease?.signature_language : i18n.language,
  );
  const canSign = isDemo || canSignLeaseSignature(lease, session?.user ?? null);
  const [processingText, setProcessingText] = useState(
    t("lease.sign.preparingLease"),
  );

  const previewHtml = useMemo(() => {
    if (!lease || !property) return "";
    const months = Math.round(
      (new Date(lease.end_date).getTime() -
        new Date(lease.start_date).getTime()) /
        (30.44 * 86400000),
    );
    return getLeaseTemplate(leaseLanguage, {
      landlordName,
      renterName,
      propertyAddress: property.address || "",
      propertyCity: property.city || "",
      monthlyRent: lease.monthly_rent || 0,
      startDate: lease.start_date,
      endDate: lease.end_date,
      leaseMonths: months,
      signatureBase64: renterSignature,
      signedDate: lease.signed_at || new Date().toISOString(),
    });
  }, [
    lease,
    property,
    landlordName,
    renterName,
    leaseLanguage,
    renterSignature,
  ]);
  const signingContext = leaseSignatureConsentContext({
    leaseId: lease?.id || "",
    actorId: isDemo ? "demo-renter" : session?.user?.id || "",
    language: leaseLanguage,
    previewHtml,
  });
  const currentContext = useRef(signingContext);
  currentContext.current = signingContext;
  const agreed = Boolean(previewHtml && acceptedContext === signingContext);

  const fetchLeaseData = useCallback(async () => {
    setLoading(true);
    try {
      if (isDemo) {
        setLease(DEMO_LEASE_DATA);
        setProperty({ address: "123 Calle Marina", city: "Cabo San Lucas" });
        setLandlordName("Carlos Rodriguez");
        setRenterName("Demo User");
        setLoading(false);
        return;
      }

      const { data: leaseData, error } = await supabase
        .from("leases")
        .select(
          `
          *,
          properties:property_id(id, address, city, landlord_id)
        `,
        )
        .eq("id", leaseId)
        .single();

      if (error || !leaseData) throw new Error("Lease not found");

      let loadedLandlordName = t("lease.sign.landlordFallback");
      let loadedRenterName = t("lease.sign.tenantFallback");
      if (leaseData.properties?.landlord_id) {
        const { data: ll } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", leaseData.properties.landlord_id)
          .single();
        loadedLandlordName = ll?.full_name || loadedLandlordName;
      }

      if (leaseData.renter_id) {
        const { data: renter } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", leaseData.renter_id)
          .single();
        loadedRenterName = renter?.full_name || loadedRenterName;
      }
      if (leaseData.status === "signed" && leaseData.signature_url) {
        setRenterSignature(
          await loadLeaseSignature(leaseData.id, leaseData.signature_url),
        );
      }
      // Publish a complete document snapshot after both party lookups finish.
      const snapshot = parseLeaseContractSnapshot(leaseData.contract_snapshot);
      setLandlordName(snapshot?.landlordName ?? loadedLandlordName);
      setRenterName(snapshot?.renterName ?? loadedRenterName);
      setProperty({
        ...leaseData.properties,
        address: snapshot?.propertyAddress ?? leaseData.properties?.address,
        city: snapshot?.propertyCity ?? leaseData.properties?.city,
      });
      setLease(leaseData);
    } catch (err: any) {
      console.error("Error fetching lease:", err);
      Alert.alert(t("common.alerts.error"), t("lease.sign.loadFailed"));
      router.back();
    } finally {
      setLoading(false);
    }
  }, [leaseId, isDemo, session]);

  useEffect(() => {
    fetchLeaseData();
  }, [fetchLeaseData]);

  useEffect(() => {
    consentEpoch.current += 1;
    setAcceptedContext(null);
    preparedSignature.current = null;
    setRetrySignature("");
    setPhase("preview");
  }, [signingContext, lease, session?.user?.is_anonymous, isDemo]);

  const handleSign = () => {
    if (!canSign) return;
    if (!agreed) {
      Alert.alert(
        t("lease.sign.agreementRequiredTitle"),
        t("lease.sign.agreementRequiredMessage"),
      );
      return;
    }
    setPhase("signing");
  };

  const handleClearSignature = () => {
    preparedSignature.current = null;
    setRetrySignature("");
    sigCanvasRef.current?.clear();
  };

  const handleDoneSignature = async () => {
    if (signingInProgress.current) return;
    if (!canSign || !agreed) {
      if (Platform.OS === "web")
        window.alert(t("lease.sign.signingUnavailable"));
      else
        Alert.alert(
          t("common.alerts.error"),
          t("lease.sign.signingUnavailable"),
        );
      setPhase("preview");
      return;
    }
    if (
      !preparedSignature.current &&
      (!sigCanvasRef.current || sigCanvasRef.current.isEmpty())
    ) {
      Alert.alert(
        t("lease.sign.signatureRequiredTitle"),
        t("lease.sign.signatureRequiredMessage"),
      );
      return;
    }

    signingInProgress.current = true;
    setPhase("processing");
    const attemptEpoch = consentEpoch.current;
    const attemptContext = signingContext;
    const assertCurrentConsent = () => {
      if (
        consentEpoch.current !== attemptEpoch ||
        currentContext.current !== attemptContext
      )
        throw new Error("Signing consent changed");
    };

    try {
      const signatureBase64 =
        preparedSignature.current?.signatureBase64 ||
        sigCanvasRef.current!.getTrimmedCanvas().toDataURL("image/png");
      const months = Math.round(
        (new Date(lease.end_date).getTime() -
          new Date(lease.start_date).getTime()) /
          (30.44 * 86400000),
      );

      const templateData: LeaseTemplateData = {
        landlordName,
        renterName,
        propertyAddress: property.address || "",
        propertyCity: property.city || "",
        monthlyRent: lease.monthly_rent || 0,
        startDate: lease.start_date,
        endDate: lease.end_date,
        leaseMonths: months,
        signatureBase64: isLandlordSigner ? renterSignature : signatureBase64,
        signedDate: isLandlordSigner
          ? lease.signed_at
          : new Date().toISOString(),
        landlordSignatureBase64: isLandlordSigner ? signatureBase64 : "",
        landlordSignedDate: isLandlordSigner
          ? new Date().toISOString()
          : undefined,
      };

      if (isDemo) {
        setProcessingText(t("lease.sign.generatingPdf"));
        await new Promise((r) => setTimeout(r, 800));
        setProcessingText(t("lease.sign.uploadingDocuments"));
        await new Promise((r) => setTimeout(r, 700));
        setProcessingText(t("lease.sign.finalizingLease"));
        await new Promise((r) => setTimeout(r, 500));
        router.replace("/(tabs)/leases");
        return;
      }

      setProcessingText(t("lease.sign.generatingDocument"));
      let prepared = preparedSignature.current;
      if (!prepared) {
        const version = createLeaseDocumentVersion(lease.id, () =>
          globalThis.crypto.randomUUID(),
        );
        const pdfBlob = await generateLeasePdf(templateData, leaseLanguage);
        assertCurrentConsent();
        prepared = {
          version,
          consent: Object.freeze({
            version: LEASE_SIGNATURE_CONSENT_VERSION,
            language: leaseLanguage,
            accepted: true,
          }),
          signatureBase64,
          pdfBlob,
          signatureUploaded: false,
          pdfUploaded: false,
        };
        preparedSignature.current = prepared;
        setRetrySignature(signatureBase64);
      }

      assertCurrentConsent();
      if (!prepared.signatureUploaded) {
        setProcessingText(t("lease.sign.uploadingSignature"));
        await uploadSignature(prepared.version, prepared.signatureBase64);
        prepared.signatureUploaded = true;
      }

      assertCurrentConsent();
      if (!prepared.pdfUploaded) {
        setProcessingText(t("lease.sign.uploadingLeaseDocument"));
        await uploadLeasePdf(prepared.version, prepared.pdfBlob);
        prepared.pdfUploaded = true;
      }

      assertCurrentConsent();
      setProcessingText(t("lease.sign.finalizingLease"));
      await finalizeLease(prepared.version, prepared.consent);

      router.replace("/(tabs)/leases");
    } catch {
      if (Platform.OS === "web") window.alert(t("lease.sign.processFailed"));
      else Alert.alert(t("common.alerts.error"), t("lease.sign.processFailed"));
      setPhase(consentEpoch.current === attemptEpoch ? "signing" : "preview");
    } finally {
      signingInProgress.current = false;
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!canSign) {
    return (
      <View style={styles.loadingContainer}>
        <Text>{t("lease.sign.signingUnavailable")}</Text>
        <Button
          label={t("lease.sign.backButton")}
          onPress={() => router.back()}
        />
      </View>
    );
  }

  if (phase === "processing") {
    return <ProcessingScreen text={processingText} />;
  }

  // Phase 2: Signature pad — full-screen landscape parchment
  if (phase === "signing") {
    return (
      <SigningPhase
        sigCanvasRef={sigCanvasRef}
        renterName={isLandlordSigner ? landlordName : renterName}
        preparedSignature={retrySignature}
        onCancel={() => router.back()}
        onClear={handleClearSignature}
        onDone={handleDoneSignature}
      />
    );
  }

  // Phase 1: Lease preview with document-style design
  return (
    <PreviewPhase
      property={property}
      lease={lease}
      previewHtml={previewHtml}
      agreed={agreed}
      onToggleAgreed={() => setAcceptedContext(agreed ? null : signingContext)}
      onSign={handleSign}
      onBack={() => router.back()}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.page,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.page,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingTop: Platform.OS === "web" ? 24 : 50,
    maxWidth: 680,
    alignSelf: "center",
    width: "100%",
  },
  backButton: {
    alignSelf: "flex-start",
    marginBottom: SPACING.lg,
  },
  // Document header with seal
  docHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACING.lg,
  },
  sealBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: SEAL_RED,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
    shadowColor: SEAL_RED,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 3,
  },
  sealText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: "#FFD700",
    letterSpacing: 2,
  },
  docHeaderText: {
    flex: 1,
  },
  title: {
    ...TYPE.h1,
    color: COLORS.inkStrong,
    marginBottom: 2,
  },
  subtitle: {
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
  },
  // Terms summary bar
  termsSummary: {
    flexDirection: "row",
    marginBottom: SPACING.lg,
    alignItems: "center",
  },
  termItem: {
    flex: 1,
    alignItems: "center",
  },
  termLabel: {
    ...TYPE.label,
    color: COLORS.inkMuted,
    marginBottom: 2,
    textAlign: "center",
  },
  termValue: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    ...NUMERIC,
  },
  termDivider: {
    width: 1,
    height: 30,
    backgroundColor: COLORS.border,
  },
  // Lease preview
  leasePreviewCard: {
    overflow: "hidden",
    marginBottom: SPACING.lg,
  },
  previewHeader: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 8,
  },
  previewHeaderText: {
    ...TYPE.label,
    color: COLORS.inkMuted,
    marginBottom: 8,
  },
  previewHeaderLine: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  leasePreviewFallback: {
    padding: SPACING.lg,
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
    textAlign: "center",
  },
  // Checkbox
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACING.xl,
    paddingHorizontal: 4,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.inkMuted,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  checkboxChecked: {
    backgroundColor: INK_BLUE,
    borderColor: INK_BLUE,
  },
  checkboxLabel: {
    flex: 1,
    ...TYPE.bodyMedium,
    color: COLORS.ink,
  },
  legalNote: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
    textAlign: "center",
    marginTop: SPACING.sm,
  },
  // Floating bottom bar
  floatingBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  floatingBarGradient: {
    position: "absolute",
    left: 0,
    right: 0,
    top: -32,
    height: 32,
  },
  floatingBarContent: {
    backgroundColor: COLORS.page,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    maxWidth: 680,
    alignSelf: "center",
    width: "100%",
  },
  // ── Signature pad (Phase 2) ──
  sigContainer: {
    flex: 1,
    backgroundColor: "#2C2C2E",
  },
  sigHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  sigCancelBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.15)",
    justifyContent: "center",
    alignItems: "center",
  },
  sigTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.white,
  },
  // Parchment frame — flex: 1 fills available space between header and bottom bar
  parchmentFrame: {
    flex: 1,
    backgroundColor: PARCHMENT,
    marginHorizontal: 16,
    borderRadius: 12,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 6,
  },
  parchmentRule: {
    height: 2,
    backgroundColor: PARCHMENT_DARK,
    marginVertical: 8,
  },
  parchmentLabel: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: "#666",
    fontStyle: "italic",
    textAlign: "center",
    marginBottom: 8,
  },
  // Canvas outer: parchment ruled-line background, canvas transparent on top
  sigCanvasOuter: {
    flex: 1,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: PARCHMENT,
    backgroundImage: `repeating-linear-gradient(0deg, transparent, transparent 31px, ${PARCHMENT_DARK} 31px, ${PARCHMENT_DARK} 32px)`,
    backgroundPosition: "0 24px",
  } as any,
  signatureXRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginTop: 8,
    paddingHorizontal: 4,
  },
  signatureX: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    color: "#999",
    marginRight: 8,
  },
  signatureBaseline: {
    flex: 1,
    height: 1,
    backgroundColor: "#CCC",
    marginBottom: 4,
  },
  // Ink indicator
  inkIndicator: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    gap: 6,
  },
  inkDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },
  inkLabel: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: "rgba(255,255,255,0.5)",
  },
  // Bottom control bar
  sigBottomBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 12,
  },
  sigClearSlot: { flex: 1 },
  sigDoneSlot: { flex: 2 },
  // ── Processing (Phase 3) ──
  processingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.page,
    padding: SPACING.xl,
  },
  processingCard: {
    alignItems: "center",
    paddingVertical: 40,
    paddingHorizontal: 50,
  },
  processingPen: {
    marginBottom: 8,
  },
  processingLine: {
    width: 120,
    height: 2,
    backgroundColor: INK_BLUE,
    borderRadius: 1,
    marginBottom: 20,
    opacity: 0.3,
  },
  processingText: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    textAlign: "center",
    marginBottom: 16,
  },
  processingDots: {
    flexDirection: "row",
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: INK_BLUE,
  },
});
