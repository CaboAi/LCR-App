import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createLeaseExecutionHandler,
  isTestLeaseExecutionMode,
} from "../_shared/lease-handler.ts";
import type { LeaseDependencies } from "../_shared/lease-handler.ts";

const ids = {
  renter: "10000000-0000-4000-8000-000000000001",
  owner: "10000000-0000-4000-8000-000000000002",
  outsider: "10000000-0000-4000-8000-000000000003",
  agent: "10000000-0000-4000-8000-000000000004",
  otherAgent: "10000000-0000-4000-8000-000000000005",
  lease: "20000000-0000-4000-8000-000000000001",
  property: "40000000-0000-4000-8000-000000000001",
  otherProperty: "40000000-0000-4000-8000-000000000002",
};
const validBody = { property_id: ids.property, renter_id: ids.renter };
const internalDetail = "sensitive_internal_database_detail";

type FixtureOptions = {
  actor?: string;
  anonymous?: boolean;
  authThrows?: boolean;
  executionEnabled?: boolean;
  assignedAgent?: string | null;
  rent?: unknown;
  missingRenter?: boolean;
  failure?: "properties" | "profiles" | "leases";
};
type Query = {
  table: string;
  columns: string | undefined;
  filters: Map<string, unknown>;
};

function fixture(options: FixtureOptions = {}) {
  const calls = {
    auth: [] as string[],
    admin: 0,
    queries: [] as Query[],
    writes: [] as { operation: string; payload: unknown }[],
  };
  const property = {
    id: ids.property,
    landlord_id: ids.owner,
    agent_id: options.assignedAgent ?? null,
    monthly_rent_mxn: options.rent === undefined ? 12000 : options.rent,
  };
  const admin = {
    from(table: string) {
      const query: Query = { table, columns: undefined, filters: new Map() };
      calls.queries.push(query);
      let payload: unknown;
      const result = () => {
        if (options.failure === table) {
          return {
            data: null,
            error: { code: "XX000", message: internalDetail },
          };
        }
        if (table === "properties") {
          return {
            data: query.filters.get("id") === ids.property ? property : null,
            error: null,
          };
        }
        if (table === "profiles") {
          return {
            data:
              query.filters.get("id") === ids.renter && !options.missingRenter
                ? { id: ids.renter }
                : null,
            error: null,
          };
        }
        if (table === "leases") {
          return {
            data: {
              id: ids.lease,
              ...(typeof payload === "object" ? payload : {}),
            },
            error: null,
          };
        }
        throw new Error(`Unexpected synthetic table: ${table}`);
      };
      const builder = {
        select(columns?: string) {
          query.columns = columns;
          return builder;
        },
        eq(column: string, value: unknown) {
          query.filters.set(column, value);
          return builder;
        },
        insert(value: unknown) {
          payload = value;
          calls.writes.push({ operation: "insert", payload });
          return builder;
        },
        upsert(value: unknown) {
          payload = value;
          calls.writes.push({ operation: "upsert", payload });
          return builder;
        },
        single: async () => result(),
        maybeSingle: async () => result(),
      };
      return builder;
    },
  };
  const deps: LeaseDependencies = {
    async getAuthUser(token) {
      calls.auth.push(token);
      if (options.authThrows) throw new Error("Synthetic Auth service outage");
      if (token !== "valid-user-token") return null;
      return {
        id: options.actor ?? ids.owner,
        is_anonymous: options.anonymous ?? false,
      };
    },
    getAdminClient() {
      calls.admin += 1;
      return admin as unknown as ReturnType<
        LeaseDependencies["getAdminClient"]
      >;
    },
    executionEnabled: options.executionEnabled ?? true,
  };
  return { deps, calls };
}

function request(
  body: unknown = validBody,
  authorization: string | null = "Bearer valid-user-token",
) {
  return new Request("https://synthetic.invalid/lease-execution", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authorization ? { Authorization: authorization } : {}),
    },
    body: JSON.stringify(body),
  });
}

function noWrites(context: ReturnType<typeof fixture>) {
  assert.deepEqual(
    context.calls.writes,
    [],
    "Rejected requests must never attempt a lease write",
  );
}

function noPrivilegedAccess(context: ReturnType<typeof fixture>) {
  assert.equal(
    context.calls.admin,
    0,
    "No privileged client before auth, body and execution gate pass",
  );
  assert.deepEqual(context.calls.queries, []);
  noWrites(context);
}

