import type { supabase } from "../lib/supabase";
import type {
  LeaseFinalizationClient,
  LeaseFinalizationResult,
} from "../services/leaseFinalization";
import type { Lease, LeaseInsert, LeaseUpdate } from "./database";
import type { Database as GeneratedDatabase } from "./database.generated";

type Same<Left, Right> =
  (<Value>() => Value extends Left ? 1 : 2) extends <
    Value,
  >() => Value extends Right ? 1 : 2
    ? true
    : false;

type WritableLeaseKey =
  | "id"
  | "property_id"
  | "renter_id"
  | "start_date"
  | "end_date"
  | "status"
  | "monthly_rent"
  | "envelope_id"
  | "signature_url"
  | "document_url"
  | "signed_at"
  | "created_at"
  | "updated_at";

// Compile-only contracts: this module is never imported by the application.
export async function frontendLeaseContracts(client: typeof supabase) {
  const rowMatchesGenerated: Same<
    Lease,
    GeneratedDatabase["public"]["Tables"]["leases"]["Row"]
  > = true;
  const insertKeysUnchanged: Same<keyof LeaseInsert, WritableLeaseKey> = true;
  const updateKeysUnchanged: Same<keyof LeaseUpdate, WritableLeaseKey> = true;
  const nullableConsentVersion: Lease["signature_consent_version"] = null;
  const nullableConsentedAt: Lease["signature_consented_at"] = null;
  void rowMatchesGenerated;
  void insertKeysUnchanged;
  void updateKeysUnchanged;

  const requiredTerms = {
    property_id: "property-id",
    renter_id: "renter-id",
    start_date: "2026-01-01",
    end_date: "2026-12-31",
  };
  client.from("leases").insert(requiredTerms);
  const existingWritableFields: LeaseInsert = {
    ...requiredTerms,
    id: "lease-id",
    status: "sent_for_signature",
    monthly_rent: null,
    envelope_id: null,
    signature_url: null,
    document_url: null,
    signed_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
  client.from("leases").insert(existingWritableFields);
  client.from("leases").update(existingWritableFields);
  client.from("leases").update({});

  // @ts-expect-error Lease inserts require a property, renter, and both dates.
  client.from("leases").insert({ property_id: "property-id" });
  // @ts-expect-error Rent retains its generated number-or-null value type.
  client.from("leases").update({ monthly_rent: "10000" });
  // @ts-expect-error Generated lease status is a string, not a number.
  client.from("leases").update({ status: 1 });
  // @ts-expect-error Required lease dates cannot be null.
  client.from("leases").insert({ ...requiredTerms, start_date: null });
  // Explicit payload constraints also reject extra fields beside spread terms.
  client.from("leases").insert({
    ...requiredTerms,
    // @ts-expect-error Reading consent fields does not permit inserting them.
    signature_consented_at: null,
  } satisfies LeaseInsert);
  client.from("leases").insert({
    ...requiredTerms,
    // @ts-expect-error Contract snapshots remain outside frontend lease inserts.
    contract_snapshot: null,
  } satisfies LeaseInsert);

  // @ts-expect-error Consent versions remain server-managed.
  client.from("leases").update({ signature_consent_version: "consent-v1" });
  // @ts-expect-error Consent timestamps remain server-managed.
  client.from("leases").update({ signature_consented_at: null });
  // @ts-expect-error Signature language remains outside direct frontend writes.
  client.from("leases").update({ signature_language: "en" });
  // @ts-expect-error The signing actor remains outside direct frontend writes.
  client.from("leases").update({ signed_by: "renter-id" });
  // @ts-expect-error Signed version identity remains server-managed.
  client.from("leases").update({ signed_version_id: "version-id" });
  // @ts-expect-error Contract snapshots remain outside frontend lease updates.
  client.from("leases").update({ contract_snapshot: null });
  // @ts-expect-error Landlord signing identity remains server-managed.
  client.from("leases").update({ landlord_signed_by: "landlord-id" });
  // @ts-expect-error Landlord signed version identity remains server-managed.
  client.from("leases").update({ landlord_signed_version_id: "version-id" });
  // @ts-expect-error Landlord signature timestamps remain server-managed.
  client.from("leases").update({ landlord_signed_at: null });
  // @ts-expect-error Landlord signature locations remain server-managed.
  client.from("leases").update({ landlord_signature_url: null });
  // @ts-expect-error Landlord document locations remain server-managed.
  client.from("leases").update({ landlord_document_url: null });
  // @ts-expect-error Landlord consent versions remain server-managed.
  client.from("leases").update({ landlord_signature_consent_version: null });
  // @ts-expect-error Landlord signature language remains server-managed.
  client.from("leases").update({ landlord_signature_language: "es" });

  const { data: lease } = await client.from("leases").select("*").maybeSingle();
  const completeRow: Lease | null = lease;
  const consentVersion: string | null | undefined =
    lease?.signature_consent_version;
  const consentedAt: string | null | undefined = lease?.signature_consented_at;
  void completeRow;
  void nullableConsentVersion;
  void nullableConsentedAt;
  void consentVersion;
  void consentedAt;
  // @ts-expect-error Consent versions can be null and require caller handling.
  const requiredConsentVersion: string | undefined = consentVersion;
  // @ts-expect-error Consent timestamps can be null and require caller handling.
  const requiredConsentedAt: string | undefined = lease?.signature_consented_at;
  void requiredConsentVersion;
  void requiredConsentedAt;

  const { data: joined } = await client
    .from("leases")
    .select("*,properties(*),renter:profiles!leases_renter_id_fkey(*)")
    .maybeSingle();
  const propertyId: string | undefined = joined?.properties.id;
  const renterName: string | null | undefined = joined?.renter.full_name;
  void propertyId;
  void renterName;
  // @ts-expect-error A lease's property relationship is an object, not an array.
  void joined?.properties[0];
  // @ts-expect-error A lease's renter relationship is an object, not an array.
  void joined?.renter[0];
  // @ts-expect-error Joined public renter profiles do not expose private email.
  void joined?.renter.email;
  // @ts-expect-error Joined public renter profiles do not expose private phone.
  void joined?.renter.phone_number;

  const finalizationArgs = {
    p_lease_id: "lease-id",
    p_version_id: "version-id",
    p_consent_version: "consent-v1",
    p_language: "en",
    p_accepted: true,
  };
  const { data: rawResult } = await client.rpc(
    "finalize_lease_signature",
    finalizationArgs,
  );
  // @ts-expect-error Generated JSON is not a validated finalization result.
  const assumedResult: LeaseFinalizationResult = rawResult;
  void assumedResult;
  // @ts-expect-error All generated finalization arguments are required.
  client.rpc("finalize_lease_signature", { p_lease_id: "lease-id" });
  client.rpc("finalize_lease_signature", {
    ...finalizationArgs,
    // @ts-expect-error Acceptance must retain its generated boolean type.
    p_accepted: "yes",
  });

  const finalizationClient: LeaseFinalizationClient = client;
  const { data: unknownResult } = await finalizationClient.rpc(
    "finalize_lease_signature",
    finalizationArgs,
  );
  // @ts-expect-error The service boundary requires runtime result validation.
  const assumedServiceResult: LeaseFinalizationResult = unknownResult;
  void assumedServiceResult;
  finalizationClient.rpc("finalize_lease_signature", {
    ...finalizationArgs,
    // @ts-expect-error The narrow service client also requires boolean acceptance.
    p_accepted: 1,
  });
}
