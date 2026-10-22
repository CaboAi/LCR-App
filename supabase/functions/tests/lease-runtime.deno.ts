import assert from "node:assert/strict";
import { createLeaseExecutionHandler } from "../_shared/lease-handler.ts";
import { createLeaseDependencies } from "../_shared/lease-runtime.ts";

const owner = "10000000-0000-4000-8000-000000000001";
const agent = "10000000-0000-4000-8000-000000000002";
const outsider = "10000000-0000-4000-8000-000000000003";
const renter = "10000000-0000-4000-8000-000000000004";
const property = "20000000-0000-4000-8000-000000000001";
const lease = "30000000-0000-4000-8000-000000000001";
const origin = "https://kcabxjlytexswalqdvut.supabase.co";
const keys = [
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "LEASE_EXECUTION_MODE",
];
type Options = {
  actor?: string;
  enabled?: boolean;
  missingProperty?: boolean;
  missingRenter?: boolean;
  insertFailure?: boolean;
};
async function transport(options: Options) {
  const earliestDate = new Date().toISOString().split("T")[0];
  const previousFetch = globalThis.fetch;
  const previousEnv = keys.map((key) => Deno.env.get(key));
  [
    origin,
    "synthetic-public-key",
    "synthetic-server-key",
    options.enabled === false ? "" : "test",
  ].forEach((value, index) => Deno.env.set(keys[index], value));
  const calls: { path: string; method: string; body: unknown }[] = [];
  let inserted: Record<string, unknown> | undefined;
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    assert.equal(url.origin, origin);
    const raw = await request.text();
    const body = raw ? JSON.parse(raw) : null;
    calls.push({ path: url.pathname, method: request.method, body });
    if (url.pathname === "/auth/v1/user") {
      assert.equal(
        request.headers.get("Authorization"),
        "Bearer synthetic-user-token",
      );
      return json({ id: options.actor ?? owner, is_anonymous: false });
    }
    assert.equal(request.headers.get("apikey"), "synthetic-server-key");
    if (url.pathname === "/rest/v1/properties") {
      assert.equal(request.method, "GET");
      assert.equal(
        url.searchParams.get("select"),
        "id,landlord_id,agent_id,monthly_rent_mxn",
      );
      assert.equal(url.searchParams.get("id"), `eq.${property}`);
      return json(
        options.missingProperty
          ? []
          : [
              {
                id: property,
                landlord_id: owner,
                agent_id: agent,
                monthly_rent_mxn: 12000,
              },
            ],
      );
    }
    if (url.pathname === "/rest/v1/profiles") {
      assert.equal(request.method, "GET");
      assert.equal(url.searchParams.get("select"), "id");
      assert.equal(url.searchParams.get("id"), `eq.${renter}`);
      return json(options.missingRenter ? [] : [{ id: renter }]);
    }
    if (url.pathname === "/rest/v1/leases") {
      assert.equal(request.method, "POST");
      assert.equal(url.searchParams.get("select"), "*");
      assert.match(
        request.headers.get("Prefer") ?? "",
        /return=representation/,
      );
      assert.deepEqual(Object.keys(body).sort(), [
        "end_date",
        "monthly_rent",
        "property_id",
        "renter_id",
        "start_date",
        "status",
      ]);
      assert.equal(body.property_id, property);
      assert.equal(body.renter_id, renter);
      assert.equal(body.monthly_rent, 12000);
      assert.equal(body.status, "sent_for_signature");
      assert.match(body.start_date, /^\d{4}-\d{2}-\d{2}$/);
      assert.match(body.end_date, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(body.start_date >= earliestDate);
      assert.ok(body.start_date <= new Date().toISOString().split("T")[0]);
      const expectedEnd = new Date(`${body.start_date}T00:00:00.000Z`);
      expectedEnd.setUTCFullYear(expectedEnd.getUTCFullYear() + 1);
      assert.equal(body.end_date, expectedEnd.toISOString().split("T")[0]);
      inserted = body;
      return options.insertFailure
        ? json(
            { code: "XX000", message: "synthetic-private-database-detail" },
            500,
          )
        : json({ id: lease, ...body, signature_consent_version: null }, 201);
    }
    throw new Error(`Unexpected synthetic transport path: ${url.pathname}`);
  };
  try {
    const handler = createLeaseExecutionHandler(createLeaseDependencies());
    const result = await handler(
      new Request("https://synthetic.invalid/lease-execution", {
        method: "POST",
        headers: {
          Authorization: "Bearer synthetic-user-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          property_id: property,
          renter_id: renter,
          landlord_id: outsider,
          monthly_rent: 1,
          status: "active",
          start_date: "1900-01-01",
          end_date: "1900-01-02",
        }),
      }),
    );
    return {
      status: result.status,
      body: await result.json(),
      calls,
      inserted,
    };
  } finally {
    globalThis.fetch = previousFetch;
    keys.forEach((key, index) => {
      const value = previousEnv[index];
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    });
  }
}

for (const actor of [owner, agent]) {
  Deno.test(
    `lease runtime authorizes ${actor === owner ? "owner" : "assigned agent"} and sends server-derived typed insert`,
    async () => {
      const result = await transport({ actor });
      assert.equal(result.status, 200);
      assert.equal(result.body.lease.id, lease);
      assert.equal(result.body.lease.status, "sent_for_signature");
      assert.equal(result.body.lease.monthly_rent, 12000);
      assert.deepEqual(
        result.calls.map((call) => call.path),
        [
          "/auth/v1/user",
          "/rest/v1/properties",
          "/rest/v1/profiles",
          "/rest/v1/leases",
        ],
      );
    },
  );
}
Deno.test(
  "lease runtime rejects outsider before renter lookup or insert",
  async () => {
    const result = await transport({ actor: outsider });
    assert.equal(result.status, 403);
    assert.deepEqual(
      result.calls.map((call) => call.path),
      ["/auth/v1/user", "/rest/v1/properties"],
    );
  },
);
Deno.test(
  "lease runtime disabled gate prevents all privileged queries",
  async () => {
    const result = await transport({ enabled: false });
    assert.equal(result.status, 503);
    assert.deepEqual(
      result.calls.map((call) => call.path),
      ["/auth/v1/user"],
    );
  },
);
for (const options of [{ missingProperty: true }, { missingRenter: true }]) {
  Deno.test(
    `lease runtime missing ${options.missingProperty ? "property" : "renter"} never inserts`,
    async () => {
      const result = await transport(options);
      assert.equal(result.status, 404);
      assert.equal(result.inserted, undefined);
      assert.equal(
        result.calls.some((call) => call.method === "POST"),
        false,
      );
    },
  );
}
Deno.test(
  "lease runtime hides database errors from insert response",
  async () => {
    const result = await transport({ insertFailure: true });
    assert.equal(result.status, 500);
    assert.deepEqual(result.body, { error: "Unable to create lease" });
  },
);
