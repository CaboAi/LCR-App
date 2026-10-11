import assert from "node:assert/strict";
import { test } from "node:test";
import type { LeaseUploadStorage } from "./leaseDocumentUploads";

const { createLeaseDocumentVersion, uploadLeaseDocument } = (await import(
  new URL("./leaseDocumentUploads.ts", import.meta.url).href
)) as typeof import("./leaseDocumentUploads");
type Version = ReturnType<typeof createLeaseDocumentVersion>;

const leaseId = "2abc0000-0000-4000-8000-000000000001";
const versionId = "5def0000-0000-4000-8000-000000000001";
const secondVersionId = "5def0000-0000-4000-8000-000000000002";
const internalDetail = "sensitive_storage_backend_detail";

function fixture(options: { failure?: "return" | "throw" | "from" } = {}) {
  const calls = {
    buckets: [] as string[],
    uploads: [] as {
      path: string;
      body: Blob;
      options: { contentType: string; cacheControl: string; upsert: boolean };
    }[],
  };
  const objects = new Map<string, Blob>();
  const storage: LeaseUploadStorage = {
    from(bucket) {
      calls.buckets.push(bucket);
      if (options.failure === "from") throw new Error(internalDetail);
      return {
        async upload(path, body, uploadOptions) {
          calls.uploads.push({ path, body, options: uploadOptions });
          await Promise.resolve();
          if (options.failure === "throw") throw new Error(internalDetail);
          if (options.failure === "return")
            return { error: { message: internalDetail } };
          if (objects.has(path) && !uploadOptions.upsert) {
            return { error: { message: internalDetail, statusCode: "409" } };
          }
          objects.set(path, body);
          return { error: null };
        },
      };
    },
  };
  return { storage, calls, objects };
}

function safeError(error: unknown): boolean {
  assert.ok(error instanceof Error);
  assert.ok(error.message.length > 0);
  assert.ok(!error.message.includes(internalDetail));
  return true;
}

test("document version: creates one immutable descriptor from exactly one UUID", () => {
  let generated = 0;
  const version = createLeaseDocumentVersion(leaseId, () => {
    generated += 1;
    return versionId;
  });
  assert.deepEqual(version, { leaseId, versionId });
  assert.equal(generated, 1);
  assert.equal(Object.isFrozen(version), true);
  assert.throws(() => {
    (version as unknown as { versionId: string }).versionId = secondVersionId;
  }, TypeError);
  assert.deepEqual(version, { leaseId, versionId });
});

for (const invalidLeaseId of [
  "",
  "invalid",
  leaseId.toUpperCase(),
  `${leaseId} `,
  `${leaseId}\n`,
  `${leaseId}/../other`,
]) {
  test(`document version: rejects invalid lease ID ${JSON.stringify(invalidLeaseId)} before UUID generation`, () => {
    let generated = 0;
    assert.throws(() =>
      createLeaseDocumentVersion(invalidLeaseId, () => {
        generated += 1;
        return versionId;
      }),
    );
    assert.equal(generated, 0);
  });
}

for (const invalidVersionId of [
  "",
  "invalid",
  versionId.toUpperCase(),
  `${versionId} `,
  `${versionId}\n`,
  `${versionId}%2Fsignature.png`,
]) {
  test(`document version: rejects invalid generated version ID ${JSON.stringify(invalidVersionId)}`, () => {
    assert.throws(() =>
      createLeaseDocumentVersion(leaseId, () => invalidVersionId),
    );
  });
}

for (const [kind, filename, contentType] of [
  ["signature", "signature.png", "image/png"],
  ["pdf", "lease-signed.pdf", "application/pdf"],
] as const) {
  test(`document upload: ${kind} uses a new version path with overwrite disabled`, async () => {
    const context = fixture();
    const version = createLeaseDocumentVersion(leaseId, () => versionId);
    const body = new Blob(["synthetic fixture"], { type: contentType });
    const path = `${leaseId}/versions/${versionId}/${filename}`;
    assert.equal(
      await uploadLeaseDocument(context.storage, version, kind, body),
      path,
    );
    assert.deepEqual(context.calls, {
      buckets: ["leases"],
      uploads: [
        {
          path,
          body,
          options: { contentType, cacheControl: "0", upsert: false },
        },
      ],
    });
    assert.equal(context.objects.get(path), body);
  });
}

