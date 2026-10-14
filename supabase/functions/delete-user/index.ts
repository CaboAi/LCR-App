import { createDeleteUserHandler } from "../_shared/delete-user-handler.ts";
import { deleteUserDependencies } from "../_shared/deletion-runtime.ts";

Deno.serve(createDeleteUserHandler(deleteUserDependencies()));
