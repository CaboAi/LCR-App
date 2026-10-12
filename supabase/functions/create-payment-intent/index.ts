import { createPaymentIntentHandler } from "../_shared/payment-handlers.ts";
import { createPaymentDependencies } from "../_shared/payment-runtime.ts";

Deno.serve(createPaymentIntentHandler(createPaymentDependencies()));
