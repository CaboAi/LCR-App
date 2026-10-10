import assert from "node:assert/strict";

const projectRef = "kcabxjlytexswalqdvut";
const env = process.env;
const required = [
  "LCR_TEST_PROJECT_REF",
  "SUPABASE_URL",
  "LCR_TEST_PAYER_TOKEN",
  "LCR_TEST_RECIPIENT_TOKEN",
  "LCR_TEST_OUTSIDER_TOKEN",
];
for (const name of required) {
  assert.ok(env[name], `Required environment variable missing: ${name}`);
}
assert.equal(env.LCR_TEST_PROJECT_REF, projectRef, "Refusing non-demo project");
assert.equal(
  env.SUPABASE_URL,
  `https://${projectRef}.supabase.co`,
  "Refusing URL outside the isolated LCR demo project",
);
const publicKey = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY;
assert.ok(publicKey, "Supply a public publishable or anon key");
const fixture = {
  lease_id: "20000000-0000-4000-8000-000000000001",
  payer_id: "10000000-0000-4000-8000-000000000001",
  recipient_id: "10000000-0000-4000-8000-000000000002",
  outsider_id: "10000000-0000-4000-8000-000000000003",
  payment_id: "30000000-0000-4000-8000-000000000001",
};
const actors = [
  { label: "anonymous", token: null, subject: null, visible: 0 },
  {
    label: "payer",
    token: env.LCR_TEST_PAYER_TOKEN,
    subject: fixture.payer_id,
    visible: 1,
  },
  {
    label: "recipient",
    token: env.LCR_TEST_RECIPIENT_TOKEN,
    subject: fixture.recipient_id,
    visible: 1,
  },
  {
    label: "outsider",
    token: env.LCR_TEST_OUTSIDER_TOKEN,
    subject: fixture.outsider_id,
    visible: 0,
  },
];
const attemptedIds = [2, 3, 4, 5].map(
  (suffix) => `30000000-0000-4000-8000-${String(suffix).padStart(12, "0")}`,
);
const allIds = [fixture.payment_id, ...attemptedIds];
let checks = 0;

async function request(
  path,
  { token, method = "GET", body, upsert = false } = {},
) {
  const headers = {
    apikey: publicKey,
    "Content-Type": "application/json",
    Prefer: upsert
      ? "resolution=merge-duplicates,return=minimal"
      : method === "GET"
        ? "return=representation"
        : "return=minimal",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${env.SUPABASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error(
      "Demo API request failed or timed out; no credentials logged",
    );
  }
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`Demo API returned non-JSON (HTTP ${response.status})`);
  }
  return { status: response.status, ok: response.ok, data };
}

function check(condition, message) {
  assert.ok(condition, message);
  checks += 1;
}

async function participantSnapshot() {
  const result = await request(
    `/rest/v1/payments?id=in.(${allIds.join(",")})&select=*&order=id`,
    { token: env.LCR_TEST_PAYER_TOKEN },
  );
  check(
    result.ok && Array.isArray(result.data),
    "Payer must read synthetic payment state",
  );
  return result.data;
}

for (const actor of actors.filter((candidate) => candidate.token)) {
  const user = await request("/auth/v1/user", { token: actor.token });
  check(
    user.ok && user.data?.id === actor.subject,
    `${actor.label} token must belong to the synthetic fixture identity`,
  );
}
const original = await participantSnapshot();
check(
  original.length === 1,
  "Operator must seed exactly one reserved synthetic payment",
);
check(
  original[0].id === fixture.payment_id &&
    original[0].lease_id === fixture.lease_id &&
    original[0].payer_id === fixture.payer_id &&
    original[0].recipient_id === fixture.recipient_id,
  "Synthetic payment must match the fixture identities and lease",
);

for (const [index, actor] of actors.entries()) {
  const read = await request(
    `/rest/v1/payments?id=eq.${fixture.payment_id}&select=id`,
    { token: actor.token },
  );
  const deniedAnonymousRead =
    actor.label === "anonymous" &&
    [401, 403].includes(read.status) &&
    read.data?.code === "42501";
  check(
    deniedAnonymousRead ||
      (read.ok &&
        Array.isArray(read.data) &&
        read.data.length === actor.visible),
    `${actor.label} read scope must match the payment participants`,
  );
  const forged = {
    id: attemptedIds[index],
    lease_id: fixture.lease_id,
    payer_id: fixture.payer_id,
    recipient_id: fixture.recipient_id,
    amount_mxn: 1,
    status: "completed",
  };
  const mutations = [
    { method: "POST", path: "/rest/v1/payments", body: forged },
    {
      method: "POST",
      path: "/rest/v1/payments?on_conflict=id",
      body: { ...forged, id: fixture.payment_id },
      upsert: true,
    },
    ...[
      { status: "completed" },
      { amount_mxn: 1 },
      { payer_id: fixture.outsider_id },
      { recipient_id: fixture.payer_id },
      { lease_id: "20000000-0000-4000-8000-000000000099" },
    ].map((body) => ({
      method: "PATCH",
      path: `/rest/v1/payments?id=eq.${fixture.payment_id}`,
      body,
    })),
    { method: "DELETE", path: `/rest/v1/payments?id=eq.${fixture.payment_id}` },
  ];
  for (const mutation of mutations) {
    const result = await request(mutation.path, {
      ...mutation,
      token: actor.token,
    });
    check(
      [401, 403].includes(result.status) && result.data?.code === "42501",
      `${actor.label} ${mutation.method}${mutation.upsert ? " upsert" : ""} must be denied by database permissions`,
    );
    const after = await participantSnapshot();
    check(
      JSON.stringify(after) === JSON.stringify(original),
      `${actor.label} ${mutation.method} must leave participant-visible settlement records unchanged`,
    );
  }
  console.log(
    `PASS: ${actor.label} read scope; INSERT/UPSERT/UPDATE/DELETE denied; visible records unchanged`,
  );
}
console.log(
  `PASS: ${checks} client Data API assertions; operator must verify full database state and clean synthetic fixtures through SQL`,
);
