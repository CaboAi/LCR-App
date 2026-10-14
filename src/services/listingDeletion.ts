import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";

export async function deleteListing(
  client: Pick<SupabaseClient<Database>, "from" | "functions">,
  propertyId: string,
): Promise<{ success: boolean; error?: string; cleanupPending?: boolean }> {
  try {
    const { data, error } = await client
      .from("properties")
      .delete()
      .eq("id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) return { success: false, error: error.message };
    if (data?.id !== propertyId)
      return { success: false, error: "Listing was not deleted" };
    try {
      const { data: cleanup, error: cleanupError } =
        await client.functions.invoke("delete-property-photos", {
          body: { property_id: propertyId },
          timeout: 5000,
        });
      return {
        success: true,
        cleanupPending: Boolean(cleanupError || cleanup?.pending),
      };
    } catch {
      return { success: true, cleanupPending: true };
    }
  } catch {
    return { success: false, error: "Unable to delete listing" };
  }
}
