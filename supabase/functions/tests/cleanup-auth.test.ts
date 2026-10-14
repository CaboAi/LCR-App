import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createPhotoCleanupHandler,
  processPhotoCleanup,
} from "../_shared/photo-cleanup-handler.ts";
import type {
  CleanupDependencies,
  CleanupJob,
} from "../_shared/photo-cleanup-handler.ts";
import { createDeleteUserHandler } from "../_shared/delete-user-handler.ts";
import type { DeleteUserDependencies } from "../_shared/delete-user-handler.ts";
import { matchesCleanupSecret } from "../_shared/deletion-http.ts";

const owner = "10000000-0000-4000-8000-000000000001";
const property = "40000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
const job = {
  id: "60000000-0000-4000-8000-000000000001",
  claim_token: "70000000-0000-4000-8000-000000000001",
  bucket: "property-photos",
  prefix: `${owner}/${property}/`,
} as CleanupJob;
const privateDetail = "private_database_detail_do_not_expose";
test("machine authentication fails closed when secret is missing, short, or mismatched", async () => {
  const secret = "synthetic-local-only-worker-secret-123456";
  assert.equal(await matchesCleanupSecret(secret, secret), true);
  for (const value of [undefined, "", "short", `${secret}wrong`])
    assert.equal(await matchesCleanupSecret(secret, value), false);
});
function request(
  body: unknown,
  token: string | null = "user",
  method = "POST",
) {
  return new Request("https://example.invalid/cleanup", {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });
}
function cleanupFixture(
  options: {
    worker?: boolean;
    denied?: boolean;
    fail?: string;
    paths?: string[];
    finish?: boolean;
    pending?: boolean;
  } = {},
) {
  const calls: string[] = [];
  let claimed = false;
  let listed = false;
  const deps: CleanupDependencies = {
    async authenticate(token) {
      calls.push("auth");
      return token === "invalid"
        ? null
        : options.worker
          ? "worker"
          : { id: owner };
    },
    async claim(propertyId, ownerId) {
      calls.push(`claim:${propertyId}:${ownerId}`);
      if (options.denied || claimed) return null;
      claimed = true;
      return job;
    },
    async paths() {
      calls.push("paths");
      if (options.fail === "paths") throw new Error(privateDetail);
      if (listed) return [];
      listed = true;
      return options.paths ?? [`${job.prefix}one.png`];
    },
    async pending() {
      return options.pending ?? false;
    },
    async remove(_job, paths) {
      calls.push(`remove:${paths.join(",")}`);
      if (options.fail === "remove") throw new Error(privateDetail);
    },
    async finish() {
      calls.push("finish");
      return options.finish ?? true;
    },
    async retry() {
      calls.push("retry");
      if (options.fail === "retry") throw new Error(privateDetail);
    },
  };
  return { deps, calls, handler: createPhotoCleanupHandler(deps) };
}
for (const token of [null, "invalid"])
  test(`cleanup rejects ${token ?? "missing"} token before queue/storage access`, async () => {
    const f = cleanupFixture();
    assert.equal(
      (await f.handler(request({ property_id: property }, token))).status,
      401,
    );
    assert.deepEqual(f.calls, token ? ["auth"] : []);
  });
for (const method of ["GET", "DELETE", "PUT"])
  test(`cleanup rejects ${method}`, async () => {
    const f = cleanupFixture();
    assert.equal((await f.handler(request(null, "user", method))).status, 405);
    assert.deepEqual(f.calls, []);
  });
for (const body of [
  { old_record: { id: property, landlord_id: other } },
  { property_id: property, prefix: `${other}/` },
  { property_id: "../other" },
  [],
  null,
])
  test(`cleanup rejects untrusted shape ${JSON.stringify(body)}`, async () => {
    const f = cleanupFixture();
    assert.equal((await f.handler(request(body))).status, 400);
    assert.deepEqual(f.calls, ["auth"]);
  });
test("regular user cannot drain arbitrary cleanup jobs", async () => {
  const f = cleanupFixture();
  assert.equal((await f.handler(request({}))).status, 400);
  assert.deepEqual(f.calls, ["auth"]);
});
test("authenticated cleanup passes verified actor and property to queue authorization", async () => {
  const f = cleanupFixture();
  assert.equal(
    (await f.handler(request({ property_id: property }))).status,
    200,
  );
  assert.equal(f.calls[1], `claim:${property}:${owner}`);
  assert.ok(f.calls.includes("finish"));
});
test("no authorized committed deletion job means no storage removal", async () => {
  const f = cleanupFixture({ denied: true });
  assert.equal(
    (await f.handler(request({ property_id: property }))).status,
    200,
  );
  assert.deepEqual(f.calls, ["auth", `claim:${property}:${owner}`]);
});
test("machine worker can drain pending committed jobs without caller-supplied folders", async () => {
  const f = cleanupFixture({ worker: true });
  assert.equal((await f.handler(request({}))).status, 200);
  assert.equal(f.calls[1], "claim:null:null");
});
test("a job in backoff or running elsewhere is still reported pending", async () => {
  const f = cleanupFixture({ denied: true, pending: true });
  const result = await f.handler(request({ property_id: property }));
  assert.equal(result.status, 202);
  assert.equal((await result.json()).pending, true);
  assert.ok(!f.calls.includes("paths"));
});
for (const failure of ["paths", "remove"])
  test(`storage ${failure} failure leaves a retry and no completion`, async () => {
    const f = cleanupFixture({ fail: failure });
    const result = await f.handler(request({ property_id: property }));
    assert.equal(result.status, 202);
    assert.equal((await result.json()).pending, true);
    assert.ok(f.calls.includes("retry"));
    assert.ok(!f.calls.includes("finish"));
  });
