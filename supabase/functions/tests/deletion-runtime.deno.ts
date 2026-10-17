import assert from "node:assert/strict";
import {
  cleanupDependencies,
  deleteUserDependencies,
} from "../_shared/deletion-runtime.ts";
import { createPhotoCleanupHandler } from "../_shared/photo-cleanup-handler.ts";
import { createDeleteUserHandler } from "../_shared/delete-user-handler.ts";

const owner = "10000000-0000-4000-8000-000000000001";
const property = "40000000-0000-4000-8000-000000000001";
const workerSecret = "synthetic-local-only-worker-secret-123456";
const job = {
  id: "60000000-0000-4000-8000-000000000001",
  claim_token: "70000000-0000-4000-8000-000000000001",
  bucket: "property-photos",
  prefix: `${owner}/${property}/`,
};
const keys = [
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "PHOTO_CLEANUP_SECRET",
];

async function transportTest(
  options: {
    worker?: boolean;
    banned?: boolean;
    anonymous?: boolean;
    blocked?: boolean;
    deleteFailure?: boolean;
    storageFailure?: boolean;
    invalidBucket?: boolean;
    networkFailure?: boolean;
  },
  run: (
    result: Response,
    calls: { path: string; method: string; body: unknown }[],
  ) => Promise<void>,
  account = false,
) {
  const oldFetch = globalThis.fetch;
  const oldEnv = keys.map((key) => Deno.env.get(key));
  [
    "https://example.invalid",
    "synthetic-public-key",
    "synthetic-server-key",
    workerSecret,
  ].forEach((value, i) => Deno.env.set(keys[i], value));
  const calls: { path: string; method: string; body: unknown }[] = [];
  let claims = 0,
    batches = 0;
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    assert.equal(url.origin, "https://example.invalid");
    const raw = await req.text();
    const body = raw ? JSON.parse(raw) : null;
    calls.push({ path: url.pathname + url.search, method: req.method, body });
    if (url.pathname === "/auth/v1/user")
      return json({
        id: owner,
        is_anonymous: options.anonymous ?? false,
        banned_until: options.banned ? "2999-01-01T00:00:00Z" : undefined,
      });
    if (url.pathname === "/auth/v1/logout") {
      assert.equal(url.searchParams.get("scope"), "global");
      return new Response(null, { status: 204 });
    }
    if (url.pathname === `/auth/v1/admin/users/${owner}`) {
      assert.equal(req.headers.get("apikey"), "synthetic-server-key");
      assert.equal(body.should_soft_delete, false);
      return options.deleteFailure
        ? json(
            { message: "synthetic failure", code: "unexpected_failure" },
            500,
          )
        : json({ id: owner });
    }
    assert.equal(req.headers.get("apikey"), "synthetic-server-key");
    if (url.pathname === "/rest/v1/rpc/account_deletion_allowed") {
      assert.deepEqual(body, { p_user_id: owner });
      return json(!options.blocked);
    }
    if (url.pathname === "/rest/v1/rpc/claim_photo_cleanup") {
      assert.deepEqual(body, {
        ...(account || options.worker ? {} : { p_property_id: property }),
        ...(options.worker ? {} : { p_owner_id: owner }),
      });
      return json(
        claims++ === 0
          ? [{ ...job, bucket: options.invalidBucket ? "leases" : job.bucket }]
          : [],
      );
    }
    if (url.pathname === "/rest/v1/rpc/photo_cleanup_paths") {
      assert.deepEqual(body, {
        p_job_id: job.id,
        p_claim_token: job.claim_token,
      });
      return json(batches++ === 0 ? [{ path: `${job.prefix}photo.png` }] : []);
    }
    if (url.pathname === "/rest/v1/rpc/photo_cleanup_pending") {
      assert.deepEqual(body, {
        ...(account || options.worker ? {} : { p_property_id: property }),
        ...(options.worker ? {} : { p_owner_id: owner }),
      });
      return json(false);
    }
    if (url.pathname === "/storage/v1/object/property-photos") {
      assert.equal(req.method, "DELETE");
      assert.deepEqual(body, { prefixes: [`${job.prefix}photo.png`] });
      if (options.networkFailure)
        throw new TypeError("Synthetic Storage transport failure");
      return options.storageFailure
        ? json({ message: "synthetic failure" }, 500)
        : json([{ name: `${job.prefix}photo.png` }]);
    }
    if (url.pathname === "/rest/v1/rpc/finish_photo_cleanup") {
      assert.deepEqual(body, {
        p_job_id: job.id,
        p_claim_token: job.claim_token,
        p_failed:
          options.storageFailure ||
          options.networkFailure ||
          options.invalidBucket ||
          false,
      });
      return json(
        !(
          options.storageFailure ||
          options.networkFailure ||
          options.invalidBucket
        ),
      );
    }
    throw new Error(`Unexpected local transport path: ${url.pathname}`);
  };
  try {
    const handler = account
      ? createDeleteUserHandler(deleteUserDependencies())
      : createPhotoCleanupHandler(cleanupDependencies());
    const result = await handler(
      new Request("https://example.invalid/functions/v1/test", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${options.worker ? workerSecret : "synthetic-user-token"}`,
        },
        body: JSON.stringify(
          account || options.worker ? {} : { property_id: property },
        ),
      }),
    );
    await run(result, calls);
  } finally {
    globalThis.fetch = oldFetch;
    keys.forEach((key, i) =>
      oldEnv[i] === undefined
        ? Deno.env.delete(key)
        : Deno.env.set(key, oldEnv[i]!),
    );
  }
}
Deno.test(
  "runtime machine credential reaches only queue RPCs and scoped Storage removal",
  async () => {
    await transportTest({ worker: true }, async (result, calls) => {
      assert.equal(result.status, 200);
      assert.deepEqual(
        calls.map((call) => call.path),
        [
          "/rest/v1/rpc/claim_photo_cleanup",
          "/rest/v1/rpc/photo_cleanup_paths",
          "/storage/v1/object/property-photos",
          "/rest/v1/rpc/photo_cleanup_paths",
          "/rest/v1/rpc/finish_photo_cleanup",
          "/rest/v1/rpc/claim_photo_cleanup",
          "/rest/v1/rpc/photo_cleanup_pending",
        ],
      );
    });
  },
);
Deno.test(
  "runtime verifies user with Auth before passing actor-scoped claim",
  async () => {
    await transportTest({}, async (result, calls) => {
      assert.equal(result.status, 200);
      assert.equal(calls[0].path, "/auth/v1/user");
    });
  },
);
for (const options of [{ banned: true }, { anonymous: true }])
  Deno.test(
    `runtime rejects blocked Auth identity ${JSON.stringify(options)}`,
    async () => {
      await transportTest(options, async (result, calls) => {
        assert.equal(result.status, 401);
        assert.deepEqual(
          calls.map((call) => call.path),
          ["/auth/v1/user"],
        );
      });
    },
  );
Deno.test(
  "runtime storage failure records retry instead of completion",
  async () => {
    await transportTest({ storageFailure: true }, async (result, calls) => {
      assert.equal(result.status, 202);
      assert.equal(calls.at(-1)?.path, "/rest/v1/rpc/finish_photo_cleanup");
    });
  },
);
Deno.test(
  "runtime invalid claimed bucket is retried before any enumeration or Storage call",
  async () => {
    await transportTest({ invalidBucket: true }, async (result, calls) => {
      assert.equal(result.status, 202);
      assert.deepEqual(
        calls.map((call) => call.path),
        [
          "/auth/v1/user",
          "/rest/v1/rpc/claim_photo_cleanup",
          "/rest/v1/rpc/finish_photo_cleanup",
        ],
      );
      assert.deepEqual(calls.at(-1)?.body, {
        p_job_id: job.id,
        p_claim_token: job.claim_token,
        p_failed: true,
      });
    });
  },
);
Deno.test(
  "runtime Storage transport rejection records retry without successful acknowledgement",
  async () => {
    await transportTest({ networkFailure: true }, async (result, calls) => {
      assert.equal(result.status, 202);
      assert.equal(
        calls.filter((call) => call.path.startsWith("/storage/")).length,
        1,
      );
      assert.deepEqual(calls.at(-1)?.body, {
        p_job_id: job.id,
        p_claim_token: job.claim_token,
        p_failed: true,
      });
    });
  },
);
Deno.test(
  "runtime account restriction prevents all destructive transports",
  async () => {
    await transportTest(
      { blocked: true },
      async (result, calls) => {
        assert.equal(result.status, 409);
        assert.deepEqual(
          calls.map((call) => call.path),
          ["/auth/v1/user", "/rest/v1/rpc/account_deletion_allowed"],
        );
      },
      true,
    );
  },
);
Deno.test(
  "runtime account sequence signs out and hard-deletes before Storage cleanup",
  async () => {
    await transportTest(
      {},
      async (result, calls) => {
        assert.equal(result.status, 200);
        const paths = calls.map((call) => call.path);
        assert.ok(
          paths.indexOf("/auth/v1/logout?scope=global") <
            paths.indexOf(`/auth/v1/admin/users/${owner}`),
        );
        assert.ok(
          paths.indexOf(`/auth/v1/admin/users/${owner}`) <
            paths.indexOf("/storage/v1/object/property-photos"),
        );
      },
      true,
    );
  },
);
Deno.test("runtime failed Auth deletion never touches Storage", async () => {
  await transportTest(
    { deleteFailure: true },
    async (result, calls) => {
      assert.equal(result.status, 500);
      assert.ok(!calls.some((call) => call.path.startsWith("/storage/")));
    },
    true,
  );
});
