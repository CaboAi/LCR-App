import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, RatingInsert } from "../types/database";

type RatingClient = Pick<SupabaseClient<Database>, "from">;

export async function submitReview(
  client: RatingClient,
  rating: RatingInsert,
): Promise<void> {
  const { error } = await client.from("ratings").insert(rating);
  if (error) throw error;
}