test("document upload: signature and PDF share one version but have distinct immutable keys", async () => {
  const context = fixture();
  const version = createLeaseDocumentVersion(leaseId, () => versionId);
  const signature = new Blob(["synthetic signature"], { type: "image/png" });
  const pdf = new Blob(["synthetic PDF"], { type: "application/pdf" });
  const paths = await Promise.all([
    uploadLeaseDocument(context.storage, version, "signature", signature),
    uploadLeaseDocument(context.storage, version, "pdf", pdf),
  ]);
  assert.deepEqual(paths, [
    `${leaseId}/versions/${versionId}/signature.png`,
    `${leaseId}/versions/${versionId}/lease-signed.pdf`,
  ]);
  assert.equal(context.objects.size, 2);
});

for (const invalid of [
  { leaseId: "invalid", versionId },
  { leaseId: leaseId.toUpperCase(), versionId },
  { leaseId, versionId: "invalid" },
  { leaseId, versionId: versionId.toUpperCase() },
  { leaseId: `${leaseId}/../other`, versionId },
  { leaseId, versionId: `${versionId}%2Fsignature.png` },
]) {
  test(`document upload: revalidates descriptor ${JSON.stringify(invalid)} before storage`, async () => {
    const context = fixture();
    await assert.rejects(() =>
      uploadLeaseDocument(
        context.storage,
        invalid as unknown as Version,
        "pdf",
        new Blob(["fixture"]),
      ),
    );
    assert.deepEqual(context.calls, { buckets: [], uploads: [] });
  });
}

test("document upload: rejects an unsupported kind before storage", async () => {
  const context = fixture();
  const version = createLeaseDocumentVersion(leaseId, () => versionId);
  const kind = "html" as Parameters<typeof uploadLeaseDocument>[2];
  await assert.rejects(() =>
    uploadLeaseDocument(context.storage, version, kind, new Blob(["fixture"])),
  );
  assert.deepEqual(context.calls, { buckets: [], uploads: [] });
});

for (const failure of ["return", "throw", "from"] as const) {
  test(`document upload: ${failure} storage failure is generic`, async () => {
    const context = fixture({ failure });
    const version = createLeaseDocumentVersion(leaseId, () => versionId);
    await assert.rejects(
      () =>
        uploadLeaseDocument(
          context.storage,
          version,
          "pdf",
          new Blob(["fixture"]),
        ),
      safeError,
    );
    assert.equal(context.objects.size, 0);
  });
}

test("document upload: separate versions never share an object key", async () => {
  const context = fixture();
  const first = createLeaseDocumentVersion(leaseId, () => versionId);
  const second = createLeaseDocumentVersion(leaseId, () => secondVersionId);
  const body = new Blob(["synthetic fixture"]);
  const paths = await Promise.all([
    uploadLeaseDocument(context.storage, first, "pdf", body),
    uploadLeaseDocument(context.storage, second, "pdf", body),
  ]);
  assert.notEqual(paths[0], paths[1]);
  assert.equal(context.objects.size, 2);
});

test("document upload: concurrent same-version attempts preserve the winning bytes", async () => {
  const context = fixture();
  const version = createLeaseDocumentVersion(leaseId, () => versionId);
  const first = new Blob(["first synthetic PDF"]);
  const second = new Blob(["second synthetic PDF"]);
  const results = await Promise.allSettled([
    uploadLeaseDocument(context.storage, version, "pdf", first),
    uploadLeaseDocument(context.storage, version, "pdf", second),
  ]);
  assert.equal(
    results.filter((result) => result.status === "fulfilled").length,
    1,
  );
  const rejected = results.find((result) => result.status === "rejected");
  assert.ok(rejected && rejected.status === "rejected");
  safeError(rejected.reason);
  const winner = results.findIndex((result) => result.status === "fulfilled");
  assert.equal(
    context.objects.get(`${leaseId}/versions/${versionId}/lease-signed.pdf`),
    winner === 0 ? first : second,
  );
  assert.equal(context.objects.size, 1);
  assert.ok(
    context.calls.uploads.every((call) => call.options.upsert === false),
  );
});
