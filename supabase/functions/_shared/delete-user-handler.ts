import {
  deletionBearer,
  deletionBody,
  deletionCorsHeaders,
  deletionJson,
} from "./deletion-http.ts";

export type DeleteUserDependencies = {
  getAuthUser(
    token: string,
  ): Promise<{ id: string; is_anonymous?: boolean } | null>;
  allowed(id: string): Promise<boolean>;
  signOut(token: string): Promise<void>;
  deleteUser(id: string): Promise<void>;
  cleanup(id: string): Promise<{ pending: boolean }>;
};
export function createDeleteUserHandler(deps: DeleteUserDependencies) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS")
      return new Response("ok", { headers: deletionCorsHeaders });
    if (req.method !== "POST")
      return deletionJson(405, { error: "Method not allowed" });
    const token = deletionBearer(req);
    if (!token) return deletionJson(401, { error: "Authentication required" });
    let actor;
    try {
      actor = await deps.getAuthUser(token);
    } catch {
      return deletionJson(503, { error: "Authentication service unavailable" });
    }
    if (!actor || actor.is_anonymous)
      return deletionJson(401, { error: "Authentication required" });
    let body;
    try {
      body = await deletionBody(req);
      if (Object.keys(body).some((key) => key !== "user_id"))
        throw new Error("Invalid body");
    } catch {
      return deletionJson(400, { error: "Invalid request body" });
    }
    if (body.user_id !== undefined && body.user_id !== actor.id)
      return deletionJson(403, {
        error: "You can only delete your own account",
      });
    try {
      if (!(await deps.allowed(actor.id)))
        return deletionJson(409, {
          error:
            "Lease or commission records must be reviewed before deleting this account",
        });
      await deps.signOut(token);
      await deps.deleteUser(actor.id);
    } catch {
      return deletionJson(500, {
        error: "Account could not be deleted. No photo cleanup was started.",
      });
    }
    let pending = true;
    try {
      pending = (await deps.cleanup(actor.id)).pending;
    } catch {
      /* Committed cleanup jobs remain retryable. */
    }
    return deletionJson(200, {
      message: "Account deleted",
      cleanup_pending: pending,
    });
  };
}
