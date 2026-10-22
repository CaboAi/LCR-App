import type { createLeaseDependencies } from "../_shared/lease-runtime.ts";

type RuntimeAdmin = ReturnType<
  ReturnType<typeof createLeaseDependencies>["getAdminClient"]
>;

// Compile only: derive the query boundary from the actual production factory.
export async function leaseQueryContracts(client: RuntimeAdmin) {
  const id = "10000000-0000-4000-8000-000000000001";
  const property = await client
    .from("properties")
    .select("id,landlord_id,agent_id,monthly_rent_mxn")
    .eq("id", id)
    .maybeSingle();
  if (property.data) {
    const owner: string = property.data.landlord_id;
    const agent: string | null = property.data.agent_id;
    const rent: number | null = property.data.monthly_rent_mxn;
    // @ts-expect-error Selected property identifiers are strings.
    const numericOwner: number = property.data.landlord_id;
    // @ts-expect-error Unselected private contact fields are unavailable.
    const contact: string = property.data.email;
    void [owner, agent, rent, numericOwner, contact];
  }
  const lease = await client
    .from("leases")
    .insert({
      property_id: id,
      renter_id: id,
      start_date: "2026-01-01",
      end_date: "2027-01-01",
      monthly_rent: 12000,
      status: "sent_for_signature",
    })
    .select()
    .single();
  if (lease.data) {
    const consent: string | null = lease.data.signature_consent_version;
    // @ts-expect-error Generated lease rows do not contain invented fields.
    const invented: string = lease.data.nonexistent_lease_field;
    void [consent, invented];
  }
  // @ts-expect-error Only real public tables can be queried.
  client.from("nonexistent_leases");
  // @ts-expect-error Lease inserts require property, renter and both dates.
  client.from("leases").insert({ status: "sent_for_signature" });
  const invalid = await client
    .from("properties")
    .select("nonexistent_property_field")
    .maybeSingle();
  // @ts-expect-error An invalid projection cannot be read as a valid row.
  const invalidRow: string | undefined = invalid.data?.id;
  void invalidRow;
}
