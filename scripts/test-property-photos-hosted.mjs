// Real Storage bytes, reserved synthetic Auth users, fixed isolated demo only.
// The operator owns fixture creation, reassignment and final privileged cleanup.
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const url = "https://kcabxjlytexswalqdvut.supabase.co";
const user = (n) => `17000000-0000-4000-8000-00000000000${n}`;
const property = (n) => `47000000-0000-4000-8000-00000000000${n}`;
const folder = (n) => `${user(n === 2 ? 4 : 1)}/${property(n)}`;
const original = `${folder(1)}/original.jpg`;
const agentOriginal = `${folder(1)}/agent-owned.jpg`;
const otherOriginal = `${folder(2)}/original.jpg`;
const thirdOriginal = `${folder(3)}/original.jpg`;
const otherBucket = "f07-other";
const originalBytes = "Synthetic public listing photo original";
const agentBytes = "Synthetic photo originally uploaded by assigned agent";
const options = { contentType: "image/jpeg", cacheControl: "0", upsert: false };
const results = [];
const phase = env.LCR_STORAGE_PHASE;
if (phase === "manifest") {
  console.log(
    JSON.stringify(
      {
        projectRef: "kcabxjlytexswalqdvut",
        users: [
          "OWNER",
          "AGENT",
          "RENTER",
          "OUTSIDER",
          "UNASSIGNED_AGENT",
          "ANONYMOUS_AUTH",
        ].map((label, i) => ({ label, id: user(i + 1), isAnonymous: i === 5 })),
        properties: [1, 2, 3].map((i) => ({
          id: property(i),
          landlordId: user(i === 2 ? 4 : 1),
          agentId: user(i === 1 ? 2 : 5),
          folder: folder(i),
        })),
        phases: ["verify", "reassigned", "cleanup"],
        otherBucket,
        otherBucketPolicy:
          "Temporary narrow owner1 INSERT/SELECT/UPDATE/DELETE for exact f07-other/original.jpg and f07-other/moved.jpg; drop after cleanup",
        reassignment: {
          propertyId: property(1),
          previousAgent: user(2),
          newAgent: user(5),
        },
      },
      null,
      2,
    ),
  );
  process.exit(0);
}
assert.equal(env.LCR_TEST_PROJECT_REF, "kcabxjlytexswalqdvut");
assert.equal(env.SUPABASE_URL, url);
assert.ok(env.SUPABASE_PUBLISHABLE_KEY);
assert.ok(["verify", "reassigned", "cleanup"].includes(phase));
const client = (token) =>
  createClient(url, env.SUPABASE_PUBLISHABLE_KEY, {
    ...(token
      ? { global: { headers: { Authorization: `Bearer ${token}` } } }
      : {}),
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
const actors = [
  "OWNER",
  "AGENT",
  "RENTER",
  "OUTSIDER",
  "UNASSIGNED_AGENT",
  "ANONYMOUS_AUTH",
].map((label, i) => {
  const token = env[`LCR_TEST_${label}_TOKEN`];
  assert.ok(token, `Missing synthetic ${label} token`);
  return {
    label,
    token,
    id: user(i + 1),
    client: client(token),
    allowed: i < 2,
  };
});
const anonymous = { label: "ANON", client: client(), allowed: false };
const owner = actors[0];
const agent = actors[1];
const bucket = (actor, name = "property-photos") =>
  actor.client.storage.from(name);
async function check(label, run) {
  try {
    await run();
  } catch (error) {
    throw new Error(`Check failed: ${label}`, { cause: error });
  }
  results.push({ check: label, passed: true });
}
async function allowed(operation) {
  const result = await operation;
  assert.equal(result.error, null, "Authorized Storage operation failed");
  return result.data;
}
async function denied(operation) {
  const result = await operation;
  assert.ok(result.error, "Unauthorized Storage operation succeeded");
}
async function contents(path, actor = anonymous, name = "property-photos") {
  const blob = await allowed(bucket(actor, name).download(path));
  assert.ok(blob);
  return blob.text();
}
async function originalUnchanged() {
  assert.equal(await contents(original), originalBytes);
  assert.equal(await contents(agentOriginal), agentBytes);
}
async function deniedDelete(actor, path = original) {
  const r = await bucket(actor).remove([path]);
  assert.ok(
    r.error || r.data?.length === 0,
    "Unauthorized delete removed a photo",
  );
}
for (const [index, actor] of actors.entries()) {
  await check(`${actor.label} genuine Auth identity`, async () => {
    const { data, error } = await actor.client.auth.getUser(actor.token);
    assert.equal(error, null);
    assert.equal(data.user?.id, actor.id);
    assert.equal(data.user?.is_anonymous, index === 5);
  });
}

if (phase === "cleanup") {
  // Traverse only the exact reserved property folders. This also removes any
  // unexpectedly permitted attack destination left by an interrupted red run.
  for (const [n, actor] of [
    [1, owner],
    [2, actors[3]],
    [3, owner],
  ]) {
    await check(`Remove synthetic photo bytes in property ${n}`, async () => {
      const files = await allowed(
        bucket(actor).list(folder(n), { limit: 1000 }),
      );
      assert.ok(
        files.every((file) => file.id),
        "Unexpected nested fixture directory",
      );
      const paths = files.map((file) => `${folder(n)}/${file.name}`);
      if (paths.length) await allowed(bucket(actor).remove(paths));
      assert.equal((await allowed(bucket(actor).list(folder(n)))).length, 0);
    });
  }
  await check("Remove synthetic cross-bucket bytes", async () => {
    const files = await allowed(
      bucket(owner, otherBucket).list("", { limit: 1000 }),
    );
    assert.ok(
      files.every((file) => ["original.jpg", "moved.jpg"].includes(file.name)),
    );
    if (files.length)
      await allowed(
        bucket(owner, otherBucket).remove(files.map((file) => file.name)),
      );
    assert.equal(
      (await allowed(bucket(owner, otherBucket).list(""))).length,
      0,
    );
  });
} else if (phase === "reassigned") {
  // Operator first sets property1.agent_id = user5; no credentials or parent
  // writes are available to this script.
  for (const previous of [original, agentOriginal]) {
    await check("Previous agent cannot update after reassignment", () =>
      denied(bucket(agent).update(previous, "stale agent", options)),
    );
    await check("Previous agent cannot upsert after reassignment", () =>
      denied(
        bucket(agent).upload(previous, "stale agent", {
          ...options,
          upsert: true,
        }),
      ),
    );
    await check("Previous agent cannot delete after reassignment", () =>
      deniedDelete(agent, previous),
    );
  }
  await check("Previous agent cannot upload after reassignment", () =>
    denied(
      bucket(agent).upload(
        `${folder(1)}/stale-new.jpg`,
        "stale agent",
        options,
      ),
    ),
  );
  await check("Previous agent cannot mint stale signed upload", () =>
    denied(
      bucket(agent).createSignedUploadUrl(`${folder(1)}/stale-signed.jpg`),
    ),
  );
  await check("Reassignment preserves original bytes", originalUnchanged);
  const reassignedPath = `${folder(1)}/new-agent.jpg`;
  await check("New assigned agent uploads canonical owner folder", () =>
    allowed(bucket(actors[4]).upload(reassignedPath, "new agent", options)),
  );
  await check("New assigned agent updates another uploader's photo", () =>
    allowed(
      bucket(actors[4]).update(agentOriginal, "new agent replacement", options),
    ),
  );
  await check("New assigned agent replacement bytes are readable", async () =>
    assert.equal(await contents(agentOriginal), "new agent replacement"),
  );
  await check("New assigned agent deletes their uploaded photo", async () => {
    const removed = await allowed(bucket(actors[4]).remove([reassignedPath]));
    assert.equal(removed.length, 1);
  });
  await check("Owner retains update authority after reassignment", () =>
    allowed(bucket(owner).update(agentOriginal, agentBytes, options)),
  );
  await check("Owner restore is exact", originalUnchanged);
} else {
  await check("Owner creates canonical property photo", () =>
    allowed(bucket(owner).upload(original, originalBytes, options)),
  );
  await check("Assigned agent creates canonical owner-folder photo", () =>
    allowed(bucket(agent).upload(agentOriginal, agentBytes, options)),
  );
  await check("Other owner creates unrelated public property photo", () =>
    allowed(
      bucket(actors[3]).upload(
        otherOriginal,
        "Synthetic other property",
        options,
      ),
    ),
  );
  await check("Owner creates second owned property photo", () =>
    allowed(
      bucket(owner).upload(thirdOriginal, "Synthetic third property", options),
    ),
  );
  await check("Owner seeds authorized other-bucket fixture", () =>
    allowed(
      bucket(owner, otherBucket).upload(
        "original.jpg",
        "Synthetic other bucket",
        options,
      ),
    ),
  );
  for (const actor of [...actors, anonymous]) {
    await check(`${actor.label} reads public photo bytes`, async () =>
      assert.equal(await contents(original, actor), originalBytes),
    );
    await check(`${actor.label} lists public photo metadata`, async () => {
      const rows = await allowed(bucket(actor).list(folder(1)));
      assert.ok(rows.some((row) => row.name === "original.jpg"));
    });
    if (actor.allowed) {
      const path = `${folder(1)}/matrix-${actor.label.toLowerCase()}.jpg`;
      const moved = path.replace(".jpg", "-moved.jpg");
      const copied = path.replace(".jpg", "-copied.jpg");
      await check(`${actor.label} upload succeeds`, () =>
        allowed(bucket(actor).upload(path, "matrix original", options)),
      );
      await check(`${actor.label} update succeeds`, () =>
        allowed(bucket(actor).update(path, "matrix updated", options)),
      );
      await check(`${actor.label} upsert succeeds`, () =>
        allowed(
          bucket(actor).upload(path, "matrix upsert", {
            ...options,
            upsert: true,
          }),
        ),
      );
      await check(`${actor.label} upsert bytes exact`, async () =>
        assert.equal(await contents(path), "matrix upsert"),
      );
      await check(`${actor.label} move succeeds`, () =>
        allowed(bucket(actor).move(path, moved)),
      );
      await check(`${actor.label} copy succeeds`, () =>
        allowed(bucket(actor).copy(moved, copied)),
      );
      await check(`${actor.label} copy bytes exact`, async () =>
        assert.equal(await contents(copied), "matrix upsert"),
      );
      await check(`${actor.label} delete succeeds`, async () => {
        const data = await allowed(bucket(actor).remove([moved, copied]));
        assert.equal(data.length, 2);
      });
    } else {
      const fresh = `${folder(1)}/denied-${actor.label.toLowerCase()}.jpg`;
      await check(`${actor.label} known-folder upload denied`, () =>
        denied(bucket(actor).upload(fresh, "attack", options)),
      );
      await check(`${actor.label} known-object update denied`, () =>
        denied(bucket(actor).update(original, "attack", options)),
      );
      await check(`${actor.label} known-object upsert denied`, () =>
        denied(
          bucket(actor).upload(original, "attack", {
            ...options,
            upsert: true,
          }),
        ),
      );
      await check(`${actor.label} known-object move denied`, () =>
        denied(bucket(actor).move(original, fresh)),
      );
      await check(`${actor.label} unauthorized copy destination denied`, () =>
        denied(bucket(actor).copy(original, fresh)),
      );
      await check(`${actor.label} known-object delete denied`, () =>
        deniedDelete(actor),
      );
      await check(
        `${actor.label} failed attempts preserve bytes`,
        originalUnchanged,
      );
    }
    await check(`${actor.label} signed-upload capability denied`, () =>
      denied(
        bucket(actor).createSignedUploadUrl(
          `${folder(1)}/signed-${actor.label.toLowerCase()}.jpg`,
        ),
      ),
    );
    await check(`${actor.label} signed-upsert capability denied`, () =>
      denied(bucket(actor).createSignedUploadUrl(original, { upsert: true })),
    );
  }
  await check("Anonymous public URL remains readable", async () => {
    const response = await fetch(
      `${url}/storage/v1/object/public/property-photos/${original}`,
      { signal: AbortSignal.timeout(20000), cache: "no-store" },
    );
    assert.equal(response.status, 200);
    assert.equal(await response.text(), originalBytes);
  });
  for (const [label, path] of [
    ["forged owner", `${user(4)}/${property(1)}/forged.jpg`],
    [
      "missing property",
      `${user(1)}/47000000-0000-4000-8000-000000000099/missing.jpg`,
    ],
    ["malformed property", `${user(1)}/not-a-uuid/malformed.jpg`],
    ["nested filename", `${folder(1)}/nested/invalid.jpg`],
    ["other property under own prefix", `${user(1)}/${property(2)}/forged.jpg`],
  ]) {
    await check(`Owner cannot upload ${label}`, () =>
      denied(bucket(owner).upload(path, "invalid destination", options)),
    );
    await check(`Owner cannot move into ${label}`, () =>
      denied(bucket(owner).move(original, path)),
    );
  }
  await check("Agent cannot use their own id instead of owner prefix", () =>
    denied(
      bucket(agent).upload(
        `${user(2)}/${property(1)}/forged.jpg`,
        "wrong owner",
        options,
      ),
    ),
  );
  await check("Owner cannot move photo into another owner's property", () =>
    denied(bucket(owner).move(original, `${folder(2)}/forbidden-move.jpg`)),
  );
  await check("Destination owner cannot move another owner's source", () =>
    denied(
      bucket(owner).move(otherOriginal, `${folder(1)}/forbidden-source.jpg`),
    ),
  );
  await check("Agent cannot move to unassigned property", () =>
    denied(
      bucket(agent).move(original, `${folder(3)}/forbidden-agent-move.jpg`),
    ),
  );
  const ownerMoved = `${folder(3)}/owner-moved.jpg`;
  await check("Owner can move between two owned properties", () =>
    allowed(bucket(owner).move(thirdOriginal, `${folder(1)}/owner-moved.jpg`)),
  );
  await check("Owner can restore cross-property move", () =>
    allowed(bucket(owner).move(`${folder(1)}/owner-moved.jpg`, ownerMoved)),
  );
  await check(
    "Owner can copy public unrelated source into owned property",
    () =>
      allowed(
        bucket(owner).copy(otherOriginal, `${folder(1)}/public-copy.jpg`),
      ),
  );
  await check("Copied public source bytes exact", async () =>
    assert.equal(
      await contents(`${folder(1)}/public-copy.jpg`),
      "Synthetic other property",
    ),
  );
  await check("Outsider cannot copy into another owner's property", () =>
    denied(
      bucket(actors[3]).copy(
        otherOriginal,
        `${folder(1)}/forbidden-public-copy.jpg`,
      ),
    ),
  );
  await check("Outsider cannot move photo to another bucket", () =>
    denied(
      bucket(actors[3]).move(original, "moved.jpg", {
        destinationBucket: otherBucket,
      }),
    ),
  );
  await check("Owner can move photo out with other-bucket permission", () =>
    allowed(
      bucket(owner).move(`${folder(1)}/public-copy.jpg`, "moved.jpg", {
        destinationBucket: otherBucket,
      }),
    ),
  );
  await check("Owner can move other-bucket file into authorized property", () =>
    allowed(
      bucket(owner, otherBucket).move(
        "moved.jpg",
        `${folder(1)}/cross-bucket.jpg`,
        { destinationBucket: "property-photos" },
      ),
    ),
  );
  await check("Owner can copy other-bucket file into authorized property", () =>
    allowed(
      bucket(owner, otherBucket).copy(
        "original.jpg",
        `${folder(1)}/other-bucket-copy.jpg`,
        { destinationBucket: "property-photos" },
      ),
    ),
  );
  await check(
    "Owner cannot copy into unauthorized property from other bucket",
    () =>
      denied(
        bucket(owner, otherBucket).copy(
          "original.jpg",
          `${folder(2)}/forbidden-cross-copy.jpg`,
          { destinationBucket: "property-photos" },
        ),
      ),
  );
  await check(
    "Owner cannot move into unauthorized property from other bucket",
    () =>
      denied(
        bucket(owner, otherBucket).move(
          "original.jpg",
          `${folder(2)}/forbidden-cross-move.jpg`,
          { destinationBucket: "property-photos" },
        ),
      ),
  );
  await check("Photo cannot move into protected leases bucket", () =>
    denied(
      bucket(owner).move(
        original,
        "27000000-0000-4000-8000-000000000001/signature.png",
        { destinationBucket: "leases" },
      ),
    ),
  );
  await check("Photo cannot copy into protected leases bucket", () =>
    denied(
      bucket(owner).copy(
        original,
        "27000000-0000-4000-8000-000000000001/signature.png",
        { destinationBucket: "leases" },
      ),
    ),
  );
  await check(
    "All denied routes preserve original photo bytes",
    originalUnchanged,
  );
}
console.log(
  JSON.stringify(
    {
      phase,
      projectRef: env.LCR_TEST_PROJECT_REF,
      checks: results.length,
      results,
    },
    null,
    2,
  ),
);
