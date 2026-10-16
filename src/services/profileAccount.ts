import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountProfile, Database } from "../types/database";

type Client = Pick<SupabaseClient<Database>, "from" | "rpc">;
export type ProfileEdits = {
  first_name: string | null;
  last_name: string | null;
  phone_number: string | null;
  bio: string | null;
};
export async function fetchOwnProfile(
  client: Client,
  id: string,
): Promise<AccountProfile | null> {
  try {
    const { data, error } = await client
      .from("profile_accounts")
      .select("*, profiles!inner(id,full_name,bio,avatar_url)")
      .eq("id", id)
      .maybeSingle();
    if (error || !data || data.id !== id || data.profiles?.id !== id)
      return null;
    const { profiles, ...account } = data;
    return { ...account, ...profiles };
  } catch {
    return null;
  }
}
export async function saveOwnProfile(
  client: Client,
  id: string,
  updates: ProfileEdits,
): Promise<{ success: boolean; error?: string }> {
  try {
    const { data, error } = await client.rpc("update_my_profile", {
      p_profile_id: id,
      p_first_name: updates.first_name,
      p_last_name: updates.last_name,
      p_phone_number: updates.phone_number,
      p_bio: updates.bio,
    });
    if (error || data !== id)
      return {
        success: false,
        error: error?.message ?? "Profile was not updated",
      };
    return { success: true };
  } catch {
    return { success: false, error: "Unable to update profile" };
  }
}
export async function saveProfileAvatar(
  client: Client,
  id: string,
  url: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const { data, error } = await client
      .from("profiles")
      .update({ avatar_url: url })
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error || data?.id !== id)
      return {
        success: false,
        error: error?.message ?? "Avatar was not updated",
      };
    return { success: true };
  } catch {
    return { success: false, error: "Unable to update avatar" };
  }
}
