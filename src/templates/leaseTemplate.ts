// Lease template selector. Picks the per-locale template (es / en) and returns
// the HTML. The Spanish template is a marked BORRADOR (demo scaffolding); the
// English one is its translation. Default locale is es.
import { renderLeaseEs } from "./leaseTemplate.es";
import { renderLeaseEn } from "./leaseTemplate.en";
import type {
  LeaseTemplateData,
  LeasePreviewData,
} from "./leaseTemplate.shared";

export type {
  LeaseTemplateData,
  LeasePreviewData,
} from "./leaseTemplate.shared";

export type LeaseLocale = "es" | "en";

// Resolve any locale string (e.g. 'es', 'es-MX', 'en-US', i18n.language) to a
// supported template locale. Anything that isn't English defaults to Spanish.
export function resolveLeaseLocale(locale: string | undefined): LeaseLocale {
  return (locale ?? "").split("-")[0] === "en" ? "en" : "es";
}

// Main selector: returns the full lease HTML for the given locale. When
// `data.signatureBase64` is empty the tenant signature renders as "pending",
// so this also drives the unsigned preview.
export function getLeaseTemplate(
  locale: string | undefined,
  data: LeaseTemplateData,
): string {
  return resolveLeaseLocale(locale) === "en"
    ? renderLeaseEn(data)
    : renderLeaseEs(data);
}

// Convenience wrapper for the read-only preview (no signature yet).
export function getLeaseTemplatePreview(
  locale: string | undefined,
  data: LeasePreviewData,
): string {
  return getLeaseTemplate(locale, {
    ...data,
    signatureBase64: "",
    signedDate: new Date().toISOString(),
  });
}
