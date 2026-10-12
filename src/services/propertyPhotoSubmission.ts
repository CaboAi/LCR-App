type UserId = string & { readonly __brand: "UserId" };
type PropertyId = string & { readonly __brand: "PropertyId" };

export type PropertyPhotoSubmission = {
  readonly propertyId: PropertyId;
  readonly landlordId: UserId;
  readonly actorId: UserId;
  readonly mode: "create" | "edit";
  propertyExists: boolean;
  saving: boolean;
  readonly uploadedPhotos: Map<string, string>;
};

export type PropertyPhotoDependencies = {
  createProperty: (property: {
    id: string;
    landlord_id: string;
    status: "paused";
    photos: string[];
  }) => Promise<void>;
  uploadPhoto: (uri: string, path: string) => Promise<string>;
  saveProperty: (photos: string[]) => Promise<void>;
  generateUUID: () => string;
};

const CANONICAL_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function requireSavedPropertyId(row: unknown, propertyId: string): void {
  if (
    typeof row !== "object" ||
    row === null ||
    !("id" in row) ||
    row.id !== propertyId
  ) {
    throw new Error("Property write did not return the saved listing");
  }
}

export function requirePropertyPhotoContext(
  submission: PropertyPhotoSubmission,
  actorId: string,
  initialProperty?: { id: string; landlord_id: string },
): void {
  if (
    actorId !== submission.actorId ||
    (initialProperty ? "edit" : "create") !== submission.mode ||
    (initialProperty &&
      (initialProperty.id !== submission.propertyId ||
        initialProperty.landlord_id !== submission.landlordId))
  ) {
    throw new Error("Listing context changed");
  }
}

export function createPropertyPhotoSubmission(context: {
  propertyId: string;
  landlordId: string;
  actorId: string;
  propertyExists: boolean;
}): PropertyPhotoSubmission {
  if (
    ![context.propertyId, context.landlordId, context.actorId].every((id) =>
      CANONICAL_UUID.test(id),
    )
  ) {
    throw new Error("Invalid property photo context");
  }
  if (!context.propertyExists && context.actorId !== context.landlordId) {
    throw new Error("A new listing must belong to its creator");
  }
  return {
    propertyId: context.propertyId as PropertyId,
    landlordId: context.landlordId as UserId,
    actorId: context.actorId as UserId,
    mode: context.propertyExists ? "edit" : "create",
    propertyExists: context.propertyExists,
    saving: false,
    uploadedPhotos: new Map(),
  };
}

export async function savePropertyPhotos(
  submission: PropertyPhotoSubmission,
  selection: {
    actorId: string;
    selectedImageUris: string[];
    existingPhotoUrls: string[];
  },
  dependencies: PropertyPhotoDependencies,
): Promise<void> {
  if (submission.actorId !== selection.actorId)
    throw new Error("Listing session changed");
  if (submission.saving) throw new Error("Listing is already being saved");
  submission.saving = true;
  try {
    if (!submission.propertyExists) {
      await dependencies.createProperty({
        id: submission.propertyId,
        landlord_id: submission.landlordId,
        status: "paused",
        photos: [],
      });
      submission.propertyExists = true;
    }
    const photos = [...selection.existingPhotoUrls];
    for (const uri of selection.selectedImageUris) {
      let publicUrl = submission.uploadedPhotos.get(uri);
      if (!publicUrl) {
        const filename = dependencies.generateUUID();
        if (!CANONICAL_UUID.test(filename))
          throw new Error("Invalid photo filename");
        publicUrl = await dependencies.uploadPhoto(
          uri,
          `${submission.landlordId}/${submission.propertyId}/${filename}.jpg`,
        );
        if (!publicUrl) throw new Error("Photo upload did not return a URL");
        submission.uploadedPhotos.set(uri, publicUrl);
      }
      photos.push(publicUrl);
    }
    await dependencies.saveProperty(photos);
  } finally {
    submission.saving = false;
  }
}
