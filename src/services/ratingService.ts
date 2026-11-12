import { supabase } from "../lib/supabase";
import type { Rating } from "../types/database";

export type { RatingCategory, Rating } from "../types/database";

// The query selects only rating columns; reviewer profiles are not embedded.
export type RatingWithReviewer = Rating;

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
      .select("*")
      .eq("property_id", propertyId)
      .eq("category", "property")
      .order("created_at", { ascending: false });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data };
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
