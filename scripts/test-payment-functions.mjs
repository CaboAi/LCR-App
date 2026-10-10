import assert from "node:assert/strict";

const env = process.env;
const projectRef = "kcabxjlytexswalqdvut";
assert.equal(
  env.LCR_TEST_PROJECT_REF,
  projectRef,
  "Refusing a different project",
);
assert.equal(
  env.SUPABASE_URL,
  `https://${projectRef}.supabase.co`,
  "Refusing a different destination",
);
assert.ok(env.SUPABASE_PUBLISHABLE_KEY, "Publishable key required");
const actors = ["PAYER", "RECIPIENT", "OUTSIDER"].map((label, index) => {
  const token = env[`LCR_TEST_${label}_TOKEN`];
  assert.ok(token, `Synthetic ${label} token required`);
  return {
    label,
    token,
    id: `10000000-0000-4000-8000-00000000000${index + 1}`,
  };
});
const endpoints = [
  {
    name: "create-payment-intent",
    body: {
      lease_id: "20000000-0000-4000-8000-000000000001",
      payer_id: actors[0].id,
    },
  },
  {
    name: "confirm-payment",
    body: {
      payment_id: "30000000-0000-4000-8000-000000000001",
      payment_intent_id: "pi_syntheticF02",
    },
  },
];
const results = [];

async function request(
  path,
  { token, body, method = "POST", key = true, raw = false } = {},
) {
  const response = await fetch(`${env.SUPABASE_URL}${path}`, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      ...(key ? { apikey: env.SUPABASE_PUBLISHABLE_KEY } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
    },
    body: method === "POST" ? (raw ? body : JSON.stringify(body)) : undefined,
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

for (const actor of actors) {
  const result = await request("/auth/v1/user", {
    token: actor.token,
    method: "GET",
  });
  assert.ok(
    result.status === 200 && result.data?.id === actor.id,
    "Synthetic token identity mismatch",
  );
}
for (const endpoint of endpoints) {
  const path = `/functions/v1/${endpoint.name}`;
  const cases = [
    { name: "missing token and key", key: false, expected: 401 },
    { name: "publishable key without user", expected: 401 },
    { name: "invalid bearer", token: "invalid-token", expected: 401 },
    {
      name: "publishable key as bearer",
      token: env.SUPABASE_PUBLISHABLE_KEY,
      expected: 401,
    },
    ...(env.SUPABASE_ANON_KEY
      ? [
          {
            name: "legacy anon key as bearer",
            token: env.SUPABASE_ANON_KEY,
            expected: 401,
          },
        ]
      : []),
    { name: "OPTIONS", method: "OPTIONS", expected: 200 },
    {
      name: "unsupported GET",
      method: "GET",
      token: actors[0].token,
      expected: 405,
    },
    {
      name: "malformed JSON",
      token: actors[0].token,
      raw: true,
      body: "{",
      expected: 400,
    },
    {
      name: "invalid identifiers",
      token: actors[0].token,
      body: {},
      expected: 400,
    },
    ...actors.map((actor) => ({
      name: `collection disabled for ${actor.label}`,
      token: actor.token,
      body:
        endpoint.name === "create-payment-intent"
          ? { ...endpoint.body, payer_id: actor.id }
          : endpoint.body,
      expected: 503,
      disabled: true,
    })),
    ...(endpoint.name === "create-payment-intent"
      ? [
          {
            name: "forged payer",
            token: actors[0].token,
            body: { ...endpoint.body, payer_id: actors[1].id },
            expected: 403,
          },
        ]
      : []),
  ];
  for (const entry of cases) {
    const result = await request(path, {
      ...entry,
      body: entry.body ?? endpoint.body,
    });
    assert.equal(
      result.status,
      entry.expected,
      `${endpoint.name}: ${entry.name} returned unexpected HTTP status`,
    );
    if (entry.disabled)
      assert.equal(
        result.data?.error,
        "Payment collection is disabled",
        "Expected the explicit server collection gate",
      );
    results.push({
      endpoint: endpoint.name,
      case: entry.name,
      status: result.status,
    });
  }
}
console.log(
  JSON.stringify(
    {
      passed: true,
      authenticated_identities_verified: actors.length,
      cases: results,
    },
    null,
    2,
  ),
);