test("lease-execution: browser OPTIONS succeeds without authentication or privileged access", async () => {
  const context = fixture();
  const response = await createLeaseExecutionHandler(context.deps)(
    new Request("https://synthetic.invalid/lease-execution", {
      method: "OPTIONS",
    }),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(context.calls.auth, []);
  noPrivilegedAccess(context);
});

for (const method of ["GET", "PUT", "DELETE"]) {
  test(`lease-execution: rejects ${method} before authentication or privileged access`, async () => {
    const context = fixture();
    const response = await createLeaseExecutionHandler(context.deps)(
      new Request("https://synthetic.invalid/lease-execution", { method }),
    );
    assert.equal(response.status, 405);
    assert.deepEqual(context.calls.auth, []);
    noPrivilegedAccess(context);
  });
}

for (const [label, authorization] of [
  ["missing", null],
  ["wrong scheme", "Basic abc"],
  ["empty bearer", "Bearer"],
  ["multiple tokens", "Bearer valid-user-token extra"],
  ["invalid", "Bearer invalid-token"],
  ["expired", "Bearer expired-token"],
  ["anonymous project key", "Bearer anon-project-key"],
  ["service project key", "Bearer service-project-key"],
] as const) {
  test(`lease-execution: rejects ${label} authentication`, async () => {
    const context = fixture();
    const response = await createLeaseExecutionHandler(context.deps)(
      request(validBody, authorization),
    );
    assert.equal(response.status, 401);
    noPrivilegedAccess(context);
  });
}

test("lease-execution: anonymous Auth user is rejected before privileged access", async () => {
  const context = fixture({ anonymous: true });
  const response = await createLeaseExecutionHandler(context.deps)(request());
  assert.equal(response.status, 401);
  noPrivilegedAccess(context);
});

test("lease-execution: Auth lookup failure is unavailable without privileged access", async () => {
  const context = fixture({ authThrows: true });
  const response = await createLeaseExecutionHandler(context.deps)(request());
  assert.equal(response.status, 503);
  noPrivilegedAccess(context);
});

for (const body of [
  null,
  [],
  "text",
  {},
  { property_id: ids.property },
  { renter_id: ids.renter },
  { ...validBody, property_id: "invalid" },
  { ...validBody, renter_id: "invalid" },
]) {
  test(`lease-execution: invalid body ${JSON.stringify(body)} fails before disabled gate`, async () => {
    const context = fixture({ executionEnabled: false });
    const response = await createLeaseExecutionHandler(context.deps)(
      request(body),
    );
    assert.equal(response.status, 400);
    noPrivilegedAccess(context);
  });
}

test("lease-execution: malformed JSON fails before disabled gate", async () => {
  const context = fixture({ executionEnabled: false });
  const response = await createLeaseExecutionHandler(context.deps)(
    new Request("https://synthetic.invalid/lease-execution", {
      method: "POST",
      headers: {
        Authorization: "Bearer valid-user-token",
        "Content-Type": "application/json",
      },
      body: "{",
    }),
  );
  assert.equal(response.status, 400);
  noPrivilegedAccess(context);
});

test("lease-execution: disabled execution gives the exact disabled response without privileged access", async () => {
  const context = fixture({ executionEnabled: false });
  const response = await createLeaseExecutionHandler(context.deps)(request());
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    error: "Lease execution is disabled",
  });
  assert.deepEqual(context.calls.auth, ["valid-user-token"]);
  noPrivilegedAccess(context);
});

for (const [label, actor, body, assignedAgent] of [
  ["renter", ids.renter, validBody, null],
  ["outsider", ids.outsider, validBody, null],
  ["unassigned agent", ids.agent, validBody, null],
  ["different assigned agent", ids.agent, validBody, ids.otherAgent],
  [
    "forged owner and role",
    ids.outsider,
    {
      ...validBody,
      role: "landlord",
      landlord_id: ids.owner,
      user_id: ids.owner,
    },
    null,
  ],
  [
    "forged agent assignment",
    ids.outsider,
    { ...validBody, agent_id: ids.outsider, role: "agent" },
    null,
  ],
] as const) {
  test(`lease-execution: ${label} cannot create a lease and cannot query renter details`, async () => {
    const context = fixture({ actor, assignedAgent });
    const response = await createLeaseExecutionHandler(context.deps)(
      request(body),
    );
    assert.equal(response.status, 403);
    assert.deepEqual(
      context.calls.queries.map((query) => query.table),
      ["properties"],
    );
    noWrites(context);
  });
}

test("lease-execution: unknown property is not found, with the requested ID used as a filter", async () => {
  const context = fixture();
  const response = await createLeaseExecutionHandler(context.deps)(
    request({ ...validBody, property_id: ids.otherProperty }),
  );
  assert.equal(response.status, 404);
  assert.deepEqual(
    context.calls.queries.map((query) => [query.table, [...query.filters]]),
    [["properties", [["id", ids.otherProperty]]]],
  );
  noWrites(context);
});

