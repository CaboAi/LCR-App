type LeaseId = string & { readonly __brand: "LeaseId" };
type LeaseVersionId = string & { readonly __brand: "LeaseVersionId" };
export type LeaseDocumentVersion = Readonly<{
  leaseId: LeaseId;
  versionId: LeaseVersionId;
}>;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type LeaseUploadStorage = {
  from(bucket: string): {
    upload(
      path: string,
      body: Blob,
      options: { contentType: string; cacheControl: string; upsert: boolean },
    ): Promise<{ error: unknown }>;
  };
};

export function createLeaseDocumentVersion(
  leaseId: string,
  randomUUID: () => string,
): LeaseDocumentVersion {
  if (!uuid.test(leaseId)) throw new Error("Invalid lease document version");
  const versionId = randomUUID();
  if (!uuid.test(versionId)) throw new Error("Invalid lease document version");
  return Object.freeze({
    leaseId: leaseId as LeaseId,
    versionId: versionId as LeaseVersionId,
  });
}

export async function uploadLeaseDocument(
  storage: LeaseUploadStorage,
  version: LeaseDocumentVersion,
  kind: "signature" | "pdf",
  body: Blob,
): Promise<string> {
  if (
    !uuid.test(version.leaseId) ||
    !uuid.test(version.versionId) ||
    (kind !== "signature" && kind !== "pdf")
  ) {
    throw new Error("Invalid lease document version");
  }
  const filename = kind === "signature" ? "signature.png" : "lease-signed.pdf";
  const path = `${version.leaseId}/versions/${version.versionId}/${filename}`;
  try {
    const { error } = await storage.from("leases").upload(path, body, {
      contentType: kind === "signature" ? "image/png" : "application/pdf",
      cacheControl: "0",
      upsert: false,
    });
    if (error) throw new Error("Storage request failed");
    return path;
  } catch {
    throw new Error("Unable to upload lease document");
  }
}
