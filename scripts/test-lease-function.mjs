import assert from "node:assert/strict";

const env = process.env;
const projectRef = "kcabxjlytexswalqdvut";
assert.equal(env.LCR_TEST_PROJECT_REF, projectRef, "Refusing another project");
assert.equal(
  env.SUPABASE_URL,
  `https://${projectRef}.supabase.co`,
  "Refusing another destination",
);
assert.ok(env.SUPABASE_PUBLISHABLE_KEY, "Publishable key required");
const actors = ["OWNER", "AGENT", "OUTSIDER"].map((label, index) => {
  const token = env[`LCR_TEST_${label}_TOKEN`];
  assert.ok(token, `Synthetic ${label} token required`);
  return {
    label,
    token,
    id: `10000000-0000-4000-8000-00000000000${index + 1}`,
  };
});
const body = {
  property_id: "40000000-0000-4000-8000-000000000001",
  renter_id: "10000000-0000-4000-8000-000000000004",
};

async function request(
  path,
  { token, method = "POST", key = true, payload = body, raw = false } = {},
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
    body:
      method === "POST" ? (raw ? payload : JSON.stringify(payload)) : undefined,
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  return {
    status: response.status,
    data,
    cacheControl: response.headers.get("cache-control"),
  };
}

for (const actor of actors) {
  const result = await request("/auth/v1/user", {
    token: actor.token,
    method: "GET",
  });
  assert.ok(
    result.status === 200 && result.data?.id === actor.id,
    "Synthetic identity mismatch",
  );
}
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
  ...["GET", "PUT", "DELETE"].map((method) => ({
    name: `unsupported ${method}`,
    method,
    token: actors[0].token,
    expected: 405,
  })),
  {
    name: "malformed JSON",
    token: actors[0].token,
    payload: "{",
    raw: true,
    expected: 400,
  },
  ...[
    null,
    [],
    {},
    { ...body, property_id: "invalid" },
    { ...body, renter_id: "invalid" },
  ].map((payload, index) => ({
    name: `invalid body ${index + 1}`,
    token: actors[0].token,
    payload,
    expected: 400,
  })),
  ...actors.map((actor) => ({
    name: `execution disabled for ${actor.label} identity`,
    token: actor.token,
    expected: 503,
    disabled: true,
  })),
  {
    name: "forged authority cannot bypass disabled execution",
    token: actors[2].token,
    payload: {
      ...body,
      landlord_id: actors[2].id,
      agent_id: actors[2].id,
      role: "landlord",
      status: "active",
    },
    expected: 503,
    disabled: true,
  },
];
const results = [];
for (const entry of cases) {
  const result = await request("/functions/v1/lease-execution", entry);
  assert.equal(
    result.status,
    entry.expected,
    `${entry.name}: unexpected HTTP status`,
  );
  if (entry.disabled) {
    assert.equal(
      result.data?.error,
      "Lease execution is disabled",
      "Expected the explicit execution gate",
    );
    assert.equal(result.cacheControl, "no-store");
  }
  results.push({ case: entry.name, status: result.status });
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
