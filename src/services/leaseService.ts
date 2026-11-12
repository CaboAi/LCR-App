import { supabase } from "../lib/supabase";
import { leaseIdFromResponse } from "./leaseResponse";
import type { Lease } from "../types/database";

export type { LeaseStatus, Lease } from "../types/database";

export interface LeaseWithDetails extends Lease {
  property?: {
    id: string;
    description: string | null;
    address: string;
    landlord_id: string;
    agent_id: string | null;
  } | null;
  renter?: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  } | null;
}

export interface LeaseResult<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchLeasesByRenter(
  renterId: string,
): Promise<LeaseResult<LeaseWithDetails[]>> {
  try {
    const { data, error } = await supabase
      .from("leases")
      .select(
        `
        *,
        property:properties (
          id,
          description,
          address,
          landlord_id,
          agent_id
        )
      `,
      )
      .eq("renter_id", renterId)
      .order("created_at", { ascending: false });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to fetch leases",
    };
  }
}

export async function fetchLeasesByOwner(
  ownerId: string,
): Promise<LeaseResult<LeaseWithDetails[]>> {
  try {
    const { data, error } = await supabase
      .from("leases")
      .select(
        `
        *,
        property:properties (
          id,
          description,
          address,
          landlord_id,
          agent_id
        ),
        renter:profiles!leases_renter_id_fkey (
          id,
          full_name,
          avatar_url
        )
      `,
      )
      .order("created_at", { ascending: false });

    if (error) {
      return { success: false, error: error.message };
    }

    return {
      success: true,
      data: data.filter(
        (row) =>
          row.property &&
          (row.property.landlord_id === ownerId ||
            row.property.agent_id === ownerId),
      ),
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to fetch leases",
    };
  }
}

export async function executeLease(
  leadId: string,
): Promise<LeaseResult<{ leaseId: string }>> {
  try {
    const { data: lead, error } = await supabase
      .from("leads")
      .select("property_id,renter_id")
      .eq("id", leadId)
      .single();
    if (error || !lead) return { success: false, error: "Lead unavailable" };
    const response = await supabase.functions.invoke("lease-execution", {
      body: { property_id: lead.property_id, renter_id: lead.renter_id },
    });

    if (response.error) {
      return { success: false, error: response.error.message };
    }

    const leaseId = leaseIdFromResponse(response.data);
    if (!leaseId) return { success: false, error: "Invalid lease response" };
    return { success: true, data: { leaseId } };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to execute lease",
    };
  }
}
