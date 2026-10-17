import {
  deletionBearer,
  deletionBody,
  deletionCorsHeaders,
  deletionId,
  deletionJson,
} from "./deletion-http.ts";

import type { Database as GeneratedDatabase } from "../../../src/types/database.generated.ts";

// RPC transport fields stay raw until the existing job checks below validate
// UUIDs, bucket, and canonical prefix before any Storage call.
export type CleanupJob =
  GeneratedDatabase["public"]["Functions"]["claim_photo_cleanup"]["Returns"][number];
export type CleanupDependencies = {
  authenticate(token: string): Promise<{ id: string } | "worker" | null>;
  claim(
    propertyId: string | null,
    ownerId: string | null,
  ): Promise<CleanupJob | null>;
  pending(propertyId: string | null, ownerId: string | null): Promise<boolean>;
  paths(job: CleanupJob): Promise<string[]>;
  remove(job: CleanupJob, paths: string[]): Promise<void>;
  finish(job: CleanupJob): Promise<boolean>;
  retry(job: CleanupJob): Promise<void>;
};
export function createPhotoCleanupHandler(deps: CleanupDependencies) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS")
      return new Response("ok", { headers: deletionCorsHeaders });
    if (req.method !== "POST")
      return deletionJson(405, { error: "Method not allowed" });
    const token = deletionBearer(req);
    if (!token) return deletionJson(401, { error: "Authentication required" });
    let actor;
    try {
      actor = await deps.authenticate(token);
    } catch {
      return deletionJson(503, { error: "Authentication service unavailable" });
    }
    if (!actor) return deletionJson(401, { error: "Authentication required" });
    let propertyId: string | null;
    try {
      const body = await deletionBody(req);
      if (Object.keys(body).some((key) => key !== "property_id"))
        throw new Error("Invalid body");
      propertyId =
        body.property_id === undefined ? null : (body.property_id as string);
      if (
        (propertyId !== null && !deletionId(propertyId)) ||
        (actor !== "worker" && propertyId === null)
      )
        throw new Error("Invalid body");
    } catch {
      return deletionJson(400, {
        error: "Valid property_id required for user requests",
      });
    }
    try {
      const result = await processPhotoCleanup(
        deps,
        propertyId,
        actor === "worker" ? null : actor.id,
      );
      return deletionJson(result.pending ? 202 : 200, result);
    } catch {
      return deletionJson(503, { error: "Cleanup temporarily unavailable" });
    }
  };
}
export async function processPhotoCleanup(
  deps: CleanupDependencies,
  propertyId: string | null,
  ownerId: string | null,
) {
  let processed = 0;
  for (let jobs = 0; jobs < 5; jobs++) {
    const job = await deps.claim(propertyId, ownerId);
    if (!job)
      return { processed, pending: await deps.pending(propertyId, ownerId) };
    try {
      const uuid =
        "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
      const expectedPrefix =
        job.bucket === "property-photos"
          ? new RegExp(`^${uuid}/${uuid}/$`)
          : job.bucket === "avatars"
            ? new RegExp(`^${uuid}/$`)
            : null;
      if (
        !deletionId(job.id) ||
        !deletionId(job.claim_token) ||
        !expectedPrefix?.test(job.prefix)
      )
        throw new Error("Invalid cleanup job");
      for (let batches = 0; batches < 10; batches++) {
        const paths = await deps.paths(job);
        if (paths.length === 0) break;
        if (
          paths.length > 200 ||
          paths.some(
            (path) =>
              typeof path !== "string" ||
              !path.startsWith(job.prefix) ||
              path.includes("\\") ||
              path
                .slice(job.prefix.length)
                .split("/")
                .some((part) => !part || part === "." || part === ".."),
          )
        )
          throw new Error("Invalid cleanup paths");
        await deps.remove(job, paths);
      }
      if (!(await deps.finish(job))) return { processed, pending: true };
      processed++;
    } catch {
      try {
        await deps.retry(job);
      } catch {
        /* The expiring database claim remains recoverable. */
      }
      return { processed, pending: true };
    }
  }
  // Keep each invocation bounded. A later worker drains any remaining jobs.
  return { processed, pending: true };
}
