import { createLeaseExecutionHandler } from "../_shared/lease-handler.ts";
import { createLeaseDependencies } from "../_shared/lease-runtime.ts";

Deno.serve(createLeaseExecutionHandler(createLeaseDependencies()));
