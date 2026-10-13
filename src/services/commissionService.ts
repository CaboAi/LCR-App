import { supabase } from "../lib/supabase";
import type { Commission } from "../types/database";

export type { Commission } from "../types/database";

export interface CommissionWithDetails extends Commission {
  lease?: {
    id: string;
    monthly_rent: number;
    property?: {
      id: string;
      description: string | null;
      address: string;
    };
  };
}

export interface CommissionResult<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchCommissionsByAgent(
  agentId: string,
): Promise<CommissionResult<CommissionWithDetails[]>> {
  try {
    const { data, error } = await supabase
      .from("commissions")
      .select(
        `
        *,
        lease:leases (
          id,
          monthly_rent,
          property:properties (
            id,
            description,
            address
          )
        )
      `,
      )
      .eq("agent_id", agentId)
      .order("created_at", { ascending: false });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as CommissionWithDetails[] };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to fetch commissions",
    };
  }
}

export interface CommissionStats {
  totalEarned: number;
  totalPending: number;
  totalPaid: number;
  count: number;
}

export async function fetchCommissionStats(
  agentId: string,
): Promise<CommissionResult<CommissionStats>> {
  try {
    const { data, error } = await supabase
      .from("commissions")
      .select("amount_mxn, status")
      .eq("agent_id", agentId);

    if (error) {
      return { success: false, error: error.message };
    }

    const stats: CommissionStats = {
      totalEarned: 0,
      totalPending: 0,
      totalPaid: 0,
      count: data.length,
    };

    data.forEach((c) => {
      stats.totalEarned += Number(c.amount_mxn);
      if (c.status === "pending") {
        stats.totalPending += Number(c.amount_mxn);
      } else {
        stats.totalPaid += Number(c.amount_mxn);
      }
    });

    return { success: true, data: stats };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to fetch stats",
    };
  }
}
