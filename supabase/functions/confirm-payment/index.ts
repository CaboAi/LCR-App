import { confirmPaymentHandler } from "../_shared/payment-handlers.ts";
import { createPaymentDependencies } from "../_shared/payment-runtime.ts";

Deno.serve(confirmPaymentHandler(createPaymentDependencies()));
