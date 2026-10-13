import { supabase } from "../lib/supabase";
import type { Lease } from "../types/database";

export type { LeaseStatus, Lease } from "../types/database";

export interface LeaseWithDetails extends Lease {
  property?: {
    id: string;
    description: string | null;
    address: string;
    property_images?: { image_url: string }[];
  };
  landlord?: {
    id: string;
    full_name: string | null;
  };
  renter?: {
    id: string;
    full_name: string | null;
    email: string | null;
    avatar_url: string | null;
  };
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

    return { success: true, data: data as LeaseWithDetails[] };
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
          email,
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
      ) as LeaseWithDetails[],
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

    return {
      success: true,
      data: {
        leaseId: response.data.lease.id,
      },
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to execute lease",
    };
  }
}
