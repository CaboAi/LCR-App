import type { SupabaseClient } from "npm:@supabase/supabase-js@2.95.3";
import type Stripe from "npm:stripe@14.25.0";

export type PaymentDependencies = {
  getAuthUser(
    token: string,
  ): Promise<{ id: string; is_anonymous?: boolean } | null>;
  getAdminClient(): Pick<SupabaseClient, "from">;
  getStripe(): Pick<Stripe, "paymentIntents">;
  collectionEnabled: boolean;
};
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const payableLeaseStates = new Set(["signed"]);

export function isTestPaymentMode(
  mode: string | undefined,
  key: string | undefined,
): boolean {
  return mode === "test" && Boolean(key?.startsWith("sk_test_"));
}
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}
function methodResponse(req: Request): Response | null {
  if (req.method === "OPTIONS")
    return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  return null;
}
async function actor(req: Request, deps: PaymentDependencies) {
  const match = /^Bearer ([^\s]+)$/i.exec(
    req.headers.get("authorization") ?? "",
  );
  if (!match) return json({ error: "Authentication required" }, 401);
  try {
    const user = await deps.getAuthUser(match[1]);
    if (!user || user.is_anonymous)
      return json({ error: "Invalid or expired user token" }, 401);
    return user;
  } catch {
    return json({ error: "Authentication unavailable" }, 503);
  }
}
async function body(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const value = await req.json();
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : null;
  } catch {
    return null;
  }
}
function validId(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value);
}

export function createPaymentIntentHandler(deps: PaymentDependencies) {
  return async (req: Request): Promise<Response> => {
    const method = methodResponse(req);
    if (method) return method;
    const user = await actor(req, deps);
    if (user instanceof Response) return user;
    const input = await body(req);
    if (
      !input ||
      !validId(input.lease_id) ||
      (input.payer_id !== undefined && !validId(input.payer_id))
    ) {
      return json(
        { error: "Valid lease_id and optional payer_id are required" },
        400,
      );
    }
    if (
      input.payer_id !== undefined &&
      input.payer_id.toLowerCase() !== user.id
    ) {
      return json({ error: "Forbidden" }, 403);
    }
    if (!deps.collectionEnabled)
      return json({ error: "Payment collection is disabled" }, 503);
    try {
      const admin = deps.getAdminClient();
      const { data: lease, error: leaseError } = await admin
        .from("leases")
        .select("*, properties:property_id(landlord_id, agent_id, address)")
        .eq("id", input.lease_id)
        .single();
      if (leaseError || !lease)
        return json({ error: "Lease unavailable" }, 404);
      if (lease.renter_id !== user.id) return json({ error: "Forbidden" }, 403);
      if (!payableLeaseStates.has(lease.status))
        return json({ error: "Lease is closed" }, 409);
      const recipientId = lease.properties?.landlord_id;
      if (!recipientId)
        return json({ error: "Lease recipient unavailable" }, 409);
      const { data: existing, error: existingError } = await admin
        .from("payments")
        .select("id")
        .eq("lease_id", lease.id)
        .eq("payment_type", "deposit")
        .eq("status", "completed")
        .maybeSingle();
      if (existingError) return json({ error: "Payment lookup failed" }, 500);
      if (existing)
        return json({ error: "Deposit has already been paid" }, 409);
      const depositAmount = Number(
        lease.deposit_amount || lease.monthly_rent || 0,
      );
      if (!Number.isFinite(depositAmount) || depositAmount <= 0)
        return json({ error: "Invalid deposit amount" }, 409);
      const stripe = deps.getStripe();
      const intent = await stripe.paymentIntents.create({
        amount: Math.round(depositAmount * 100),
        currency: "mxn",
        metadata: { lease_id: lease.id, payer_id: user.id, type: "deposit" },
      });
      if (!intent.client_secret)
        return json({ error: "Payment provider unavailable" }, 502);
      const { data: payment, error: paymentError } = await admin
        .from("payments")
        .insert({
          lease_id: lease.id,
          payer_id: user.id,
          recipient_id: recipientId,
          amount_mxn: depositAmount,
          payment_type: "deposit",
          status: "pending",
          stripe_payment_intent_id: intent.id,
        })
        .select()
        .single();
      if (paymentError || !payment)
        return json({ error: "Payment creation failed" }, 500);
      return json({
        clientSecret: intent.client_secret,
        paymentId: payment.id,
      });
    } catch {
      return json({ error: "Payment creation failed" }, 500);
    }
  };
}

