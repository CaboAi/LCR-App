import { supabase } from "../lib/supabase";
import { Platform, Linking } from "react-native";
import {
  resolveLeaseObjectPath,
  getLeaseDownloadUrl,
  openLeaseDownload,
} from "./leaseDocumentAccess";
import { uploadLeaseDocument } from "./leaseDocumentUploads";
import type { LeaseDocumentVersion } from "./leaseDocumentUploads";
import { parseLeaseSignaturePng } from "../templates/leaseTemplateSafety";
import { finalizeLeaseSignature } from "./leaseFinalization";
import type {
  LeaseSignatureConsent,
  LeaseFinalizationResult,
  LeaseFinalizationClient,
} from "./leaseFinalization";

export function openLeaseDocument(
  leaseId: string,
  reference: string,
): Promise<void> {
  return openLeaseDownload(
    () =>
      getLeaseDownloadUrl(
        supabase.storage,
        process.env.EXPO_PUBLIC_SUPABASE_URL || "",
        leaseId,
        reference,
      ),
    Platform.OS === "web"
      ? { openTab: () => window.open("about:blank", "_blank") }
      : { openUrl: (url) => Linking.openURL(url) },
  );
}

export { generateLeasePdf } from "./leasePdf";

export async function uploadSignature(
  version: LeaseDocumentVersion,
  base64Png: string,
): Promise<string> {
  const { bytes } = parseLeaseSignaturePng(base64Png);
  const blob = new Blob([bytes], { type: "image/png" });

  return uploadLeaseDocument(supabase.storage, version, "signature", blob);
}

export async function uploadLeasePdf(
  version: LeaseDocumentVersion,
  pdfBlob: Blob,
): Promise<string> {
  return uploadLeaseDocument(supabase.storage, version, "pdf", pdfBlob);
}

export async function finalizeLease(
  version: LeaseDocumentVersion,
  consent: LeaseSignatureConsent,
): Promise<LeaseFinalizationResult> {
  // Keep the legacy generated-schema typing workaround at this RPC boundary.
  return finalizeLeaseSignature(
    supabase as unknown as LeaseFinalizationClient,
    version,
    consent,
  );
}

export async function loadLeaseSignature(
  leaseId: string,
  reference: string,
): Promise<string> {
  const path = resolveLeaseObjectPath(
    leaseId,
    reference,
    process.env.EXPO_PUBLIC_SUPABASE_URL || "",
  );
  if (!path.endsWith("/signature.png"))
    throw new Error("Invalid signature reference");
  const { data, error } = await supabase.storage.from("leases").download(path);
  if (error || !data) throw new Error("Unable to load renter signature");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(data);
  });
  return parseLeaseSignaturePng(dataUrl).dataUrl;
}
