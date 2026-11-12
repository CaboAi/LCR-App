import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Database,
  PropertyInsert,
  PropertyUpdate,
} from "../types/database";
import { requireSavedPropertyId } from "./propertyPhotoSubmission";

type ListingClient = Pick<SupabaseClient<Database>, "from">;

export async function insertListing(
  client: ListingClient,
  propertyId: string,
  fields: PropertyInsert,
): Promise<void> {
  const { data, error } = await client
    .from("properties")
    .insert(fields)
    .select("id")
    .single();
  if (error) throw error;
  requireSavedPropertyId(data, propertyId);
}

export async function updateListing(
  client: ListingClient,
  propertyId: string,
  fields: PropertyUpdate,
): Promise<void> {
  const { data, error } = await client
    .from("properties")
    .update(fields)
    .eq("id", propertyId)
    .select("id")
    .single();
  if (error) throw error;
  requireSavedPropertyId(data, propertyId);
}
