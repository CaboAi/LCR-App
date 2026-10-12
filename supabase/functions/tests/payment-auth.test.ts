import assert from "node:assert/strict";
import { test } from "node:test";
import {
  confirmPaymentHandler,
  createPaymentIntentHandler,
  isTestPaymentMode,
} from "../_shared/payment-handlers.ts";
import type { PaymentDependencies } from "../_shared/payment-handlers.ts";

const ids = {
  renter: "10000000-0000-4000-8000-000000000001",
  owner: "10000000-0000-4000-8000-000000000002",
  outsider: "10000000-0000-4000-8000-000000000003",
  lease: "20000000-0000-4000-8000-000000000001",
  otherLease: "20000000-0000-4000-8000-000000000002",
  payment: "30000000-0000-4000-8000-000000000001",
  property: "40000000-0000-4000-8000-000000000001",
};
const intentId = "pi_testA";

type FixtureOptions = {
  actor?: string;
  anonymous?: boolean;
  collectionEnabled?: boolean;
  leaseRenter?: string;
  paymentPayer?: string;
  paymentRecipient?: string;
  paymentIntent?: string;
  leaseStatus?: string | null;
  paymentStatus?: string;
  authThrows?: boolean;
  leaseActivation?: "no-row" | "error";
};

function fixture(options: FixtureOptions = {}) {
  const calls = {
    auth: [] as string[],
    admin: 0,
    stripe: 0,
    stripeCalls: [] as { operation: string; value: unknown }[],
    writes: [] as { table: string; operation: string; payload: unknown }[],
    queries: [] as {
      table: string;
      operation: string;
      filters: [string, unknown][];
    }[],
  };
  const lease = {
    id: ids.lease,
    property_id: ids.property,
    renter_id: options.leaseRenter ?? ids.renter,
    deposit_amount: 12000,
    monthly_rent: 12000,
    status: options.leaseStatus === undefined ? "signed" : options.leaseStatus,
    properties: {
      id: ids.property,
      landlord_id: ids.owner,
      agent_id: null,
      address: "Synthetic test address",
    },
  };
  const payment = {
    id: ids.payment,
    lease_id: ids.lease,
    payer_id: options.paymentPayer ?? ids.renter,
    recipient_id: options.paymentRecipient ?? ids.owner,
    stripe_payment_intent_id: options.paymentIntent ?? intentId,
    amount_mxn: 12000,
    status: options.paymentStatus ?? "pending",
    payment_type: "deposit",
  };
  const admin = {
    from(table: string) {
      let operation = "select";
      let payload: unknown;
      const filters = new Map<string, unknown>();
      const result = () => {
        calls.queries.push({ table, operation, filters: [...filters] });
        if (table === "leases") {
          if (operation === "update") {
            if (options.leaseActivation) {
              return {
                data: null,
                error:
                  options.leaseActivation === "error"
                    ? { message: "sensitive_backend_detail" }
                    : null,
              };
            }
            if (
              filters.get("id") !== lease.id ||
              filters.get("status") !== lease.status
            ) {
              return { data: null, error: null };
            }
            return {
              data: {
                ...lease,
                ...(typeof payload === "object" ? payload : {}),
              },
              error: null,
            };
          }
          return { data: lease, error: null };
        }
        if (table === "payments") {
          if (operation === "select" && filters.get("status") === "completed") {
            return { data: null, error: null };
          }
          return {
            data: {
              ...payment,
              ...(typeof payload === "object" ? payload : {}),
            },
            error: null,
          };
        }
        if (table === "profiles")
          return { data: { full_name: "Synthetic renter" }, error: null };
        return { data: null, error: null };
      };
      const query = {
        select() {
          return query;
        },
        eq(column: string, value: unknown) {
          filters.set(column, value);
          return query;
        },
        order() {
          return query;
        },
        limit() {
          return query;
        },
        insert(value: unknown) {
          operation = "insert";
          payload = value;
          calls.writes.push({ table, operation, payload });
          return query;
        },
        update(value: unknown) {
          operation = "update";
          payload = value;
          calls.writes.push({ table, operation, payload });
          return query;
        },
        single: async () => result(),
        maybeSingle: async () => result(),
        then(resolve: (value: ReturnType<typeof result>) => unknown) {
          return Promise.resolve(result()).then(resolve);
        },
      };
      return query;
    },
  };
  const stripe = {
    paymentIntents: {
      async create(value: unknown) {
        calls.stripeCalls.push({ operation: "create", value });
        return { id: intentId, client_secret: "synthetic_client_secret" };
      },
      async retrieve(value: string) {
        calls.stripeCalls.push({ operation: "retrieve", value });
        return {
          id: value,
          status: "succeeded",
          amount: 1200000,
          currency: "mxn",
          metadata: {
            lease_id: ids.lease,
            payer_id: ids.renter,
            type: "deposit",
          },
        };
      },
    },
  };
  const deps: PaymentDependencies = {
    async getAuthUser(token) {
      calls.auth.push(token);
      if (options.authThrows) throw new Error("Synthetic Auth service outage");
      if (token !== "valid-user-token") return null;
      return {
        id: options.actor ?? ids.renter,
        is_anonymous: options.anonymous ?? false,
      };
    },
    getAdminClient() {
      calls.admin += 1;
      return admin as unknown as ReturnType<
        PaymentDependencies["getAdminClient"]
      >;
    },
    getStripe() {
      calls.stripe += 1;
      return stripe as unknown as ReturnType<PaymentDependencies["getStripe"]>;
    },
    collectionEnabled: options.collectionEnabled ?? true,
  };
  return { deps, calls };
}