export function confirmPaymentHandler(deps: PaymentDependencies) {
  return async (req: Request): Promise<Response> => {
    const method = methodResponse(req);
    if (method) return method;
    const user = await actor(req, deps);
    if (user instanceof Response) return user;
    const input = await body(req);
    if (
      !input ||
      !validId(input.payment_id) ||
      typeof input.payment_intent_id !== "string" ||
      !/^pi_[A-Za-z0-9]+$/.test(input.payment_intent_id)
    ) {
      return json(
        { error: "Valid payment_id and payment_intent_id are required" },
        400,
      );
    }
    if (!deps.collectionEnabled)
      return json({ error: "Payment collection is disabled" }, 503);
    try {
      const admin = deps.getAdminClient();
      const { data: stored, error: storedError } = await admin
        .from("payments")
        .select("*")
        .eq("id", input.payment_id)
        .single();
      if (storedError || !stored)
        return json({ error: "Payment unavailable" }, 404);
      if (stored.payer_id !== user.id) return json({ error: "Forbidden" }, 403);
      if (stored.stripe_payment_intent_id !== input.payment_intent_id)
        return json({ error: "Payment intent does not match" }, 409);
      const { data: lease, error: leaseError } = await admin
        .from("leases")
        .select("*, properties:property_id(id, landlord_id, agent_id, address)")
        .eq("id", stored.lease_id)
        .single();
      if (leaseError || !lease)
        return json({ error: "Lease unavailable" }, 404);
      if (
        lease.renter_id !== user.id ||
        stored.recipient_id !== lease.properties?.landlord_id
      )
        return json({ error: "Forbidden" }, 403);
      if (
        !payableLeaseStates.has(lease.status) ||
        stored.status !== "pending" ||
        stored.payment_type !== "deposit"
      ) {
        return json({ error: "Payment is not pending for an open lease" }, 409);
      }
      const stripe = deps.getStripe();
      const intent = await stripe.paymentIntents.retrieve(
        stored.stripe_payment_intent_id,
      );
      if (intent.status !== "succeeded")
        return json({ error: "Payment not successful" }, 409);
      const { data: payment, error: paymentError } = await admin
        .from("payments")
        .update({ status: "completed", updated_at: new Date().toISOString() })
        .eq("id", stored.id)
        .eq("payer_id", user.id)
        .eq("stripe_payment_intent_id", stored.stripe_payment_intent_id)
        .eq("status", "pending")
        .select()
        .single();
      if (paymentError || !payment)
        return json({ error: "Payment confirmation failed" }, 409);

      // Existing settlement side effects remain gated; atomic reconciliation is F08.
      const { data: lead } = await admin
        .from("leads")
        .select("id")
        .eq("property_id", lease.property_id)
        .eq("renter_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (lead) {
        await admin
          .from("leads")
          .update({
            status: "Deposit Paid",
            updated_at: new Date().toISOString(),
          })
          .eq("id", lead.id);
        await admin
          .from("payments")
          .update({ lead_id: lead.id })
          .eq("id", payment.id);
      }
      if (lease.properties?.id) {
        await admin
          .from("properties")
          .update({ status: "paused", updated_at: new Date().toISOString() })
          .eq("id", lease.properties.id);
      }
      const { data: activatedLease, error: activationError } = await admin
        .from("leases")
        .update({ status: "active", updated_at: new Date().toISOString() })
        .eq("id", lease.id)
        .eq("status", "signed")
        .select()
        .single();
      if (activationError || !activatedLease)
        return json({ error: "Lease activation failed" }, 409);
      if (lease.properties?.agent_id) {
        await admin.from("commissions").insert({
          lease_id: lease.id,
          agent_id: lease.properties.agent_id,
          amount_mxn: payment.amount_mxn * 0.1,
          status: "pending",
        });
      }
      const { data: renter } = await admin
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .single();
      const propertyName = lease.properties?.address ?? null;
      await admin.from("notifications").insert([
        {
          user_id: user.id,
          type: "deposit_confirmed",
          params: { propertyName },
          metadata: { lease_id: lease.id, payment_id: payment.id },
        },
        {
          user_id: payment.recipient_id,
          type: "deposit_received",
          params: { propertyName, renterName: renter?.full_name ?? null },
          metadata: { lease_id: lease.id, payment_id: payment.id },
        },
      ]);
      return json({ success: true, payment });
    } catch {
      return json({ error: "Payment confirmation failed" }, 500);
    }
  };
}
