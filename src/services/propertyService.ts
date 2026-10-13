import { supabase } from "../lib/supabase";
import type { Property, PropertyInsert } from "../types/database";

export type { Property } from "../types/database";
export type PropertyWithImages = Property & {
  avg_rating?: number;
  review_count?: number;
};

export interface PropertyFilters {
  city?: string;
  minPrice?: number;
  maxPrice?: number;
  bedrooms?: number;
  availableBefore?: string;
}

export interface PropertyResult<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchProperties(
  filters?: PropertyFilters,
): Promise<PropertyResult<PropertyWithImages[]>> {
  try {
    let query = supabase
      .from("properties")
      .select("*")
      .eq("status", "active")
      .order("created_at", { ascending: false });

    if (filters?.city) {
      query = query.ilike("city", `%${filters.city}%`);
    }
    if (filters?.minPrice) {
      query = query.gte("monthly_rent_mxn", filters.minPrice);
    }
    if (filters?.maxPrice) {
      query = query.lte("monthly_rent_mxn", filters.maxPrice);
    }
    if (filters?.bedrooms) {
      query = query.eq("bedrooms", filters.bedrooms);
    }
    if (filters?.availableBefore) {
      query = query.lte("available_from", filters.availableBefore);
    }

    const { data, error } = await query;

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as PropertyWithImages[] };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to fetch properties",
    };
  }
}

export async function fetchPropertyById(
  propertyId: string,
): Promise<PropertyResult<PropertyWithImages>> {
  try {
    const { data, error } = await supabase
      .from("properties")
      .select("*")
      .eq("id", propertyId)
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as PropertyWithImages };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to fetch property",
    };
  }
}

export async function fetchPropertiesByOwner(
  ownerId: string,
): Promise<PropertyResult<PropertyWithImages[]>> {
  try {
    const { data, error } = await supabase
      .from("properties")
      .select("*")
      .eq("landlord_id", ownerId)
      .order("created_at", { ascending: false });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as PropertyWithImages[] };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to fetch properties",
    };
  }
}

export type CreatePropertyParams = PropertyInsert;

export async function createProperty(
  params: CreatePropertyParams,
): Promise<PropertyResult<Property>> {
  try {
    const { data, error } = await supabase
      .from("properties")
      .insert({
        ...params,
        status: "paused",
      })
      .select()
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as Property };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to create property",
    };
  }
}

export async function updateProperty(
  propertyId: string,
  updates: Partial<CreatePropertyParams>,
): Promise<PropertyResult<Property>> {
  try {
    const { data, error } = await supabase
      .from("properties")
      .update(updates)
      .eq("id", propertyId)
      .select()
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as Property };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update property",
    };
  }
}

export async function deleteProperty(
  propertyId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from("properties")
      .delete()
      .eq("id", propertyId);

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to delete property",
    };
  }
}
