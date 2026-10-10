import { supabase } from "../lib/supabase";
import type { Payment } from "../types/database";

async function paymentHeaders(): Promise<{ Authorization: string }> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  if (error || !session?.access_token)
    throw new Error("Sign in to manage payments");
  return { Authorization: `Bearer ${session.access_token}` };
}

export async function createPaymentIntent(
  leaseId: string,
  payerId: string,
): Promise<{
  clientSecret: string;
  paymentId: string;
}> {
  const { data, error } = await supabase.functions.invoke(
    "create-payment-intent",
    {
      body: { lease_id: leaseId, payer_id: payerId },
      headers: await paymentHeaders(),
    },
  );
  if (error)
    throw new Error(error.message || "Failed to create payment intent");
  const parsed = typeof data === "string" ? JSON.parse(data) : data;
  if (parsed?.error) throw new Error(parsed.error);
  if (!parsed?.clientSecret) throw new Error("No client secret returned");
  return { clientSecret: parsed.clientSecret, paymentId: parsed.paymentId };
}

export async function confirmPayment(
  paymentId: string,
  paymentIntentId: string,
): Promise<{
  success: boolean;
  payment: Payment;
}> {
  const { data, error } = await supabase.functions.invoke("confirm-payment", {
    body: { payment_id: paymentId, payment_intent_id: paymentIntentId },
    headers: await paymentHeaders(),
  });
  if (error) throw new Error(error.message || "Failed to confirm payment");
  if (!data?.success)
    throw new Error(data?.error || "Payment confirmation failed");
  return { success: true, payment: data.payment };
}

// ─── Demo / mock deposit state ───────────────────────────
// In-memory set of lease ids whose deposit was "paid" via the PAYMENTS_MOCK
// no-op flow (no real charge, no payments row). Lives only for the JS session
// (resets on reload) — enough to keep the demo consistent: pay → celebration →
// leases reflects PAID. The real-Supabase path (createPaymentIntent /
// confirm-payment / the payments table) is untouched by this.
const mockPaidLeases = new Set<string>();

export function markDepositPaidMock(leaseId: string): void {
  mockPaidLeases.add(leaseId);
}

export function isDepositPaidMock(leaseId: string): boolean {
  return mockPaidLeases.has(leaseId);
}

export async function fetchDepositPayment(
  leaseId: string,
): Promise<Payment | null> {
  const { data, error } = await (supabase.from("payments") as any)
    .select("*")
    .eq("lease_id", leaseId)
    .eq("payment_type", "deposit")
    .eq("status", "completed")
    .maybeSingle();

  if (error) {
    console.error("Error fetching deposit payment:", error);
    return null;
  }

  return data;
}
