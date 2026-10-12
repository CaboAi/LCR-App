import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const backend = "https://kcabxjlytexswalqdvut.supabase.co";
assert.equal(env.LCR_TEST_PROJECT_REF, "kcabxjlytexswalqdvut");
assert.equal(env.SUPABASE_URL, backend);
assert.ok(env.SUPABASE_PUBLISHABLE_KEY);
const phase = env.LCR_STORAGE_PHASE;
assert.ok(["upload", "verify", "cleanup"].includes(phase));
const leaseId = "24000000-0000-4000-8000-000000000001";
const paths = [`${leaseId}/lease-signed.pdf`, `${leaseId}/signature.png`];
const payloads = [
  "%PDF-1.4\nSynthetic private lease fixture\n%%EOF",
  "Synthetic signature fixture",
];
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
    id: `14000000-0000-4000-8000-00000000000${index + 1}`,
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
    "Synthetic token identity mismatch",
  );
}

if (phase === "upload") {
  for (const [index, path] of paths.entries()) {
    const { error } = await actors[0].client.storage
      .from("leases")
      .upload(path, payloads[index], {
        contentType: index === 0 ? "application/pdf" : "image/png",
        cacheControl: "0",
        upsert: false,
      });
    assert.ok(!error, "Synthetic upload failed");
  }
  console.log(JSON.stringify({ phase, uploaded: paths.length }));
} else if (phase === "cleanup") {
  const { error } = await actors[0].client.storage.from("leases").remove(paths);
  assert.ok(!error, "Synthetic byte cleanup failed");
  const { data, error: listError } = await actors[0].client.storage
    .from("leases")
    .list(leaseId);
  assert.ok(!listError && data.length === 0, "Synthetic objects remain");
  console.log(
    JSON.stringify({ phase, removed: paths.length, remaining: data.length }),
  );
} else {
  const { getLeaseDownloadUrl } = await import(
    new URL("../src/services/leaseDocumentAccess.ts", import.meta.url).href
  );
  const results = [];
  async function fetched(url) {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    return {
      status: response.status,
      body: await response.text(),
      cacheControl: response.headers.get("cache-control"),
    };
  }
  for (const actor of actors.slice(0, 3)) {
    for (const [index, path] of paths.entries()) {
      const ref =
        actor.label === "OWNER"
          ? `${backend}/storage/v1/object/public/leases/${path}`
          : path;
      const url = await getLeaseDownloadUrl(
        actor.client.storage,
        backend,
        leaseId,
        ref,
      );
      const result = await fetched(url);
      assert.equal(result.status, 200);
      assert.equal(result.body, payloads[index]);
      // Some hosted signed responses omit this header; record that limitation.
      assert.ok(
        !/(?:^|[,\s])(?:s-maxage|max-age)=[1-9]/.test(
          result.cacheControl ?? "",
        ),
        "Signed response advertises positive cache lifetime",
      );
      results.push({
        case: `${actor.label} signed download ${index + 1}`,
        status: result.status,
        cache_control: result.cacheControl,
      });
    }
    const { data, error } = await actor.client.storage
      .from("leases")
      .list(leaseId);
    assert.ok(!error && data.length === 2, "Participant list failed");
    results.push({ case: `${actor.label} list`, objects: data.length });
  }
  for (const [label, client] of [
    ["OUTSIDER", actors[3].client],
    ["ANON", anonymous],
  ]) {
    for (const path of paths) {
      const signed = await client.storage
        .from("leases")
        .createSignedUrl(path, 60);
      assert.ok(signed.error && !signed.data, "Unauthorized signed URL minted");
      const direct = await client.storage.from("leases").download(path);
      assert.ok(
        direct.error && !direct.data,
        "Unauthorized authenticated download",
      );
    }
    const list = await client.storage.from("leases").list(leaseId);
    assert.ok(list.error || list.data?.length === 0, "Unauthorized listing");
    results.push({ case: `${label} cannot sign/download/list`, denied: true });
  }
  for (const path of paths) {
    for (const query of ["", `?f04=${Date.now()}`]) {
      const result = await fetched(
        `${backend}/storage/v1/object/public/leases/${path}${query}`,
      );
      assert.notEqual(result.status, 200, "Old public URL remains readable");
      assert.notEqual(result.body, payloads[paths.indexOf(path)]);
      results.push({
        case: `old public route denied${query ? " fresh" : ""}`,
        status: result.status,
      });
    }
  }
  const short = await actors[0].client.storage
    .from("leases")
    .createSignedUrl(paths[0], 3, { download: true });
  assert.ok(!short.error && short.data?.signedUrl);
  const before = await fetched(short.data.signedUrl);
  assert.equal(before.status, 200);
  await new Promise((resolve) => setTimeout(resolve, 6500));
  const after = await fetched(short.data.signedUrl);
  assert.notEqual(after.status, 200, "Expired bearer URL remains readable");
  results.push({
    case: "same signed URL before/after expiry",
    before_status: before.status,
    after_status: after.status,
  });
  console.log(
    JSON.stringify(
      {
        phase,
        passed: true,
        authenticated_identities_verified: actors.length,
        cases: results,
      },
      null,
      2,
    ),
  );
}
