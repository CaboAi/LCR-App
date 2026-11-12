/** Treat Edge responses as untrusted until the expected identifier is present. */
export function leaseIdFromResponse(value: unknown): string | null {
  if (typeof value !== "object" || value === null || !("lease" in value))
    return null;
  const lease = value.lease;
  if (typeof lease !== "object" || lease === null || !("id" in lease))
    return null;
  return typeof lease.id === "string" && lease.id.length > 0 ? lease.id : null;
}
