import { supabase } from "../lib/supabase";
import { Platform, Linking } from "react-native";
import { getLeaseDownloadUrl, openLeaseDownload } from "./leaseDocumentAccess";
import { uploadLeaseDocument } from "./leaseDocumentUploads";
import type { LeaseDocumentVersion } from "./leaseDocumentUploads";
import { parseLeaseSignaturePng } from "../templates/leaseTemplateSafety";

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
  leaseId: string,
  signatureUrl: string,
  documentUrl: string,
): Promise<void> {
  const { error } = await (supabase.from("leases") as any)
    .update({
      signature_url: signatureUrl,
      document_url: documentUrl,
      signed_at: new Date().toISOString(),
      status: "active",
      updated_at: new Date().toISOString(),
    })
    .eq("id", leaseId)
    .eq("status", "sent_for_signature");

  if (error) throw new Error(`Failed to finalize lease: ${error.message}`);
}
