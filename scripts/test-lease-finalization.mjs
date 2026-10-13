import { Buffer } from "node:buffer";
// Isolated demo only. Caller supplies genuine short-lived synthetic Auth tokens.
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const url = "https://kcabxjlytexswalqdvut.supabase.co";
assert.equal(env.LCR_TEST_PROJECT_REF, "kcabxjlytexswalqdvut");
assert.equal(env.SUPABASE_URL, url);
assert.ok(env.SUPABASE_PUBLISHABLE_KEY);
const phase = env.LCR_SIGNING_PHASE;
assert.ok(["disabled", "verify", "cleanup"].includes(phase));
const actors = ["OWNER", "AGENT", "RENTER", "OUTSIDER"].map((label, i) => {
  const token = env[`LCR_TEST_${label}_TOKEN`];
  assert.ok(token);
  return { label, token, id: `6b060000-0000-4000-8000-00000000000${i + 1}` };
});
const renter = actors[2];
const lease = (i) => `6b062000-0000-4000-8000-00000000000${i}`;
const version = (i) => `6b065000-0000-4000-8000-00000000000${i}`;
const pair = (l, v) =>
  ["signature.png", "lease-signed.pdf"].map(
    (name) => `${l}/versions/${v}/${name}`,
  );
const paths = [
  ...pair(lease(1), version(1)),
  ...pair(lease(2), version(1)),
  ...pair(lease(2), version(2)),
];
const input = (l = lease(1), v = version(1)) => ({
  p_lease_id: l,
  p_version_id: v,
  p_consent_version: "lcr-demo-signature-v1",
  p_language: "en",
  p_accepted: true,
});
const results = [];
async function check(label, run) {
  await run();
  results.push({ check: label, passed: true });
}
async function request(path, actor, method = "GET", body) {
  const response = await fetch(url + path, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
      ...(actor?.token ? { Authorization: `Bearer ${actor.token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, data: await response.json() };
}
const finalize = (actor, body = input()) =>
  request("/rest/v1/rpc/finalize_lease_signature", actor, "POST", body);
async function denied(actor, body, code) {
  const r = await finalize(actor, body);
  assert.equal(
    r.status,
    code === "PT503"
      ? 503
      : code === "PT409"
        ? 409
        : code === "22023"
          ? 400
          : actor
            ? 403
            : 401,
  );
  assert.equal(r.data.code, code);
}
for (const actor of actors) {
  await check(`${actor.label} genuine Auth identity`, async () => {
    const r = await request("/auth/v1/user", actor);
    assert.equal(r.status, 200);
    assert.equal(r.data.id, actor.id);
    assert.equal(r.data.is_anonymous, false);
  });
}
const storage = (actor) =>
  createClient(url, env.SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${actor.token}` } },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }).storage.from("leases");

if (phase === "disabled") {
  await check("Registered renter cannot bypass disabled database gate", () =>
    denied(renter, input(), "PT503"),
  );
} else if (phase === "cleanup") {
  await check(
    "Remove all six synthetic byte objects through Storage API",
    async () => {
      const { error } = await storage(actors[0]).remove(paths);
      assert.equal(error, null);
      for (const [l, v] of [
        [lease(1), version(1)],
        [lease(2), version(1)],
        [lease(2), version(2)],
      ]) {
        const { data, error: listError } = await storage(actors[0]).list(
          `${l}/versions/${v}`,
        );
        assert.equal(listError, null);
        assert.equal(data.length, 0);
      }
    },
  );
} else {
  await check("Anonymous finalization denied", () =>
    denied(null, input(), "42501"),
  );
  await check("Invalid bearer rejected", async () =>
    assert.equal((await finalize({ token: "invalid-token" })).status, 401),
  );
  for (const actor of [actors[0], actors[1], actors[3]]) {
    await check(`${actor.label} cannot finalize renter lease`, () =>
      denied(actor, input(), "42501"),
    );
  }
  for (const change of [
    { p_accepted: false },
    { p_accepted: null },
    { p_consent_version: "unknown" },
    { p_consent_version: null },
    { p_language: "fr" },
    { p_language: null },
    { p_version_id: null },
    { p_lease_id: null },
  ]) {
    await check(`Invalid signing input ${JSON.stringify(change)}`, () =>
      denied(renter, { ...input(), ...change }, "22023"),
    );
  }
  await check("Unsigned pending lease cannot finalize", () =>
    denied(renter, input(lease(3)), "PT409"),
  );
  await check("Nonexistent lease unavailable", () =>
    denied(renter, input(lease(9)), "42501"),
  );
  await check("Missing selected pair rejected", () =>
    denied(renter, input(), "PT409"),
  );
  await check(
    "Extra actor/status fields rejected by RPC signature",
    async () => {
      const r = await finalize(renter, {
        ...input(),
        renter_id: actors[0].id,
        status: "active",
      });
      assert.ok(r.status >= 400);
    },
  );
  for (const path of paths) {
    await check(`Real immutable upload ${path}`, async () => {
      const png = path.endsWith(".png");
      const bytes = png
        ? Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJ1sAAAAASUVORK5CYII=",
            "base64",
          )
        : Buffer.from("%PDF-1.4\nSynthetic finalization fixture\n%%EOF");
      const { error } = await storage(renter).upload(path, bytes, {
        contentType: png ? "image/png" : "application/pdf",
        upsert: false,
        cacheControl: "0",
      });
      assert.equal(error, null);
    });
  }
  await check(
    "Direct mutation of new signer evidence remains denied",
    async () => {
      const r = await request(
        `/rest/v1/leases?id=eq.${lease(1)}`,
        renter,
        "PATCH",
        { signed_by: actors[0].id, signed_version_id: version(2) },
      );
      assert.equal(r.data.code, "42501");
    },
  );
  await check(
    "Concurrent identical finalizations return stable signed result",
    async () => {
      const a = await Promise.all([finalize(renter), finalize(renter)]);
      assert.deepEqual(
        a.map((r) => r.status),
        [200, 200],
      );
      assert.deepEqual(a[0].data, a[1].data);
      assert.equal(a[0].data.status, "signed");
      assert.equal(a[0].data.lease_id, lease(1));
      assert.equal(a[0].data.version_id, version(1));
      assert.ok(Number.isFinite(Date.parse(a[0].data.signed_at)));
    },
  );
  await check(
    "Competing versions choose one winner without replacing it",
    async () => {
      const a = await Promise.all([
        finalize(renter, input(lease(2), version(1))),
        finalize(renter, input(lease(2), version(2))),
      ]);
      assert.equal(a.filter((r) => r.status === 200).length, 1);
      assert.equal(a.filter((r) => r.data.code === "PT409").length, 1);
      const winner = a.find((r) => r.status === 200);
      const replay = await finalize(
        renter,
        input(lease(2), winner.data.version_id),
      );
      assert.deepEqual(replay, winner);
    },
  );
  await check("Different version cannot replace finalized selection", () =>
    denied(renter, input(lease(1), version(2)), "PT409"),
  );
  await check("Changed consent language cannot replay selection", () =>
    denied(renter, { ...input(), p_language: "es" }, "PT409"),
  );
  await check("Signed lease rejects new uploads", async () => {
    const { error } = await storage(renter).upload(
      pair(lease(1), version(9))[0],
      Buffer.from("late"),
      { contentType: "image/png", upsert: false },
    );
    assert.ok(error);
  });
}
console.log(
  JSON.stringify(
    {
      project_ref: env.LCR_TEST_PROJECT_REF,
      phase,
      checks: results.length,
      passed: results.length,
      results,
    },
    null,
    2,
  ),
);
