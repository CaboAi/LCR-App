import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { loadLandlordLeases, loadRenterLeases } from "./leaseQueries";

const owner = "owner-id";
function fixture(data: unknown, status = 200) {
  const requests: URL[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    requests.push(new URL(request.url));
    return new Response(JSON.stringify(data), {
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

describe("lease dashboard queries", () => {
  test("owner view retains only owner or assigned-agent properties", async () => {
    const f = fixture([
      { id: "owned", properties: { landlord_id: owner, agent_id: null } },
      { id: "assigned", properties: { landlord_id: "other", agent_id: owner } },
      { id: "outsider", properties: { landlord_id: "other", agent_id: null } },
      { id: "hidden", properties: null },
    ]);
    const rows = await loadLandlordLeases(f.client, owner);
    assert.deepEqual(
      rows.map((row) => row.id),
      ["owned", "assigned"],
    );
    assert.equal(f.requests[0].pathname, "/rest/v1/leases");
    assert.equal(f.requests[0].searchParams.get("order"), "created_at.desc");
    assert.match(
      f.requests[0].searchParams.get("select") ?? "",
      /properties:property_id\(id,address,city,landlord_id,agent_id\)/,
    );
  });
  test("renter view requests leases for the specified renter", async () => {
    const f = fixture([{ id: "lease" }]);
    const rows = await loadRenterLeases(f.client, "renter-id");
    assert.deepEqual(
      rows.map((row) => row.id),
      ["lease"],
    );
    assert.equal(f.requests[0].searchParams.get("renter_id"), "eq.renter-id");
    assert.equal(f.requests[0].searchParams.get("order"), "created_at.desc");
  });
  for (const [label, operation] of [
    ["owner", loadLandlordLeases],
    ["renter", loadRenterLeases],
  ] as const) {
    test(`${label} view propagates query failures`, async () => {
      const f = fixture({ message: "query denied" }, 403);
      await assert.rejects(operation(f.client, owner), {
        message: "query denied",
      });
    });
  }
});