const endpoints = [
  {
    name: "create-payment-intent",
    factory: createPaymentIntentHandler,
    body: { lease_id: ids.lease, payer_id: ids.renter },
  },
  {
    name: "confirm-payment",
    factory: confirmPaymentHandler,
    body: { payment_id: ids.payment, payment_intent_id: intentId },
  },
];

function request(
  body: unknown,
  authorization: string | null = "Bearer valid-user-token",
) {
  return new Request("https://synthetic.invalid/payment", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authorization ? { Authorization: authorization } : {}),
    },
    body: JSON.stringify(body),
  });
}

function noPrivilegedSideEffects(calls: ReturnType<typeof fixture>["calls"]) {
  assert.equal(
    calls.stripe,
    0,
    "Stripe client must not be constructed on rejection",
  );
  assert.deepEqual(calls.stripeCalls, [], "No Stripe request on rejection");
  assert.deepEqual(calls.writes, [], "No database mutation on rejection");
}

for (const endpoint of endpoints) {
  for (const [label, header] of [
    ["missing", null],
    ["wrong scheme", "Basic abc"],
    ["empty bearer", "Bearer"],
    ["multiple bearer tokens", "Bearer valid-user-token extra"],
    ["invalid user token", "Bearer invalid-token"],
    ["expired user token", "Bearer expired-token"],
    ["anonymous project key", "Bearer anon-project-key"],
    ["service project key", "Bearer service-project-key"],
  ] as const) {
    test(`${endpoint.name}: rejects ${label} authentication before privileged access`, async () => {
      const context = fixture();
      const response = await endpoint.factory(context.deps)(
        request(endpoint.body, header),
      );
      assert.equal(response.status, 401);
      assert.equal(
        context.calls.admin,
        0,
        "No service-role client on failed authentication",
      );
      noPrivilegedSideEffects(context.calls);
    });
  }
  test(`${endpoint.name}: rejects anonymous Auth users`, async () => {
    const context = fixture({ anonymous: true });
    const response = await endpoint.factory(context.deps)(
      request(endpoint.body),
    );
    assert.equal(response.status, 401);
    assert.equal(context.calls.admin, 0);
    noPrivilegedSideEffects(context.calls);
  });
  test(`${endpoint.name}: disabled collection denies a verified user before privileged access`, async () => {
    const context = fixture({ collectionEnabled: false });
    const response = await endpoint.factory(context.deps)(
      request(endpoint.body),
    );
    assert.equal(response.status, 503);
    assert.equal(context.calls.admin, 0);
    noPrivilegedSideEffects(context.calls);
  });
  test(`${endpoint.name}: rejects an authenticated outsider without Stripe/database mutations`, async () => {
    const context = fixture({ actor: ids.outsider });
    const response = await endpoint.factory(context.deps)(
      request(endpoint.body),
    );
    assert.equal(response.status, 403);
    noPrivilegedSideEffects(context.calls);
  });
  test(`${endpoint.name}: verified renter succeeds with synthetic dependencies`, async () => {
    const context = fixture();
    const response = await endpoint.factory(context.deps)(
      request(endpoint.body),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(context.calls.auth, ["valid-user-token"]);
    assert.equal(context.calls.stripeCalls.length, 1);
    assert.ok(context.calls.writes.length > 0);
    const body = await response.json();
    if (endpoint.name === "create-payment-intent") {
      assert.deepEqual(body, {
        clientSecret: "synthetic_client_secret",
        paymentId: ids.payment,
      });
      assert.deepEqual(context.calls.stripeCalls[0], {
        operation: "create",
        value: {
          amount: 1200000,
          currency: "mxn",
          metadata: {
            lease_id: ids.lease,
            payer_id: ids.renter,
            type: "deposit",
          },
        },
      });
    } else {
      assert.equal(body.success, true);
      assert.equal(body.payment.id, ids.payment);
      assert.deepEqual(context.calls.stripeCalls[0], {
        operation: "retrieve",
        value: intentId,
      });
    }
  });
  test(`${endpoint.name}: OPTIONS allows browser preflight without privileged access`, async () => {
    const context = fixture();
    const response = await endpoint.factory(context.deps)(
      new Request("https://synthetic.invalid/payment", { method: "OPTIONS" }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(context.calls.auth, []);
    assert.equal(context.calls.admin, 0);
    noPrivilegedSideEffects(context.calls);
  });
  test(`${endpoint.name}: GET is rejected before authentication or privileged access`, async () => {
    const context = fixture();
    const response = await endpoint.factory(context.deps)(
      new Request("https://synthetic.invalid/payment"),
    );
    assert.equal(response.status, 405);
    assert.deepEqual(context.calls.auth, []);
    assert.equal(context.calls.admin, 0);
    noPrivilegedSideEffects(context.calls);
  });
  test(`${endpoint.name}: Auth service failure returns unavailable without privileged access`, async () => {
    const context = fixture({ authThrows: true });
    const response = await endpoint.factory(context.deps)(
      request(endpoint.body),
    );
    assert.equal(response.status, 503);
    assert.equal(context.calls.admin, 0);
    noPrivilegedSideEffects(context.calls);
  });
  test(`${endpoint.name}: malformed JSON returns bad request before the disabled-collection gate`, async () => {
    const context = fixture({ collectionEnabled: false });
    const response = await endpoint.factory(context.deps)(
      new Request("https://synthetic.invalid/payment", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-user-token",
          "Content-Type": "application/json",
        },
        body: "{",
      }),
    );
    assert.equal(response.status, 400);
    assert.equal(context.calls.admin, 0);
    noPrivilegedSideEffects(context.calls);
  });
  for (const body of [
    {},
    null,
    endpoint.name === "create-payment-intent"
      ? { lease_id: "not-a-uuid", payer_id: ids.renter }
      : { payment_id: "not-a-uuid", payment_intent_id: intentId },
    endpoint.name === "create-payment-intent"
      ? { lease_id: ids.lease, payer_id: "not-a-uuid" }
      : { payment_id: ids.payment, payment_intent_id: "not-an-intent" },
  ]) {
    test(`${endpoint.name}: rejects invalid body ${JSON.stringify(body)} before the disabled-collection gate`, async () => {
      const context = fixture({ collectionEnabled: false });
      const response = await endpoint.factory(context.deps)(request(body));
      assert.equal(response.status, 400);
      assert.equal(context.calls.admin, 0);
      noPrivilegedSideEffects(context.calls);
    });
  }
  for (const leaseStatus of ["completed", "cancelled"]) {
    test(`${endpoint.name}: closed ${leaseStatus} lease is rejected before Stripe/database mutations`, async () => {
      const context = fixture({ leaseStatus });
      const response = await endpoint.factory(context.deps)(
        request(endpoint.body),
      );
      assert.equal(response.status, 409);
      noPrivilegedSideEffects(context.calls);
    });
  }
}

for (const endpoint of endpoints) {
  for (const leaseStatus of [
    "unknown",
    null,
    "rejected",
    "pending",
    "sent_for_signature",
    "active",
  ]) {
    test(`${endpoint.name}: rejects unsupported lease status ${JSON.stringify(leaseStatus)}`, async () => {
      const context = fixture({ leaseStatus });
      const response = await endpoint.factory(context.deps)(
        request(endpoint.body),
      );
      assert.equal(response.status, 409);
      noPrivilegedSideEffects(context.calls);
    });
  }
  for (const leaseStatus of ["signed"]) {
    test(`${endpoint.name}: preserves authorized renter compatibility for ${leaseStatus} leases`, async () => {
      const context = fixture({ leaseStatus });
      const response = await endpoint.factory(context.deps)(
        request(endpoint.body),
      );
      assert.equal(response.status, 200);
      assert.deepEqual(context.calls.auth, ["valid-user-token"]);
      assert.equal(context.calls.stripeCalls.length, 1);
      assert.ok(context.calls.writes.length > 0);
    });
  }
}

test("confirm-payment: activation matches the signed lease state and returns its affected row", async () => {
  const context = fixture();
  const response = await confirmPaymentHandler(context.deps)(
    request(endpoints[1].body),
  );
  assert.equal(response.status, 200);
  const query = context.calls.queries.find(
    (entry) => entry.table === "leases" && entry.operation === "update",
  );
  assert.ok(query);
  assert.deepEqual(query.filters, [
    ["id", ids.lease],
    ["status", "signed"],
  ]);
});

for (const leaseActivation of ["no-row", "error"] as const) {
  test(`confirm-payment: failed guarded activation (${leaseActivation}) returns conflict without downstream notifications`, async () => {
    const context = fixture({ leaseActivation });
    const response = await confirmPaymentHandler(context.deps)(
      request(endpoints[1].body),
    );
    assert.equal(response.status, 409);
    const body = await response.json();
    assert.ok(typeof body.error === "string");
    assert.ok(!body.error.includes("sensitive_backend_detail"));
    assert.ok(
      !context.calls.writes.some((write) =>
        ["commissions", "notifications"].includes(write.table),
      ),
    );
    assert.deepEqual(
      context.calls.queries.find(
        (entry) => entry.table === "leases" && entry.operation === "update",
      )?.filters,
      [
        ["id", ids.lease],
        ["status", "signed"],
      ],
    );
    // Payment completion/earlier settlement writes are not atomic yet (F08).
    assert.ok(
      context.calls.writes.some(
        (write) => write.table === "payments" && write.operation === "update",
      ),
    );
  });
}

test("create-payment-intent: rejects forged payer identity", async () => {
  const context = fixture();
  const response = await createPaymentIntentHandler(context.deps)(
    request({ lease_id: ids.lease, payer_id: ids.owner }),
  );
  assert.equal(response.status, 403);
  noPrivilegedSideEffects(context.calls);
});

test("create-payment-intent: derives payer identity when omitted by the client", async () => {
  const context = fixture();
  const response = await createPaymentIntentHandler(context.deps)(
    request({ lease_id: ids.lease }),
  );
  assert.equal(response.status, 200);
  const insert = context.calls.writes.find(
    (write) => write.table === "payments" && write.operation === "insert",
  );
  assert.ok(insert);
  assert.equal((insert.payload as { payer_id: string }).payer_id, ids.renter);
});

test("create-payment-intent: rejects another renters lease despite supplied matching payer", async () => {
  const context = fixture({ leaseRenter: ids.outsider });
  const response = await createPaymentIntentHandler(context.deps)(
    request({ lease_id: ids.otherLease, payer_id: ids.outsider }),
  );
  assert.equal(response.status, 403);
  noPrivilegedSideEffects(context.calls);
});

test("create-payment-intent: correct authenticated payer cannot pay another renters lease", async () => {
  const context = fixture({ leaseRenter: ids.outsider });
  const response = await createPaymentIntentHandler(context.deps)(
    request({ lease_id: ids.otherLease, payer_id: ids.renter }),
  );
  assert.equal(response.status, 403);
  noPrivilegedSideEffects(context.calls);
});

test("confirm-payment: rejects payment assigned to another payer", async () => {
  const context = fixture({ paymentPayer: ids.outsider });
  const response = await confirmPaymentHandler(context.deps)(
    request(endpoints[1].body),
  );
  assert.equal(response.status, 403);
  noPrivilegedSideEffects(context.calls);
});

test("confirm-payment: rejects payment whose lease renter disagrees with its payer", async () => {
  const context = fixture({ leaseRenter: ids.outsider });
  const response = await confirmPaymentHandler(context.deps)(
    request(endpoints[1].body),
  );
  assert.equal(response.status, 403);
  noPrivilegedSideEffects(context.calls);
});

test("confirm-payment: rejects payment recipient that disagrees with property owner", async () => {
  const context = fixture({ paymentRecipient: ids.outsider });
  const response = await confirmPaymentHandler(context.deps)(
    request(endpoints[1].body),
  );
  assert.equal(response.status, 403);
  noPrivilegedSideEffects(context.calls);
});

test("confirm-payment: rejects mismatched intent before contacting Stripe or changing records", async () => {
  const context = fixture({ paymentIntent: "pi_otherIntent" });
  const response = await confirmPaymentHandler(context.deps)(
    request(endpoints[1].body),
  );
  assert.ok([400, 403, 409].includes(response.status));
  noPrivilegedSideEffects(context.calls);
});

test("confirm-payment: already completed payment is rejected before Stripe/database mutations", async () => {
  const context = fixture({ paymentStatus: "completed" });
  const response = await confirmPaymentHandler(context.deps)(
    request(endpoints[1].body),
  );
  assert.equal(response.status, 409);
  noPrivilegedSideEffects(context.calls);
});

for (const [label, mode, secret, expected] of [
  ["explicit test mode and test key", "test", "sk_test_synthetic", true],
  ["missing mode", undefined, "sk_test_synthetic", false],
  ["empty mode", "", "sk_test_synthetic", false],
  ["demo mode", "demo", "sk_test_synthetic", false],
  ["production mode", "production", "sk_test_synthetic", false],
  ["uppercase mode", "TEST", "sk_test_synthetic", false],
  ["missing key", "test", undefined, false],
  ["empty key", "test", "", false],
  ["live key", "test", "sk_live_synthetic", false],
  ["restricted key", "test", "rk_test_synthetic", false],
  ["key with leading whitespace", "test", " sk_test_synthetic", false],
] as const) {
  test(`payment collection gate: ${label}`, () => {
    assert.equal(isTestPaymentMode(mode, secret), expected);
  });
}
