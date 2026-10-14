import { createPhotoCleanupHandler } from "../_shared/photo-cleanup-handler.ts";
import { cleanupDependencies } from "../_shared/deletion-runtime.ts";

Deno.serve(createPhotoCleanupHandler(cleanupDependencies()));