for (const rent of [0, -1, NaN, Infinity, -Infinity, null, "not-a-number"]) {
  test(`lease-execution: nonpositive/nonfinite server rent ${String(rent)} is rejected`, async () => {
    const context = fixture({ rent });
    const response = await createLeaseExecutionHandler(context.deps)(request());
    assert.equal(response.status, 409);
    noWrites(context);
  });
}

test("lease-execution: missing renter is not found after owner authorization", async () => {
  const context = fixture({ missingRenter: true });
  const response = await createLeaseExecutionHandler(context.deps)(request());
  assert.equal(response.status, 404);
  assert.deepEqual(
    context.calls.queries.map((query) => [query.table, [...query.filters]]),
    [
      ["properties", [["id", ids.property]]],
      ["profiles", [["id", ids.renter]]],
    ],
  );
  noWrites(context);
});

for (const failure of ["properties", "profiles", "leases"] as const) {
  test(`lease-execution: ${failure} database error is generic`, async () => {
    const context = fixture({ failure });
    const response = await createLeaseExecutionHandler(context.deps)(request());
    assert.equal(response.status, 500);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(!JSON.stringify(body).includes(internalDetail));
    if (failure !== "leases") noWrites(context);
    else
      assert.equal(
        context.calls.writes.length,
        1,
        "A failed insert must not be retried through another write path",
      );
  });
}

for (const [label, actor, assignedAgent] of [
  ["owner", ids.owner, null],
  ["assigned agent", ids.agent, ids.agent],
] as const) {
  test(`lease-execution: authorized ${label} inserts only server-derived lease fields`, async () => {
    const context = fixture({ actor, assignedAgent });
    const before = new Date().toISOString().slice(0, 10);
    const response = await createLeaseExecutionHandler(context.deps)(
      request({
        ...validBody,
        id: ids.lease,
        role: "landlord",
        landlord_id: ids.outsider,
        agent_id: ids.outsider,
        monthly_rent: 1,
        deposit_amount: 1,
        status: "active",
        start_date: "1900-01-01",
        end_date: "2999-01-01",
        signed_pdf_url: "https://synthetic.invalid/forged.pdf",
      }),
    );
    const after = new Date().toISOString().slice(0, 10);
    assert.equal(response.status, 200);
    assert.deepEqual(context.calls.auth, ["valid-user-token"]);
    assert.equal(context.calls.admin, 1);
    assert.deepEqual(
      context.calls.queries.map((query) => query.table),
      ["properties", "profiles", "leases"],
    );
    const propertyQuery = context.calls.queries[0];
    assert.equal(
      propertyQuery.columns?.replace(/\s/g, ""),
      "id,landlord_id,agent_id,monthly_rent_mxn",
    );
    assert.deepEqual([...propertyQuery.filters], [["id", ids.property]]);
    assert.equal(context.calls.queries[1].columns, "id");
    assert.deepEqual(
      [...context.calls.queries[1].filters],
      [["id", ids.renter]],
    );
    assert.equal(context.calls.writes.length, 1);
    assert.equal(context.calls.writes[0].operation, "insert");
    const inserted = context.calls.writes[0].payload as Record<string, unknown>;
    assert.ok([before, after].includes(String(inserted.start_date)));
    const end = new Date(`${inserted.start_date}T00:00:00.000Z`);
    end.setUTCFullYear(end.getUTCFullYear() + 1);
    assert.deepEqual(inserted, {
      property_id: ids.property,
      renter_id: ids.renter,
      monthly_rent: 12000,
      deposit_amount: 12000,
      status: "sent_for_signature",
      start_date: inserted.start_date,
      end_date: end.toISOString().slice(0, 10),
    });
    assert.deepEqual(await response.json(), {
      message: "Lease sent for signature successfully",
      lease: { id: ids.lease, ...inserted },
    });
  });
}

const demoUrl = "https://kcabxjlytexswalqdvut.supabase.co";
for (const [label, mode, url, expected] of [
  ["exact test mode and approved demo", "test", demoUrl, true],
  ["missing mode", undefined, demoUrl, false],
  ["missing URL", "test", undefined, false],
  ["live mode", "live", demoUrl, false],
  ["production mode", "production", demoUrl, false],
  ["boolean-like mode", "true", demoUrl, false],
  ["uppercase mode", "TEST", demoUrl, false],
  ["uppercase host", "test", demoUrl.toUpperCase(), false],
  ["old project", "test", "https://shwrezrpzwskekiazfbh.supabase.co", false],
  ["arbitrary host", "test", "https://synthetic.invalid", false],
  ["URL path", "test", `${demoUrl}/rest/v1`, false],
  ["trailing slash", "test", `${demoUrl}/`, false],
] as const) {
  test(`lease execution test gate: ${label}`, () => {
    assert.equal(isTestLeaseExecutionMode(mode, url), expected);
  });
}
