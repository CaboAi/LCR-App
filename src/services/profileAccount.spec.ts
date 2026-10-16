import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import {
  fetchOwnProfile,
  saveOwnProfile,
  saveProfileAvatar,
} from "./profileAccount";

const edits = {
  first_name: "Own",
  last_name: "Name",
  phone_number: "private",
  bio: "Bio",
};
const account = {
  id: "own",
  role: "renter",
  first_name: "Own",
  last_name: "Name",
  email: "own@example.invalid",
  phone_number: "private",
  created_at: "2026-10-15",
  updated_at: "2026-10-15",
  profiles: { id: "own", full_name: "Own Name", bio: "Bio", avatar_url: null },
};
function client(
  data: unknown,
  error: { message: string } | null = null,
  throws = false,
) {
  const calls: unknown[][] = [];
  const builder = {
    select: (value: string) => {
      calls.push(["select", value]);
      return builder;
    },
    eq: (column: string, value: string) => {
      calls.push(["eq", column, value]);
      return builder;
    },
    update: (value: unknown) => {
      calls.push(["update", value]);
      return builder;
    },
    maybeSingle: async () => {
      if (throws) throw Error("offline");
      return { data, error };
    },
  };
  const api = {
    from: (table: string) => {
      calls.push(["from", table]);
      return builder;
    },
    rpc: async (name: string, args: unknown) => {
      calls.push(["rpc", name, args]);
      if (throws) throw Error("offline");
      return { data, error };
    },
  };
  return { api: api as never, calls };
}
test("own account reads combine private account fields with scoped display identity", async () => {
  const c = client(account);
  const result = await fetchOwnProfile(c.api, "own");
  const { profiles, ...fields } = account;
  assert.deepEqual(result, { ...fields, ...profiles });
  assert.deepEqual(c.calls, [
    ["from", "profile_accounts"],
    ["select", "*, profiles!inner(id,full_name,bio,avatar_url)"],
    ["eq", "id", "own"],
  ]);
});
for (const [name, data, error, throws] of [
  ["RLS-hidden account", null, null, false],
  ["wrong account", { ...account, id: "other" }, null, false],
  ["missing display join", { ...account, profiles: null }, null, false],
  [
    "wrong display join",
    { ...account, profiles: { ...account.profiles, id: "other" } },
    null,
    false,
  ],
  ["provider failure", null, { message: "denied" }, false],
  ["transport failure", null, null, true],
] as const)
  test(`own account read fails closed for ${name}`, async () => {
    assert.equal(
      await fetchOwnProfile(client(data, error, throws).api, "own"),
      null,
    );
  });
test("profile edits use one atomic owner-bound RPC", async () => {
  const c = client("own");
  assert.deepEqual(await saveOwnProfile(c.api, "own", edits), {
    success: true,
  });
  assert.deepEqual(c.calls, [
    [
      "rpc",
      "update_my_profile",
      {
        p_profile_id: "own",
        p_first_name: "Own",
        p_last_name: "Name",
        p_phone_number: "private",
        p_bio: "Bio",
      },
    ],
  ]);
});
for (const [name, data, error, throws] of [
  ["zero updated rows", null, null, false],
  ["wrong returned ID", "other", null, false],
  ["database error", null, { message: "denied" }, false],
  ["network error", null, null, true],
] as const)
  test(`profile edit reports failure for ${name}`, async () => {
    assert.equal(
      (await saveOwnProfile(client(data, error, throws).api, "own", edits))
        .success,
      false,
    );
  });
test("avatar saves require an actual authorized returned row", async () => {
  const c = client({ id: "own" });
  assert.deepEqual(
    await saveProfileAvatar(c.api, "own", "https://example.invalid/avatar.jpg"),
    { success: true },
  );
  assert.deepEqual(c.calls, [
    ["from", "profiles"],
    ["update", { avatar_url: "https://example.invalid/avatar.jpg" }],
    ["eq", "id", "own"],
    ["select", "id"],
  ]);
  for (const [data, error, throws] of [
    [null, null, false],
    [{ id: "other" }, null, false],
    [null, { message: "denied" }, false],
    [null, null, true],
  ] as const)
    assert.equal(
      (await saveProfileAvatar(client(data, error, throws).api, "own", "url"))
        .success,
      false,
    );
});

test("real Supabase transport encodes the one-to-one account join and edit RPC", async () => {
  const requests: { url: URL; body: unknown }[] = [];
  const api = createClient<Database>(
    "https://example.invalid",
    "synthetic-public-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => {
          const url = new URL(String(input));
          requests.push({
            url,
            body: init?.body ? JSON.parse(String(init.body)) : null,
          });
          return new Response(
            JSON.stringify(
              url.pathname.endsWith("profile_accounts") ? account : "own",
            ),
            {
              status: 200,
              headers: { "content-type": "application/json" },
            },
          );
        },
      },
    },
  );
  assert.equal((await fetchOwnProfile(api, "own"))?.email, account.email);
  assert.equal(requests[0].url.pathname, "/rest/v1/profile_accounts");
  assert.equal(
    requests[0].url.searchParams.get("select"),
    "*,profiles!inner(id,full_name,bio,avatar_url)",
  );
  assert.equal(requests[0].url.searchParams.get("id"), "eq.own");
  assert.deepEqual(await saveOwnProfile(api, "own", edits), { success: true });
  assert.equal(requests[1].url.pathname, "/rest/v1/rpc/update_my_profile");
  assert.deepEqual(requests[1].body, {
    p_profile_id: "own",
    p_first_name: "Own",
    p_last_name: "Name",
    p_phone_number: "private",
    p_bio: "Bio",
  });
});
