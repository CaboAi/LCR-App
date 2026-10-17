import type { cleanupDependencies } from "../_shared/deletion-runtime.ts";

// Derive the client from the production injection boundary. A standalone typed
// SDK fixture would keep passing if the actual adapter reverted to an untyped client.
type RuntimeAdmin = ReturnType<
  NonNullable<Parameters<typeof cleanupDependencies>[0]>
>;

// Checked by the Edge check task, never invoked: these are compile-time RPC
// contracts, so they need no credentials, environment access, or network access.
export async function deletionRpcContracts(client: RuntimeAdmin) {
  const id = "10000000-0000-4000-8000-000000000001";
  const claim = await client.rpc("claim_photo_cleanup", {
    p_property_id: id,
    p_owner_id: id,
  });
  const row = claim.data?.[0];
  if (row) {
    const shape: {
      id: string;
      claim_token: string;
      bucket: string;
      prefix: string;
    } = row;
    // @ts-expect-error The claim RPC returns identifiers, not numeric counters.
    const numericId: number = row.id;
    // @ts-expect-error Unknown response fields must not escape as implicitly unchecked values.
    const missing: string = row.unknown_cleanup_field;
    void [shape, numericId, missing];
  }
  const paths = await client.rpc("photo_cleanup_paths", {
    p_job_id: id,
    p_claim_token: id,
  });
  const names: string[] | undefined = paths.data?.map((path) => path.path);
  // @ts-expect-error Enumeration returns path rows, not a count.
  const pathCount: number = paths.data;
  const pending = await client.rpc("photo_cleanup_pending", {});
  const finished = await client.rpc("finish_photo_cleanup", {
    p_job_id: id,
    p_claim_token: id,
    p_failed: false,
  });
  const allowed = await client.rpc("account_deletion_allowed", {
    p_user_id: id,
  });
  const flags: (boolean | null)[] = [pending.data, finished.data, allowed.data];
  void [names, pathCount, flags];

  // Intentional negative contracts: each directive must consume a real diagnostic.
  // @ts-expect-error A misspelled privileged RPC is not part of the generated schema.
  client.rpc("claim_photo_cleanupp", {});
  // @ts-expect-error UUID arguments cannot be numbers.
  client.rpc("claim_photo_cleanup", { p_owner_id: 42 });
  // @ts-expect-error The SQL RPC does not accept an arbitrary storage prefix.
  client.rpc("claim_photo_cleanup", { p_prefix: "other-owner/" });
  // @ts-expect-error Claim-token and job-ID arguments are required for acknowledgement.
  client.rpc("finish_photo_cleanup", {});
  client.rpc("finish_photo_cleanup", {
    p_job_id: id,
    p_claim_token: id,
    // @ts-expect-error Retry status is a boolean rather than a string.
    p_failed: "false",
  });
}
