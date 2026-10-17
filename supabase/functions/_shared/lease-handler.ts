import type { SupabaseClient } from "npm:@supabase/supabase-js@2.95.3";
import type { Database as GeneratedDatabase } from "../../../src/types/database.generated.ts";

export type LeaseDependencies = {
  getAuthUser(
    token: string,
  ): Promise<{ id: string; is_anonymous?: boolean } | null>;
  getAdminClient(): Pick<SupabaseClient<GeneratedDatabase>, "from">;
  executionEnabled: boolean;
};

export function isTestLeaseExecutionMode(mode?: string, url?: string): boolean {
  return mode === "test" && url === "https://kcabxjlytexswalqdvut.supabase.co";
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

type RecordId = string & { readonly __recordId: unique symbol };

function validId(value: unknown): value is RecordId {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

export function createLeaseExecutionHandler(deps: LeaseDependencies) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS")
      return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST")
      return json(405, { error: "Method not allowed" });

    const bearer = req.headers
      .get("Authorization")
      ?.match(/^Bearer ([^\s]+)$/i);
    if (!bearer) return json(401, { error: "Authentication required" });
    let actor;
    try {
      actor = await deps.getAuthUser(bearer[1]);
    } catch {
      return json(503, { error: "Authentication service unavailable" });
    }
    if (!actor?.id || actor.is_anonymous)
      return json(401, { error: "Authentication required" });

    let body;
    try {
      body = await req.json();
    } catch {
      return json(400, { error: "Invalid request body" });
    }
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      !validId(body.property_id) ||
      !validId(body.renter_id)
    ) {
      return json(400, {
        error: "Valid property_id and renter_id are required",
      });
    }
    if (!deps.executionEnabled)
      return json(503, { error: "Lease execution is disabled" });

    try {
      const admin = deps.getAdminClient();
      const { data: property, error: propertyError } = await admin
        .from("properties")
        .select("id,landlord_id,agent_id,monthly_rent_mxn")
        .eq("id", body.property_id)
        .maybeSingle();
      if (propertyError) return json(500, { error: "Unable to create lease" });
      if (!property) return json(404, { error: "Property not found" });
      if (actor.id !== property.landlord_id && actor.id !== property.agent_id)
        return json(403, { error: "Not authorized to create this lease" });

      const monthlyRent = Number(property.monthly_rent_mxn);
      if (!Number.isFinite(monthlyRent) || monthlyRent <= 0)
        return json(409, { error: "Property rent is unavailable" });
      const { data: renter, error: renterError } = await admin
        .from("profiles")
        .select("id")
        .eq("id", body.renter_id)
        .maybeSingle();
      if (renterError) return json(500, { error: "Unable to create lease" });
      if (!renter) return json(404, { error: "Renter not found" });

      const start = new Date();
      const end = new Date(start);
      end.setUTCFullYear(end.getUTCFullYear() + 1);
      const { data: lease, error: leaseError } = await admin
        .from("leases")
        .insert({
          property_id: property.id,
          renter_id: renter.id,
          monthly_rent: monthlyRent,
          status: "sent_for_signature",
          start_date: start.toISOString().split("T")[0],
          end_date: end.toISOString().split("T")[0],
        } satisfies GeneratedDatabase["public"]["Tables"]["leases"]["Insert"])
        .select()
        .single();
      if (leaseError || !lease)
        return json(500, { error: "Unable to create lease" });
      return json(200, {
        message: "Lease sent for signature successfully",
        lease,
      });
    } catch {
      return json(500, { error: "Unable to create lease" });
    }
  };
}
