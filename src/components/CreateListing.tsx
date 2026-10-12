import React, { useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Animated,
  Platform,
  Image,
  Alert,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";
import { processImageForUpload, uploadImageToStorage } from "../utils/images";
import {
  createPropertyPhotoSubmission,
  savePropertyPhotos,
  requireSavedPropertyId,
  requirePropertyPhotoContext,
} from "../services/propertyPhotoSubmission";
import type { PropertyPhotoSubmission } from "../services/propertyPhotoSubmission";
import type { Property, PropertyInsert } from "../types/database";
import {
  PROPERTY_TYPES,
  DEFAULT_PROPERTY_TYPE,
} from "../constants/propertyOptions";
import {
  COLORS,
  SPACING,
  FONTS,
  TYPE,
  RADII,
  ELEVATION,
  NUMERIC,
} from "../theme/theme";
import { Camera, X } from "lucide-react-native";
import { Input, Button, Chip } from "../ui";

const MAX_CONTENT_WIDTH = 800;
const IS_WEB = Platform.OS === "web";

interface CreateListingProps {
  onClose: () => void;
  onSuccess: () => void;
  initialData?: Property;
}

const AMENITIES_OPTIONS = [
  "WiFi",
  "A/C",
  "Pool",
  "Parking",
  "Gym",
  "Pet Friendly",
  "Furnished",
  "Kitchen",
  "Ocean View",
  "Washer/Dryer",
];

export default function CreateListing({
  onClose,
  onSuccess,
  initialData,
}: CreateListingProps) {
  const { t } = useTranslation();
  const isEditMode = Boolean(initialData);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  // Form State
  const [formData, setFormData] = useState<Partial<PropertyInsert>>({
    address: initialData?.address ?? "",
    city: initialData?.city ?? "",
    property_type: initialData?.property_type ?? DEFAULT_PROPERTY_TYPE,
    bedrooms: initialData?.bedrooms ?? 1,
    bathrooms: initialData?.bathrooms ?? 1,
    monthly_rent_mxn: initialData?.monthly_rent_mxn ?? 0,
    description: initialData?.description ?? "",
    house_rules: initialData?.house_rules ?? "",
    amenities: initialData?.amenities ?? [],
    photos: [],
    status: initialData?.status ?? "active",
  });

  const [selectedImages, setSelectedImages] = useState<
    ImagePicker.ImagePickerAsset[]
  >([]);
  const [existingPhotos, setExistingPhotos] = useState<string[]>(
    initialData?.photos ?? [],
  );
  const photoSubmission = useRef<PropertyPhotoSubmission | null>(null);
  const submitting = useRef(false);
  const initialListing = useRef(
    initialData
      ? { id: initialData.id, landlord_id: initialData.landlord_id }
      : undefined,
  );
  const currentListing = useRef(initialData);
  currentListing.current = initialData;

  const transitionToStep = (newStep: number) => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      setStep(newStep);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
    });
  };

  const pickImages = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: 10,
      quality: 0.8,
    });

    if (!result.canceled) {
      if (!isEditMode && result.assets.length < 5) {
        Alert.alert(
          t("listing.photos.tooFewSelectedTitle"),
          t("listing.photos.tooFewSelectedMessage"),
        );
        return;
      }
      setSelectedImages(result.assets);
    }
  };

  const generateUUID = () => {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
      /[xy]/g,
      function (c) {
        const r = (Math.random() * 16) | 0;
        const v = c === "x" ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      },
    );
  };

  const removeExistingPhoto = (url: string) => {
    setExistingPhotos((prev) => prev.filter((p) => p !== url));
  };

  const handleSubmit = async () => {
    if (submitting.current) return;
    const totalPhotos = existingPhotos.length + selectedImages.length;
    if (!isEditMode && selectedImages.length < 5) {
      Alert.alert(
        t("common.alerts.required"),
        t("listing.photos.uploadRequiredMessage"),
      );
      return;
    }
    if (isEditMode && totalPhotos < 1) {
      Alert.alert(
        t("common.alerts.required"),
        t("listing.photos.keepOneMessage"),
      );
      return;
    }

    submitting.current = true;
    try {
      setLoading(true);

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("User not found");

      if (!photoSubmission.current) {
        photoSubmission.current = createPropertyPhotoSubmission({
          propertyId: initialListing.current?.id ?? generateUUID(),
          landlordId: initialListing.current?.landlord_id ?? user.id,
          actorId: user.id,
          propertyExists: Boolean(initialListing.current),
        });
      }
      const submission = photoSubmission.current;
      requirePropertyPhotoContext(submission, user.id, currentListing.current);
      const requireCurrentContext = async () => {
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser();
        if (!currentUser) throw new Error("Listing session changed");
        requirePropertyPhotoContext(
          submission,
          currentUser.id,
          currentListing.current,
        );
      };
      const listingFields = {
        address: formData.address || "",
        city: formData.city || "",
        property_type: formData.property_type || DEFAULT_PROPERTY_TYPE,
        bedrooms: formData.bedrooms || 1,
        bathrooms: formData.bathrooms || 1,
        monthly_rent_mxn: formData.monthly_rent_mxn || 0,
        description: formData.description || null,
        house_rules: formData.house_rules || null,
        amenities: formData.amenities || [],
      };
      await savePropertyPhotos(
        submission,
        {
          actorId: user.id,
          selectedImageUris: selectedImages.map((asset) => asset.uri),
          existingPhotoUrls: existingPhotos,
        },
        {
          generateUUID,
          async createProperty(property) {
            await requireCurrentContext();
            const { data, error } = await supabase
              .from("properties")
              .insert({ ...listingFields, ...property } as any)
              .select("id")
              .single();
            if (error) throw error;
            requireSavedPropertyId(data, submission.propertyId);
          },
          async uploadPhoto(uri, path) {
            const processed = await processImageForUpload(uri);
            await requireCurrentContext();
            const result = await uploadImageToStorage(
              processed,
              "property-photos",
              path,
              { upsert: false },
            );
            if (!result.success || !result.publicUrl)
              throw new Error(result.error || "Upload failed");
            return result.publicUrl;
          },
          async saveProperty(photos) {
            await requireCurrentContext();
            const { data, error } = await supabase
              .from("properties")
              .update({
                ...listingFields,
                photos,
                ...(submission.mode === "create" ? { status: "active" } : {}),
              } as any)
              .eq("id", submission.propertyId)
              .select("id")
              .single();
            if (error) throw error;
            requireSavedPropertyId(data, submission.propertyId);
          },
        },
      );
      await requireCurrentContext();

      Alert.alert(
        t("common.alerts.success"),
        isEditMode
          ? t("listing.alerts.updatedMessage")
          : t("listing.alerts.createdMessage"),
      );

      onSuccess();
    } catch (error: any) {
      console.error("Submit error:", error);
      Alert.alert(
        t("common.alerts.error"),
        isEditMode
          ? t("listing.alerts.updateFailed")
          : t("listing.alerts.createFailed"),
      );
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const toggleAmenity = (amenity: string) => {
    const current = formData.amenities || [];
    if (current.includes(amenity)) {
      setFormData({
        ...formData,
        amenities: current.filter((a) => a !== amenity),
      });
    } else {
      setFormData({ ...formData, amenities: [...current, amenity] });
    }
  };

  const renderStep1 = () => (
    <View style={styles.stepContainer}>
      <Text style={styles.sectionTitle}>{t("listing.create.step1Title")}</Text>

      <Input
        label={t("listing.create.addressLabel")}
        placeholder={t("listing.create.addressPlaceholder")}
        value={formData.address}
        onChangeText={(v) => setFormData({ ...formData, address: v })}
      />

      <Input
        label={t("listing.create.cityLabel")}
        placeholder={t("listing.create.cityPlaceholder")}
        value={formData.city}
        onChangeText={(v) => setFormData({ ...formData, city: v })}
      />

      {/* Property type — canonical slug stays the value; label via i18n (PROPERTY_TYPES) */}
      <Text style={styles.fieldLabel}>
        {t("listing.create.propertyTypeLabel")}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {PROPERTY_TYPES.map((option) => (
          <Chip
            key={option.value}
            label={t(option.labelKey)}
            selected={formData.property_type === option.value}
            onPress={() =>
              setFormData({ ...formData, property_type: option.value })
            }
          />
        ))}
      </ScrollView>

      <View style={styles.fieldRow}>
        <Input
          containerStyle={styles.halfLeft}
          label={t("listing.create.bedroomsLabel")}
          keyboardType="numeric"
          value={formData.bedrooms?.toString()}
          onChangeText={(v) =>
            setFormData({ ...formData, bedrooms: parseInt(v) || 0 })
          }
          style={styles.numericField}
        />
        <Input
          containerStyle={styles.halfRight}
          label={t("listing.create.bathroomsLabel")}
          keyboardType="numeric"
          value={formData.bathrooms?.toString()}
          onChangeText={(v) =>
            setFormData({ ...formData, bathrooms: parseFloat(v) || 0 })
          }
          style={styles.numericField}
        />
      </View>

      <Input
        label={t("listing.create.monthlyRentLabel")}
        keyboardType="numeric"
        placeholder="$0.00"
        value={formData.monthly_rent_mxn?.toString()}
        onChangeText={(v) =>
          setFormData({ ...formData, monthly_rent_mxn: parseFloat(v) || 0 })
        }
        style={styles.priceField}
      />

      <Button
        label={t("listing.create.nextDescriptionButton")}
        onPress={() => transitionToStep(2)}
        style={styles.stepButton}
      />
    </View>
  );

  const renderStep2 = () => (
    <View style={styles.stepContainer}>
      <Text style={styles.sectionTitle}>{t("listing.create.step2Title")}</Text>

      <Input
        label={t("listing.create.descriptionLabel")}
        multiline
        placeholder={t("listing.create.descriptionPlaceholder")}
        value={formData.description || ""}
        onChangeText={(v) => setFormData({ ...formData, description: v })}
        style={styles.textArea}
      />

      <Input
        label={t("listing.create.houseRulesLabel")}
        multiline
        placeholder={t("listing.create.houseRulesPlaceholder")}
        value={formData.house_rules || ""}
        onChangeText={(v) => setFormData({ ...formData, house_rules: v })}
        style={styles.textArea}
      />

      {/* Amenities — taxonomy intentionally unchanged (decoupling deferred) */}
      <Text style={styles.fieldLabel}>
        {t("listing.create.amenitiesLabel")}
      </Text>
      <View style={styles.amenitiesGrid}>
        {AMENITIES_OPTIONS.map((a) => (
          <Chip
            key={a}
            label={a}
            selected={formData.amenities?.includes(a)}
            onPress={() => toggleAmenity(a)}
          />
        ))}
      </View>

      <View style={styles.buttonRow}>
        <View style={styles.backSlot}>
          <Button
            variant="secondary"
            label={t("listing.create.backButton")}
            onPress={() => transitionToStep(1)}
          />
        </View>
        <View style={styles.nextSlot}>
          <Button
            label={t("listing.create.nextPhotosButton")}
            onPress={() => transitionToStep(3)}
          />
        </View>
      </View>
    </View>
  );

  const renderStep3 = () => {
    const totalPhotos = existingPhotos.length + selectedImages.length;
    return (
      <View style={styles.stepContainer}>
        <Text style={styles.sectionTitle}>
          {t("listing.create.step3Title")}
        </Text>
        <Text style={styles.instructionalText}>
          {isEditMode
            ? t("listing.create.photosTotal", { count: totalPhotos })
            : t("listing.create.photosInstruction")}
        </Text>

        {existingPhotos.length > 0 && (
          <>
            <Text style={[styles.fieldLabel, { marginTop: SPACING.sm }]}>
              {t("listing.create.currentPhotosLabel")}
            </Text>
            <ScrollView
              horizontal
              style={styles.previewScroll}
              showsHorizontalScrollIndicator={false}
            >
              {existingPhotos.map((url, i) => (
                <View key={`existing-${i}`} style={styles.previewImageWrapper}>
                  <Image source={{ uri: url }} style={styles.previewImage} />
                  <TouchableOpacity
                    style={styles.removePhotoButton}
                    onPress={() => removeExistingPhoto(url)}
                  >
                    <X size={14} color={COLORS.white} strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          </>
        )}

        <TouchableOpacity style={styles.uploadBox} onPress={pickImages}>
          <Camera
            size={32}
            color={COLORS.inkMuted}
            strokeWidth={2}
            style={{ marginBottom: SPACING.sm }}
          />
          <Text style={styles.uploadText}>
            {selectedImages.length > 0
              ? t("listing.create.photosSelected", {
                  count: selectedImages.length,
                })
              : isEditMode
                ? t("listing.create.addMorePhotos")
                : t("listing.create.selectPhotos")}
          </Text>
        </TouchableOpacity>

        {selectedImages.length > 0 && (
          <ScrollView
            horizontal
            style={styles.previewScroll}
            showsHorizontalScrollIndicator={false}
          >
            {selectedImages.map((img, i) => (
              <Image
                key={`new-${i}`}
                source={{ uri: img.uri }}
                style={styles.previewImage}
              />
            ))}
          </ScrollView>
        )}

        {loading ? (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>
              {isEditMode
                ? t("listing.create.savingChanges")
                : t("listing.create.uploadingListing")}
            </Text>
          </View>
        ) : (
          <View style={styles.buttonRow}>
            <View style={styles.backSlot}>
              <Button
                variant="secondary"
                label={t("listing.create.backButton")}
                onPress={() => transitionToStep(2)}
              />
            </View>
            <View style={styles.nextSlot}>
              <Button
                label={
                  isEditMode
                    ? t("listing.create.saveChangesButton")
                    : t("listing.create.publishButton")
                }
                onPress={handleSubmit}
              />
            </View>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={[styles.overlay, IS_WEB && styles.overlayWeb]}>
      <View style={styles.modalContainer}>
        <View style={styles.header}>
          <Text style={styles.title}>
            {isEditMode
              ? t("listing.create.editTitle")
              : t("listing.create.createTitle")}
          </Text>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <X size={16} color={COLORS.inkMuted} strokeWidth={2} />
          </TouchableOpacity>
        </View>

        <View style={styles.progressBar}>
          <View
            style={[styles.progressFill, { width: `${(step / 3) * 100}%` }]}
          />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [
                {
                  scale: fadeAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.98, 1],
                  }),
                },
              ],
            }}
          >
            {step === 1 && renderStep1()}
            {step === 2 && renderStep2()}
            {step === 3 && renderStep3()}
          </Animated.View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1000,
  },
  overlayWeb: {
    backgroundColor: "rgba(0,0,0,0.7)",
    padding: SPACING.md,
  },
  modalContainer: {
    width: "100%",
    maxWidth: 600,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.xl,
    height: Platform.OS === "web" ? "90%" : "100%",
    overflow: "hidden",
    ...ELEVATION.e3,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: {
    ...TYPE.h2,
    color: COLORS.inkStrong,
    flex: 1,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surfaceAlt,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: SPACING.sm,
  },
  progressBar: {
    height: 4,
    backgroundColor: COLORS.surfaceAlt,
    width: "100%",
  },
  progressFill: {
    height: "100%",
    backgroundColor: COLORS.primary,
  },
  scrollContent: {
    padding: SPACING.lg,
  },
  stepContainer: {
    width: "100%",
  },
  sectionTitle: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    marginBottom: SPACING.md,
  },
  fieldLabel: {
    ...TYPE.label,
    color: COLORS.ink,
    marginBottom: SPACING.xs,
    marginTop: SPACING.md,
  },
  instructionalText: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
    marginBottom: SPACING.sm,
  },
  chipRow: {
    flexDirection: "row",
    gap: SPACING.sm,
    paddingVertical: 4,
  },
  fieldRow: {
    flexDirection: "row",
  },
  halfLeft: { flex: 1, marginRight: SPACING.sm },
  halfRight: { flex: 1 },
  numericField: {
    ...NUMERIC,
  },
  priceField: {
    ...NUMERIC,
    fontFamily: FONTS.bold,
    fontSize: 24,
    color: COLORS.primary,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: "top",
  },
  stepButton: {
    marginTop: SPACING.xl,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: SPACING.xl,
  },
  backSlot: { flex: 1 },
  nextSlot: { flex: 2 },
  amenitiesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: SPACING.sm,
  },
  uploadBox: {
    width: "100%",
    height: 120,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADII.md,
    borderStyle: "dashed",
    borderWidth: 2,
    borderColor: COLORS.inkMuted,
    justifyContent: "center",
    alignItems: "center",
    marginTop: SPACING.sm,
  },
  uploadText: {
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
  },
  previewScroll: {
    marginTop: SPACING.md,
    height: 100,
  },
  previewImageWrapper: {
    position: "relative",
    marginRight: 12,
  },
  previewImage: {
    width: 100,
    height: 100,
    borderRadius: RADII.md,
    marginRight: 0,
  },
  removePhotoButton: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
  loadingOverlay: {
    alignItems: "center",
    marginTop: SPACING.xl,
  },
  loadingText: {
    marginTop: 12,
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
  },
});
