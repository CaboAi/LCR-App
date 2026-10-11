export const LEASE_DOWNLOAD_SECONDS = 60;

export type LeaseStorage = {
  from(bucket: string): {
    createSignedUrl(
      path: string,
      seconds: number,
      options: { download: boolean },
    ): Promise<{
      data: { signedUrl: string } | null;
      error: unknown;
    }>;
  };
};

export function resolveLeaseObjectPath(
  leaseId: string,
  reference: string,
  backendUrl: string,
): string {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      leaseId,
    )
  ) {
    throw new Error("Invalid lease document reference");
  }
  const origin = new URL(backendUrl);
  if (origin.protocol !== "https:" || origin.origin !== backendUrl) {
    throw new Error("Lease storage configuration unavailable");
  }
  const prefix = `${backendUrl}/storage/v1/object/public/leases/`;
  const path = reference.startsWith(prefix)
    ? reference.slice(prefix.length)
    : reference;
  if (
    path !== `${leaseId}/lease-signed.pdf` &&
    path !== `${leaseId}/signature.png` &&
    !new RegExp(
      `^${leaseId}/versions/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(signature\\.png|lease-signed\\.pdf)$`,
    ).test(path)
  ) {
    throw new Error("Invalid lease document reference");
  }
  return path;
}

export async function getLeaseDownloadUrl(
  storage: LeaseStorage,
  backendUrl: string,
  leaseId: string,
  reference: string,
): Promise<string> {
  const path = resolveLeaseObjectPath(leaseId, reference, backendUrl);
  try {
    const { data, error } = await storage
      .from("leases")
      .createSignedUrl(path, LEASE_DOWNLOAD_SECONDS, { download: true });
    if (error || !data?.signedUrl) throw new Error("Storage request failed");
    const prefix = `${backendUrl}/storage/v1/object/sign/leases/${path}?`;
    if (
      !data.signedUrl.startsWith(prefix) ||
      /[\s\\\u0000-\u001f\u007f]/.test(data.signedUrl)
    )
      throw new Error("Invalid download link");
    const url = new URL(data.signedUrl);
    if (
      url.hash ||
      url.searchParams.getAll("token").length !== 1 ||
      !url.searchParams.get("token") ||
      [...url.searchParams.keys()].some(
        (key) => key !== "token" && key !== "download",
      )
    )
      throw new Error("Invalid download link");
    return data.signedUrl;
  } catch {
    throw new Error("Unable to download lease document");
  }
}

export type LeaseDownloadTab = {
  opener: unknown;
  location: { replace(url: string): void };
  close(): void;
};

export type LeaseDownloadTarget =
  | { openTab(): LeaseDownloadTab | null }
  | { openUrl(url: string): Promise<unknown> };

export async function openLeaseDownload(
  getUrl: () => Promise<string>,
  target: LeaseDownloadTarget,
): Promise<void> {
  let tab: LeaseDownloadTab | null = null;
  try {
    if ("openTab" in target) {
      tab = target.openTab();
      if (!tab) throw new Error("Download window unavailable");
      tab.opener = null;
    }
    const url = await getUrl();
    if (tab) tab.location.replace(url);
    else if ("openUrl" in target) await target.openUrl(url);
  } catch {
    tab?.close();
    throw new Error("Unable to open lease document");
  }
}
