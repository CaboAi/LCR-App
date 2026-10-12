import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const backend = "https://kcabxjlytexswalqdvut.supabase.co";
assert.equal(env.LCR_TEST_PROJECT_REF, "kcabxjlytexswalqdvut");
assert.equal(env.SUPABASE_URL, backend);
assert.ok(env.SUPABASE_PUBLISHABLE_KEY);
const phase = env.LCR_STORAGE_PHASE;
assert.ok(["verify", "active", "cleanup"].includes(phase));
const leaseId = "25000000-0000-4000-8000-000000000001";
const versionId = "55000000-0000-4000-8000-000000000001";
const prefix = `${leaseId}/versions/${versionId}`;
const signaturePath = `${prefix}/signature.png`;
const pdfPath = `${prefix}/lease-signed.pdf`;
const racePath = `${leaseId}/versions/55000000-0000-4000-8000-000000000002/signature.png`;
const freshPath = `${leaseId}/versions/55000000-0000-4000-8000-000000000003/signature.png`;
const paths = [signaturePath, pdfPath, racePath];
const results = [];
const options = { cacheControl: "0", contentType: "image/png", upsert: false };
const actors = ["OWNER", "AGENT", "RENTER", "OUTSIDER"].map((label, index) => {
  const token = env[`LCR_TEST_${label}_TOKEN`];
  assert.ok(token);
  const client = createClient(backend, env.SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return {
    label,
    token,
    client,
    id: `15000000-0000-4000-8000-00000000000${index + 1}`,
  };
});
const anonymous = createClient(backend, env.SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});
for (const actor of actors) {
  const { data, error } = await actor.client.auth.getUser(actor.token);
  assert.ok(
    !error && data.user?.id === actor.id,
    "Synthetic identity mismatch",
  );
}
const renter = actors[2].client.storage.from("leases");
async function check(label, run) {
  await run();
  results.push({ check: label, passed: true });
}
async function expectDenied(request) {
  const result = await request;
  assert.ok(result.error, "Unauthorized storage operation succeeded");
}
async function content(client, path) {
  const { data, error } = await client.storage.from("leases").download(path);
  assert.ok(!error && data, "Participant download failed");
  return data.text();
}

if (phase === "cleanup") {
  const result = await actors[0].client.storage.from("leases").remove(paths);
  assert.ok(!result.error, "Synthetic byte cleanup failed");
  for (const folder of [prefix, racePath.slice(0, racePath.lastIndexOf("/"))]) {
    const { data, error } = await actors[0].client.storage
      .from("leases")
      .list(folder);
    assert.ok(!error && data.length === 0, "Synthetic files remain");
  }
  results.push({ check: "Remove three synthetic byte objects", passed: true });
} else if (phase === "active") {
  await check("Active lease denies new renter upload", () =>
    expectDenied(renter.upload(freshPath, "late", options)),
  );
  await check("Active lease denies overwrite", () =>
    expectDenied(
      renter.upload(signaturePath, "late", { ...options, upsert: true }),
    ),
  );
  await check("Active lease retains original bytes", async () =>
    assert.equal(
      await content(actors[2].client, signaturePath),
      "Synthetic signature original",
    ),
  );
  await check("Active lease denies signed upload capability", () =>
    expectDenied(renter.createSignedUploadUrl(freshPath, { upsert: true })),
  );
} else {
  const { createLeaseDocumentVersion, uploadLeaseDocument } = await import(
    new URL("../src/services/leaseDocumentUploads.ts", import.meta.url).href
  );
  const version = createLeaseDocumentVersion(leaseId, () => versionId);
  await check(
    "Renter uploads shared immutable version through app helper",
    async () => {
      assert.equal(
        await uploadLeaseDocument(
          actors[2].client.storage,
          version,
          "signature",
          new Blob(["Synthetic signature original"]),
        ),
        signaturePath,
      );
      assert.equal(
        await uploadLeaseDocument(
          actors[2].client.storage,
          version,
          "pdf",
          new Blob(["%PDF-1.4\nSynthetic immutable lease\n%%EOF"]),
        ),
        pdfPath,
      );
    },
  );
  for (const actor of actors.slice(0, 3)) {
    await check(`${actor.label} reads versioned signature`, async () =>
      assert.equal(
        await content(actor.client, signaturePath),
        "Synthetic signature original",
      ),
    );
  }
  for (const actor of [
    actors[0],
    actors[1],
    actors[3],
    { label: "ANON", client: anonymous },
  ]) {
    await check(`${actor.label} cannot upload known lease path`, () =>
      expectDenied(
        actor.client.storage
          .from("leases")
          .upload(freshPath, "forged", options),
      ),
    );
  }
  for (const path of [
    `${leaseId}/signature.png`,
    `${leaseId}/versions/not-uuid/signature.png`,
    `${prefix}/other.png`,
    `25000000-0000-4000-8000-000000000099/versions/${versionId}/signature.png`,
  ]) {
    await check(
      "Renter cannot upload legacy, malformed or other-lease path",
      () => expectDenied(renter.upload(path, "forged", options)),
    );
  }
  for (const actor of actors) {
    const bucket = actor.client.storage.from("leases");
    await check(`${actor.label} cannot upsert existing signature`, () =>
      expectDenied(
        bucket.upload(signaturePath, "replacement", {
          ...options,
          upsert: true,
        }),
      ),
    );
    await check(`${actor.label} cannot update existing signature`, () =>
      expectDenied(bucket.update(signaturePath, "replacement", options)),
    );
    await check(`${actor.label} cannot move existing signature`, () =>
      expectDenied(bucket.move(signaturePath, freshPath)),
    );
    await check(`${actor.label} cannot copy existing signature`, () =>
      expectDenied(bucket.copy(signaturePath, freshPath)),
    );
    await check(`${actor.label} cannot delete existing signature`, async () => {
      const response = await bucket.remove([signaturePath]);
      assert.ok(
        response.error || response.data?.length === 0,
        "Delete removed immutable object",
      );
    });
    await check(`${actor.label} cannot mint signed upload for new path`, () =>
      expectDenied(bucket.createSignedUploadUrl(freshPath)),
    );
    await check(
      `${actor.label} cannot mint signed upsert for existing path`,
      () =>
        expectDenied(
          bucket.createSignedUploadUrl(signaturePath, { upsert: true }),
        ),
    );
  }
  await check("Duplicate create fails and preserves bytes", async () => {
    await expectDenied(renter.upload(signaturePath, "duplicate", options));
    assert.equal(
      await content(actors[2].client, signaturePath),
      "Synthetic signature original",
    );
  });
  await check(
    "Concurrent same-path create has exactly one winner",
    async () => {
      const attempts = await Promise.all([
        renter.upload(racePath, "first", options),
        renter.upload(racePath, "second", options),
      ]);
      assert.equal(attempts.filter((result) => !result.error).length, 1);
      const winner = attempts[0].error ? "second" : "first";
      assert.equal(await content(actors[2].client, racePath), winner);
    },
  );
  await check(
    "All attack routes preserve signature and PDF bytes",
    async () => {
      assert.equal(
        await content(actors[2].client, signaturePath),
        "Synthetic signature original",
      );
      assert.equal(
        await content(actors[2].client, pdfPath),
        "%PDF-1.4\nSynthetic immutable lease\n%%EOF",
      );
    },
  );
  await check("Outsider cannot read versioned bytes", () =>
    expectDenied(
      actors[3].client.storage.from("leases").download(signaturePath),
    ),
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
