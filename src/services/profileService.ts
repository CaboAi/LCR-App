import { supabase } from "../lib/supabase";
import type { AccountProfile } from "../types/database";
import {
  fetchOwnProfile,
  saveOwnProfile,
  saveProfileAvatar,
} from "./profileAccount";
import type { ProfileEdits } from "./profileAccount";
import {
  processImageForUpload,
  uploadImageToStorage,
  pickAvatarImage,
} from "../utils/images";

export async function fetchProfile(
  userId: string,
): Promise<AccountProfile | null> {
  return fetchOwnProfile(supabase, userId);
}

export async function updateProfile(
  userId: string,
  updates: ProfileEdits,
): Promise<{ success: boolean; error?: string }> {
  return saveOwnProfile(supabase, userId, updates);
}

export async function uploadAvatar(userId: string): Promise<{
  success: boolean;
  publicUrl?: string;
  error?: string;
  cancelled?: boolean;
}> {
  const picked = await pickAvatarImage();
  if (!picked) {
    return { success: false, cancelled: true };
  }

  const processed = await processImageForUpload(picked.uri);
  const path = `${userId}/avatar.jpg`;

  const result = await uploadImageToStorage(processed, "avatars", path);

  if (result.success && result.publicUrl) {
    const saved = await saveProfileAvatar(supabase, userId, result.publicUrl);
    if (!saved.success) return saved;
  }

  return result;
}
