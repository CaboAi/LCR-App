import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { deleteListing } from "./listingDeletion";

const propertyId = "40000000-0000-4000-8000-000000000001";
function fixture(
  rows: unknown[],
  options: {
    deleteError?: boolean;
    cleanupError?: boolean;
    cleanupPending?: boolean;
  } = {},
) {
  const requests: { method: string; path: string; body: string | undefined }[] =
    [];
  const client = createClient<Database>(
    "https://example.invalid",
    "synthetic-public-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => {
          const url = new URL(String(input));
          requests.push({
            method: init?.method ?? "GET",
            path: url.pathname + url.search,
            body: typeof init?.body === "string" ? init.body : undefined,
          });
          const deletion = url.pathname === "/rest/v1/properties";
          return new Response(
            JSON.stringify(
              deletion
                ? options.deleteError
                  ? { message: "Lease restricts deletion" }
                  : rows.length === 0
                    ? {
                        code: "PGRST116",
                        details: "The result contains 0 rows",
                        message:
                          "JSON object requested, multiple (or no) rows returned",
                      }
                    : rows[0]
                : { pending: options.cleanupPending ?? false },
            ),
            {
              status: deletion
                ? options.deleteError
                  ? 409
                  : rows.length === 0
                    ? 406
                    : 200
                : options.cleanupError
                  ? 503
                  : 200,
              headers: { "Content-Type": "application/json" },
            },
          );
        },
      },
    },
  );
  return { client, requests };
}
test("zero-row listing delete is failure and never requests photo cleanup", async () => {
  const f = fixture([]);
  assert.equal((await deleteListing(f.client, propertyId)).success, false);
  assert.equal(f.requests.length, 1);
});
test("lease-restricted listing deletion never requests photo cleanup", async () => {
  const f = fixture([], { deleteError: true });
  assert.equal((await deleteListing(f.client, propertyId)).success, false);
  assert.equal(f.requests.length, 1);
});
test("confirmed listing deletion requests cleanup with only its property ID", async () => {
  const f = fixture([{ id: propertyId }]);
  assert.deepEqual(await deleteListing(f.client, propertyId), {
    success: true,
    cleanupPending: false,
  });
  assert.equal(f.requests[0].method, "DELETE");
  assert.ok(f.requests[0].path.includes(`id=eq.${propertyId}`));
  assert.deepEqual(f.requests[1], {
    method: "POST",
    path: "/functions/v1/delete-property-photos",
    body: JSON.stringify({ property_id: propertyId }),
  });
});
for (const options of [{ cleanupError: true }, { cleanupPending: true }])
  test(`committed deletion stays successful while durable cleanup is pending ${JSON.stringify(options)}`, async () => {
    const f = fixture([{ id: propertyId }], options);
    assert.deepEqual(await deleteListing(f.client, propertyId), {
      success: true,
      cleanupPending: true,
    });
  });