test("cleanup rejects any returned path outside the committed job's prefix", async () => {
  const f = cleanupFixture({ paths: [`${other}/${property}/other.png`] });
  const result = await processPhotoCleanup(f.deps, property, owner);
  assert.equal(result.pending, true);
  assert.ok(!f.calls.some((call) => call.startsWith("remove:")));
});
test("completion requires database confirmation that no objects remain", async () => {
  const f = cleanupFixture({ finish: false });
  assert.equal(
    (await processPhotoCleanup(f.deps, property, owner)).pending,
    true,
  );
});
test("malformed JSON and oversized bodies never reach cleanup claims", async () => {
  for (const body of ["{", JSON.stringify({ property_id: "x".repeat(5000) })]) {
    const f = cleanupFixture();
    assert.equal(
      (
        await f.handler(
          new Request("https://example.invalid", {
            method: "POST",
            headers: { Authorization: "Bearer user" },
            body,
          }),
        )
      ).status,
      400,
    );
    assert.deepEqual(f.calls, ["auth"]);
  }
});

function userFixture(
  options: { anonymous?: boolean; allowed?: boolean; fail?: string } = {},
) {
  const calls: string[] = [];
  const deps: DeleteUserDependencies = {
    async getAuthUser(token) {
      calls.push("auth");
      return token === "invalid"
        ? null
        : { id: owner, is_anonymous: options.anonymous };
    },
    async allowed(id) {
      calls.push(`allowed:${id}`);
      if (options.fail === "allowed") throw new Error(privateDetail);
      return options.allowed ?? true;
    },
    async signOut() {
      calls.push("signOut");
      if (options.fail === "signOut") throw new Error(privateDetail);
    },
    async deleteUser(id) {
      calls.push(`delete:${id}`);
      if (options.fail === "delete") throw new Error(privateDetail);
    },
    async cleanup(id) {
      calls.push(`cleanup:${id}`);
      if (options.fail === "cleanup") throw new Error(privateDetail);
      return { pending: false };
    },
  };
  return { calls, handler: createDeleteUserHandler(deps) };
}
for (const token of [null, "invalid"])
  test(`account deletion rejects ${token ?? "missing"} token`, async () => {
    const f = userFixture();
    assert.equal((await f.handler(request({}, token))).status, 401);
    assert.deepEqual(f.calls, token ? ["auth"] : []);
  });
test("anonymous Auth user cannot delete an account through the endpoint", async () => {
  const f = userFixture({ anonymous: true });
  assert.equal((await f.handler(request({}))).status, 401);
  assert.deepEqual(f.calls, ["auth"]);
});
test("account deletion rejects forged user ID before side effects", async () => {
  const f = userFixture();
  assert.equal((await f.handler(request({ user_id: other }))).status, 403);
  assert.deepEqual(f.calls, ["auth"]);
});
for (const method of ["GET", "PUT", "DELETE"])
  test(`account deletion rejects ${method}`, async () => {
    const f = userFixture();
    assert.equal((await f.handler(request({}, "user", method))).status, 405);
    assert.deepEqual(f.calls, []);
  });
test("linked lease or commission blocks deletion and preserves sessions and files", async () => {
  const f = userFixture({ allowed: false });
  assert.equal((await f.handler(request({}))).status, 409);
  assert.deepEqual(f.calls, ["auth", `allowed:${owner}`]);
});
test("account deletion revokes sessions and commits Auth deletion before any photo cleanup", async () => {
  const f = userFixture();
  assert.equal((await f.handler(request({}))).status, 200);
  assert.deepEqual(f.calls, [
    "auth",
    `allowed:${owner}`,
    "signOut",
    `delete:${owner}`,
    `cleanup:${owner}`,
  ]);
});
for (const failure of ["allowed", "signOut", "delete"])
  test(`account ${failure} failure never purges photos or leaks details`, async () => {
    const f = userFixture({ fail: failure });
    const result = await f.handler(request({}));
    assert.equal(result.status, 500);
    assert.ok(!(await result.text()).includes(privateDetail));
    assert.ok(!f.calls.includes(`cleanup:${owner}`));
  });
test("post-commit cleanup failure still reports account deleted, with cleanup pending", async () => {
  const f = userFixture({ fail: "cleanup" });
  const result = await f.handler(request({}));
  assert.equal(result.status, 200);
  assert.equal((await result.json()).cleanup_pending, true);
});
