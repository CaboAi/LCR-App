import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";

type LeaseClient = Pick<SupabaseClient<Database>, "from">;

export async function loadLandlordLeases(client: LeaseClient, userId: string) {
  const { data, error } = await client
    .from("leases")
    .select(
      `*, properties:property_id(id, address, city, landlord_id, agent_id), renter:renter_id(id, full_name, avatar_url)`,
    )
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.filter(
    (lease) =>
      lease.properties &&
      (lease.properties.landlord_id === userId ||
        lease.properties.agent_id === userId),
  );
}

export async function loadRenterLeases(client: LeaseClient, userId: string) {
  const { data, error } = await client
    .from("leases")
    .select(`*, properties:property_id(*)`)
    .eq("renter_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}
