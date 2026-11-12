import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";

type CommissionClient = Pick<SupabaseClient<Database>, "from">;

export async function loadAgentCommissions(
  client: CommissionClient,
  agentId: string,
) {
  const { data, error } = await client
    .from("commissions")
    .select(`*, leases!inner(*, properties!inner(address, city))`)
    .eq("agent_id", agentId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}
