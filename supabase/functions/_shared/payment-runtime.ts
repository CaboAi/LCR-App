import { createClient } from "npm:@supabase/supabase-js@2.95.3";
import Stripe from "npm:stripe@14.25.0";
import { isTestPaymentMode } from "./payment-handlers.ts";
import type { PaymentDependencies } from "./payment-handlers.ts";

function required(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error("Payment service configuration unavailable");
  return value;
}

const authOptions = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};

export function createPaymentDependencies(): PaymentDependencies {
  return {
    async getAuthUser(token) {
      const auth = createClient(
        required("SUPABASE_URL"),
        required("SUPABASE_ANON_KEY"),
        { auth: authOptions },
      );
      const { data, error } = await auth.auth.getUser(token);
      if (error) return null;
      return data.user;
    },
    getAdminClient() {
      return createClient(
        required("SUPABASE_URL"),
        required("SUPABASE_SERVICE_ROLE_KEY"),
        { auth: authOptions },
      );
    },
    getStripe() {
      const key = required("STRIPE_SECRET_KEY");
      if (!isTestPaymentMode(Deno.env.get("PAYMENTS_MODE"), key)) {
        throw new Error("Payment collection is disabled");
      }
      return new Stripe(key, {
        apiVersion: "2023-10-16",
        httpClient: Stripe.createFetchHttpClient(),
      });
    },
    // Collection stays closed unless an operator explicitly configures test mode.
    collectionEnabled: isTestPaymentMode(
      Deno.env.get("PAYMENTS_MODE"),
      Deno.env.get("STRIPE_SECRET_KEY"),
    ),
  };
}
