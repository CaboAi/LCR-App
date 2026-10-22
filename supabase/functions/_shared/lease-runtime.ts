import { createClient } from "npm:@supabase/supabase-js@2.95.3";
import type { Database as GeneratedDatabase } from "../../../src/types/database.generated.ts";
import { isTestLeaseExecutionMode } from "./lease-handler.ts";
import type { LeaseDependencies } from "./lease-handler.ts";

function required(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error("Lease service configuration unavailable");
  return value;
}

const authOptions = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};

export function createLeaseDependencies(): LeaseDependencies {
  return {
    async getAuthUser(token) {
      const auth = createClient<GeneratedDatabase>(
        required("SUPABASE_URL"),
        required("SUPABASE_ANON_KEY"),
        { auth: authOptions },
      );
      const { data, error } = await auth.auth.getUser(token);
      if (error) return null;
      return data.user;
    },
    getAdminClient() {
      return createClient<GeneratedDatabase>(
        required("SUPABASE_URL"),
        required("SUPABASE_SERVICE_ROLE_KEY"),
        { auth: authOptions },
      );
    },
    // Formal execution stays closed until the separate signing/schema gates pass.
    executionEnabled: isTestLeaseExecutionMode(
      Deno.env.get("LEASE_EXECUTION_MODE"),
      Deno.env.get("SUPABASE_URL"),
    ),
  };
}
