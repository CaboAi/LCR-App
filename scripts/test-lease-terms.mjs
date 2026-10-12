// Synthetic isolated-demo Data API checks. Credentials/tokens are supplied by the caller.
import assert from "node:assert/strict";
const env = process.env;
const url = "https://kcabxjlytexswalqdvut.supabase.co";
assert.equal(env.LCR_TEST_PROJECT_REF, "kcabxjlytexswalqdvut");
assert.equal(env.SUPABASE_URL, url);
assert.ok(env.SUPABASE_PUBLISHABLE_KEY);
const lease = "6f062000-0000-4000-8000-000000000001";
const property = "6f064000-0000-4000-8000-000000000001";
const renter = "6f060000-0000-4000-8000-000000000003";
const outsider = "6f060000-0000-4000-8000-000000000004";
const actors = ["OWNER", "AGENT", "RENTER", "OUTSIDER"].map((label, index) => {
  const token = env[`LCR_TEST_${label}_TOKEN`];
  assert.ok(token);
  return {
    label,
    token,
    id: `6f060000-0000-4000-8000-00000000000${index + 1}`,
  };
});
const results = [];
async function request(
  path,
  actor,
  { method = "GET", body, upsert = false } = {},
) {
  const response = await fetch(url + path, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      ...(actor.token ? { Authorization: `Bearer ${actor.token}` } : {}),
      "Content-Type": "application/json",
      Prefer: upsert
        ? "resolution=merge-duplicates,return=representation"
        : "return=representation",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, data: await response.json() };
}
for (const actor of actors) {
  const result = await request("/auth/v1/user", actor);
  assert.equal(result.status, 200);
  assert.equal(result.data.id, actor.id);
  results.push({
    actor: actor.label,
    check: "Real Auth identity verified",
    passed: true,
  });
}
const row = {
  id: "6f062000-0000-4000-8000-000000000099",
  property_id: property,
  renter_id: renter,
  start_date: "2026-10-01",
  end_date: "2027-10-01",
  monthly_rent: 1,
  deposit_amount: 1,
};
const mutations = [
  ...["pending", "active", "sent_for_signature"].map((status) => ({
    name: `Insert forged ${status} lease`,
    method: "POST",
    body: { ...row, status },
  })),
  {
    name: "Upsert existing lease",
    method: "POST",
    body: { ...row, id: lease, status: "active" },
    upsert: true,
  },
  ...[
    ["Alter agreed amounts", { monthly_rent: 1, deposit_amount: 1 }],
    ["Clear financial terms", { monthly_rent: null, deposit_amount: null }],
    [
      "Reassign property",
      { property_id: "6f064000-0000-4000-8000-000000000002" },
    ],
    ["Reassign renter", { renter_id: outsider }],
    ["Change dates", { start_date: "2020-01-01", end_date: "2099-01-01" }],
    ["Activate lease", { status: "active" }],
    [
      "Finalize directly",
      {
        signature_url: `${lease}/signature.png`,
        document_url: `${lease}/lease-signed.pdf`,
        signed_at: "2026-10-11T12:00:00Z",
        status: "active",
      },
    ],
    ["Change lease identity", { id: "6f062000-0000-4000-8000-000000000098" }],
  ].map(([name, body]) => ({ name, body, method: "PATCH" })),
  { name: "Delete lease", method: "DELETE" },
];
for (const actor of [...actors, { label: "ANONYMOUS" }]) {
  for (const mutation of mutations) {
    const path =
      mutation.method === "POST"
        ? "/rest/v1/leases?on_conflict=id"
        : `/rest/v1/leases?id=eq.${lease}`;
    const result = await request(path, actor, mutation);
    assert.ok(
      [401, 403].includes(result.status) && result.data?.code === "42501",
      `${actor.label} ${mutation.name} must be denied by database permissions`,
    );
    results.push({
      actor: actor.label,
      check: mutation.name,
      status: result.status,
      code: result.data.code,
      passed: true,
    });
  }
}
console.log(
  JSON.stringify({ passed: true, checks: results.length, results }, null, 2),
);
