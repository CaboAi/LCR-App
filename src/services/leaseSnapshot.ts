export type LeaseContractSnapshot = {
  landlordName: string;
  renterName: string;
  propertyAddress: string;
  propertyCity: string;
};

/** A malformed saved snapshot must not become a different signing document. */
export function parseLeaseContractSnapshot(
  value: unknown,
): LeaseContractSnapshot | null {
  if (value === null) return null;
  if (typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid lease snapshot");
  const fields = value as Record<string, unknown>;
  if (
    typeof fields.landlordName !== "string" ||
    typeof fields.renterName !== "string" ||
    typeof fields.propertyAddress !== "string" ||
    typeof fields.propertyCity !== "string"
  ) {
    throw new Error("Invalid lease snapshot");
  }
  return {
    landlordName: fields.landlordName,
    renterName: fields.renterName,
    propertyAddress: fields.propertyAddress,
    propertyCity: fields.propertyCity,
  };
}
