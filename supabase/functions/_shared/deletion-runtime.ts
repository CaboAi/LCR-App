import { createClient } from "npm:@supabase/supabase-js@2.95.3";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.95.3";
import type { Database as GeneratedDatabase } from "../../../src/types/database.generated.ts";
import type { CleanupDependencies } from "./photo-cleanup-handler.ts";
import { processPhotoCleanup } from "./photo-cleanup-handler.ts";
import type { DeleteUserDependencies } from "./delete-user-handler.ts";
import { matchesCleanupSecret } from "./deletion-http.ts";

type Functions = GeneratedDatabase["public"]["Functions"];

const authOptions = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};
function required(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error("Deletion service configuration unavailable");
  return value;
}
function adminClient() {
  return createClient<GeneratedDatabase>(
    required("SUPABASE_URL"),
    required("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: authOptions },
  );
}
async function getAuthUser(token: string) {
  const auth = createClient<GeneratedDatabase>(
    required("SUPABASE_URL"),
    required("SUPABASE_ANON_KEY"),
    { auth: authOptions },
  );
  const { data, error } = await auth.auth.getUser(token);
  const user = data.user;
  if (
    error ||
    !user ||
    user.is_anonymous ||
    user.deleted_at ||
    (user.banned_until && Date.parse(user.banned_until) > Date.now())
  )
    return null;
  return user;
}
export function cleanupDependencies(
  admin: () => SupabaseClient<GeneratedDatabase> = adminClient,
): CleanupDependencies {
  return {
    async authenticate(token) {
      if (
        await matchesCleanupSecret(token, Deno.env.get("PHOTO_CLEANUP_SECRET"))
      )
        return "worker";
      return await getAuthUser(token);
    },
    async claim(propertyId, ownerId) {
      const { data, error } = await admin().rpc("claim_photo_cleanup", {
        p_property_id: propertyId ?? undefined,
        p_owner_id: ownerId ?? undefined,
      } satisfies Functions["claim_photo_cleanup"]["Args"]);
      if (error) throw new Error("Cleanup queue unavailable");
      return data?.[0] ?? null;
    },
    async paths(job) {
      const { data, error } = await admin().rpc("photo_cleanup_paths", {
        p_job_id: job.id,
        p_claim_token: job.claim_token,
      } satisfies Functions["photo_cleanup_paths"]["Args"]);
      if (error || !Array.isArray(data))
        throw new Error("Cleanup enumeration unavailable");
      return data.map((row) => row.path);
    },
    async pending(propertyId, ownerId) {
      const { data, error } = await admin().rpc("photo_cleanup_pending", {
        p_property_id: propertyId ?? undefined,
        p_owner_id: ownerId ?? undefined,
      } satisfies Functions["photo_cleanup_pending"]["Args"]);
      if (error) throw new Error("Cleanup status unavailable");
      return data === true;
    },
    async remove(job, paths) {
      const { error } = await admin().storage.from(job.bucket).remove(paths);
      if (error) throw new Error("Storage cleanup unavailable");
    },
    async finish(job) {
      const { data, error } = await admin().rpc("finish_photo_cleanup", {
        p_job_id: job.id,
        p_claim_token: job.claim_token,
        p_failed: false,
      } satisfies Functions["finish_photo_cleanup"]["Args"]);
      if (error) throw new Error("Cleanup acknowledgement unavailable");
      return data === true;
    },
    async retry(job) {
      const { error } = await admin().rpc("finish_photo_cleanup", {
        p_job_id: job.id,
        p_claim_token: job.claim_token,
        p_failed: true,
      } satisfies Functions["finish_photo_cleanup"]["Args"]);
      if (error) throw new Error("Cleanup retry unavailable");
    },
  };
}
export function deleteUserDependencies(): DeleteUserDependencies {
  return {
    getAuthUser,
    async allowed(id) {
      const { data, error } = await adminClient().rpc(
        "account_deletion_allowed",
        {
          p_user_id: id,
        } satisfies Functions["account_deletion_allowed"]["Args"],
      );
      if (error) throw new Error("Account preflight unavailable");
      return data === true;
    },
    async signOut(token) {
      const { error } = await adminClient().auth.admin.signOut(token, "global");
      if (error) throw new Error("Session revocation unavailable");
    },
    async deleteUser(id) {
      const { error } = await adminClient().auth.admin.deleteUser(id, false);
      if (error) throw new Error("Account deletion unavailable");
    },
    async cleanup(id) {
      return await processPhotoCleanup(cleanupDependencies(), null, id);
    },
  };
}
