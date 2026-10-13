export const LEASE_SIGNATURE_CONSENT_VERSION = "lcr-demo-signature-v1" as const;

export type LeaseSignatureConsent = Readonly<{
  version: typeof LEASE_SIGNATURE_CONSENT_VERSION;
  language: "en" | "es";
  accepted: boolean;
}>;

export type LeaseFinalizationResult = {
  lease_id: string;
  version_id: string;
  status: "signed" | "active";
  signed_at: string;
};

export type LeaseFinalizationClient = {
  rpc(
    name: "finalize_lease_signature",
    args: {
      p_lease_id: string;
      p_version_id: string;
      p_consent_version: string;
      p_language: string;
      p_accepted: boolean;
    },
  ): PromiseLike<{ data: unknown; error: unknown }>;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const serverTimestamp =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

// Consent belongs to exactly the document rendered to this actor, before effects run.
export function leaseSignatureConsentContext(shown: {
  leaseId: string;
  actorId: string;
  language: string;
  previewHtml: string;
}): string {
  return JSON.stringify([
    shown.leaseId,
    shown.actorId,
    shown.language,
    shown.previewHtml,
    LEASE_SIGNATURE_CONSENT_VERSION,
  ]);
}

export function canSignLeaseSignature(
  lease: {
    renter_id: unknown;
    status: unknown;
    signed_at?: unknown;
    landlord_signed_at?: unknown;
    properties?: { landlord_id?: unknown };
  } | null,
  user: { id: string; is_anonymous?: boolean } | null,
): boolean {
  return Boolean(
    user?.id &&
    user.is_anonymous !== true &&
    lease &&
    ((lease.renter_id === user.id && lease.status === "sent_for_signature") ||
      (lease.renter_id !== user.id &&
        lease.properties?.landlord_id === user.id &&
        lease.status === "signed" &&
        Boolean(lease.signed_at) &&
        !lease.landlord_signed_at)),
  );
}

function validTimestamp(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !serverTimestamp.test(value) ||
    !Number.isFinite(Date.parse(value))
  )
    return false;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return (
    new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) ===
    value.slice(0, 10)
  );
}

// This validates the wire contract; authorization and object integrity live in the RPC.
export async function finalizeLeaseSignature(
  client: LeaseFinalizationClient,
  version: Readonly<{ leaseId: string; versionId: string }>,
  consent: LeaseSignatureConsent,
): Promise<LeaseFinalizationResult> {
  try {
    if (
      !version ||
      typeof version.leaseId !== "string" ||
      typeof version.versionId !== "string" ||
      !uuid.test(version.leaseId) ||
      !uuid.test(version.versionId) ||
      !consent ||
      consent.accepted !== true ||
      consent.version !== LEASE_SIGNATURE_CONSENT_VERSION ||
      (consent.language !== "en" && consent.language !== "es")
    )
      throw new Error("Invalid request");

    const { data, error } = await client.rpc("finalize_lease_signature", {
      p_lease_id: version.leaseId,
      p_version_id: version.versionId,
      p_consent_version: consent.version,
      p_language: consent.language,
      p_accepted: true,
    });
    if (error || !data || typeof data !== "object" || Array.isArray(data))
      throw new Error("Invalid response");
    const result = data as Record<string, unknown>;
    if (
      result.lease_id !== version.leaseId ||
      result.version_id !== version.versionId ||
      (result.status !== "signed" && result.status !== "active") ||
      !validTimestamp(result.signed_at)
    )
      throw new Error("Invalid response");

    return {
      lease_id: version.leaseId,
      version_id: version.versionId,
      status: result.status,
      signed_at: result.signed_at,
    };
  } catch {
    throw new Error("Unable to finalize lease signature");
  }
}
