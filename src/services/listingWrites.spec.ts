import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { Database, PropertyInsert } from "../types/database";
import { insertListing, updateListing } from "./listingWrites";

const listingId = "20000000-0000-4000-8000-000000000001";
const ownerId = "10000000-0000-4000-8000-000000000001";
const listing: PropertyInsert = {
  id: listingId,
  landlord_id: ownerId,
  status: "paused",
  photos: [],
  address: "Calle Marina",
  city: "Cabo",
  property_type: "apartment",
  bedrooms: 1,
  bathrooms: 1,
  monthly_rent_mxn: 15000,
};
function fixture(returned: unknown, status = 200) {
  const requests: { method: string; url: URL; body: unknown }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    requests.push({
      method: request.method,
      url: new URL(request.url),
      body: await request.json(),
    });
    return new Response(JSON.stringify(returned), {
      status,
      headers: { "content-type": "application/json" },
    });
  };
  const client = createClient<Database>(
    "https://example.invalid",
    "synthetic-key",
    {
      global: { fetch: fetcher },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  return { client, requests };
}

describe("listing writes", () => {
  test("creates the intended paused listing and requests its id", async () => {
    const f = fixture({ id: listingId }, 201);
    await insertListing(f.client, listingId, listing);
    assert.equal(f.requests.length, 1);
    assert.equal(f.requests[0].method, "POST");
    assert.equal(f.requests[0].url.pathname, "/rest/v1/properties");
    assert.equal(f.requests[0].url.searchParams.get("select"), "id");
    assert.deepEqual(f.requests[0].body, listing);
  });
  test("updates only the requested listing and returns its id", async () => {
    const f = fixture({ id: listingId });
    const updates = {
      photos: ["https://example.invalid/photo.jpg"],
      status: "active" as const,
    };
    await updateListing(f.client, listingId, updates);
    assert.equal(f.requests.length, 1);
    assert.equal(f.requests[0].method, "PATCH");
    assert.equal(f.requests[0].url.searchParams.get("id"), `eq.${listingId}`);
    assert.equal(f.requests[0].url.searchParams.get("select"), "id");
    assert.deepEqual(f.requests[0].body, updates);
  });
  for (const [label, returned, status] of [
    ["wrong id", { id: ownerId }, 200],
    ["empty row", null, 200],
    ["provider error", { message: "denied" }, 403],
  ] as const) {
    test(`rejects ${label} when saving`, async () => {
      const f = fixture(returned, status);
      await assert.rejects(updateListing(f.client, listingId, { photos: [] }));
    });
  }
});
