import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { Database, RatingInsert } from "../types/database";
import { loadAgentCommissions } from "./commissionQueries";
import { submitReview } from "./reviewWrites";

function fixture(data: unknown, status = 200) {
  const requests: { method: string; url: URL; body: unknown }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const body = await request.text();
    requests.push({
      method: request.method,
      url: new URL(request.url),
      body: body ? JSON.parse(body) : null,
    });
    return new Response(status === 204 ? null : JSON.stringify(data), {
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

describe("commission and review operations", () => {
  test("commission query selects the signed-in agent's lease records", async () => {
    const f = fixture([
      {
        id: "commission",
        leases: {
          renter_id: "renter",
          properties: { address: "Calle", city: "Cabo" },
        },
      },
    ]);
    const rows = await loadAgentCommissions(f.client, "agent-id");
    assert.equal(rows[0].id, "commission");
    assert.equal(f.requests[0].method, "GET");
    assert.equal(f.requests[0].url.searchParams.get("agent_id"), "eq.agent-id");
    assert.match(
      f.requests[0].url.searchParams.get("select") ?? "",
      /leases!inner\(\*,properties!inner\(address,city\)\)/,
    );
  });
  test("commission query propagates an access error", async () => {
    const f = fixture({ message: "denied" }, 403);
    await assert.rejects(loadAgentCommissions(f.client, "agent-id"), {
      message: "denied",
    });
  });
  for (const [label, rating] of [
    [
      "property",
      {
        rater_id: "renter",
        property_id: "property",
        category: "property",
        rating: 5,
        comment: null,
      },
    ],
    [
      "renter",
      {
        rater_id: "owner",
        renter_id: "renter",
        category: "renter",
        rating: 4,
        comment: "Good",
      },
    ],
  ] as [string, RatingInsert][]) {
    test(`sends the ${label} review payload`, async () => {
      const f = fixture(null, 204);
      await submitReview(f.client, rating);
      assert.equal(f.requests[0].method, "POST");
      assert.equal(f.requests[0].url.pathname, "/rest/v1/ratings");
      assert.deepEqual(f.requests[0].body, rating);
    });
  }
  test("review insert propagates provider rejection", async () => {
    const f = fixture({ message: "denied" }, 403);
    await assert.rejects(
      submitReview(f.client, {
        rater_id: "renter",
        category: "property",
        rating: 5,
      }),
      { message: "denied" },
    );
  });
});
