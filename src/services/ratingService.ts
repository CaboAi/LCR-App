import { supabase } from "../lib/supabase";
import type { RatingCategory, Rating } from "../types/database";

export type { RatingCategory, Rating } from "../types/database";

export interface RatingWithReviewer extends Rating {
  reviewer?: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  };
}

export interface RatingResult<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface RatingStats {
  avgRating: number;
  totalReviews: number;
}

export async function fetchPropertyRatings(
  propertyId: string,
): Promise<RatingResult<RatingWithReviewer[]>> {
  try {
    const { data, error } = await supabase
      .from("ratings")
      .select(
        `
        *,
        reviewer:profiles!ratings_rater_id_fkey (
          id,
          full_name,
          avatar_url
        )
      `,
      )
      .eq("property_id", propertyId)
      .eq("category", "property")
      .order("created_at", { ascending: false });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as RatingWithReviewer[] };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to fetch ratings",
    };
  }
}

export async function fetchPropertyRatingStats(
  propertyIds: string[],
): Promise<RatingResult<Record<string, RatingStats>>> {
  try {
    const { data, error } = await supabase
      .from("ratings")
      .select("property_id, rating")
      .in("property_id", propertyIds)
      .eq("category", "property");

    if (error) {
      return { success: false, error: error.message };
    }

    const stats: Record<string, RatingStats> = {};

    propertyIds.forEach((id) => {
      const propertyRatings = data.filter((r) => r.property_id === id);
      if (propertyRatings.length > 0) {
        const sum = propertyRatings.reduce((acc, r) => acc + r.rating, 0);
        stats[id] = {
          avgRating: sum / propertyRatings.length,
          totalReviews: propertyRatings.length,
        };
      }
    });

    return { success: true, data: stats };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to fetch rating stats",
    };
  }
}

export interface SubmitRatingParams {
  leaseId: string;
  reviewerId: string;
  category: RatingCategory;
  score: number;
  comment?: string;
  propertyId?: string;
  revieweeId?: string;
}

export async function submitRating(
  params: SubmitRatingParams,
): Promise<RatingResult<Rating>> {
  try {
    const { data, error } = await supabase
      .from("ratings")
      .insert({
        rater_id: params.reviewerId,
        category: params.category,
        rating: params.score,
        comment: params.comment || null,
        property_id: params.propertyId || null,
        renter_id: params.revieweeId || null,
      })
      .select()
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as Rating };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to submit rating",
    };
  }
}

export async function checkExistingRating(
  leaseId: string,
  reviewerId: string,
  category: RatingCategory,
): Promise<RatingResult<Rating | null>> {
  try {
    const { data: lease, error: leaseError } = await supabase
      .from("leases")
      .select("property_id,renter_id")
      .eq("id", leaseId)
      .single();
    if (leaseError || !lease)
      return { success: false, error: "Lease unavailable" };
    const { data, error } = await supabase
      .from("ratings")
      .select("*")
      .eq(
        category === "property" ? "property_id" : "renter_id",
        category === "property" ? lease.property_id : lease.renter_id,
      )
      .eq("rater_id", reviewerId)
      .eq("category", category)
      .maybeSingle();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as Rating | null };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to check rating",
    };
  }
}
