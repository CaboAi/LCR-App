import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import test from "node:test";

const root = new URL("../", import.meta.url);
const source = (file) => readFileSync(new URL(file, root), "utf8");
const name = "20261013183000_reconcile_replay_foundation.sql";
const files = readdirSync(new URL("supabase/migrations/", root))
  .filter((file) => file.endsWith(".sql"))
  .sort();
const apply = async (db, file) => {
  await db.exec("BEGIN");
  try {
    await db.exec(source("supabase/migrations/" + file));
    await db.exec("COMMIT");
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
};
async function historical() {
  const db = new PGlite();
  try {
    // Provider-only doubles: no application tables, functions, or types are precreated.
    // The dedicated provider fixture is intentionally separate from app-schema fixtures.
    await db.exec(source("supabase/tests/fixtures/replay-provider.sql"));
    for (const file of files.filter((file) => file < name)) {
      if (file === "20260213173000_add_deletion_webhook.sql") {
        // PGlite cannot load pg_net. This explicit provider-model exception is NOT exact-SQL replay.
        const sql = source("supabase/migrations/" + file);
        const extension =
          "CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;";
        assert.equal(sql.split(extension).length, 2);
        await db.exec(sql.replace(extension, ""));
      } else await apply(db, file);
    }
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
}
const id = (number) =>
  "00000000-0000-4000-8000-" + String(number).padStart(12, "0");
async function seed(db) {
  for (const [number, role] of [
    [1, "landlord"],
    [2, "renter"],
    [3, "agent"],
  ]) {
    await db.query(
      "INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,$2,$3)",
      [
        id(number),
        role + "@example.invalid",
        { role, full_name: "Retained Person" },
      ],
    );
    await db.query(
      "UPDATE public.profiles SET role=$2,first_name='Retained',last_name='Person' WHERE id=$1",
      [id(number), role],
    );
  }
  await db.query(
    "INSERT INTO public.properties(id,landlord_id,agent_id,address,city,property_type,bedrooms,bathrooms,monthly_rent_mxn) VALUES($1,$2,$3,'Retained Villa','Los Cabos','house',2,1,25000)",
    [id(4), id(1), id(3)],
  );
  await db.query(
    "INSERT INTO public.leads(id,property_id,renter_id) VALUES($1,$2,$3)",
    [id(5), id(4), id(2)],
  );
  await db.query(
    "INSERT INTO public.leases(id,property_id,renter_id,start_date,end_date,monthly_rent,status) VALUES($1,$2,$3,'2027-01-01','2027-12-31',25000,'pending')",
    [id(6), id(4), id(2)],
  );
  await db.query(
    "INSERT INTO public.commissions(id,lease_id,agent_id,amount_mxn) VALUES($1,$2,$3,1000)",
    [id(7), id(6), id(3)],
  );
  await db.query(
    "INSERT INTO public.messages(id,lead_id,sender_id,content) VALUES($1,$2,$3,'Retained message')",
    [id(8), id(5), id(2)],
  );
  await db.query(
    "INSERT INTO public.saved_properties(id,user_id,property_id) VALUES($1,$2,$3)",
    [id(9), id(2), id(4)],
  );
}
async function rows(db) {
  const result = {};
  for (const { tablename } of (
    await db.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
    )
  ).rows) {
    result[tablename] = (
      await db.query('SELECT * FROM public."' + tablename + '" ORDER BY id')
    ).rows;
  }
  return result;
}

test("missing replay helper fails before reconciliation; populated upgrade preserves rows and latest chain succeeds", async () => {
  const db = await historical();
  try {
    await seed(db);
    const before = await rows(db);
    await assert.rejects(
      apply(db, "20261013183916_fix_insert_returning_visibility.sql"),
      (error) => error.code === "42883" && /app_actor/.test(error.message),
    );
    await apply(db, name);
    assert.deepEqual(await rows(db), before);
    for (const file of files.filter((file) => file > name)) {
      await apply(db, file);
      await assert.rejects(
        apply(db, name),
        /Already reconciled application foundation/,
      );
    }
    assert.equal(
      (
        await db.query(
          "SELECT demo_enabled FROM lcr_private.lease_signing_settings",
        )
      ).rows[0].demo_enabled,
      false,
    );
    assert.equal(
      (await db.query("SELECT count(*)::int AS n FROM public.profile_accounts"))
        .rows[0].n,
      3,
    );
    assert.equal(
      (
        await db.query("SELECT content FROM public.messages WHERE id=$1", [
          id(8),
        ])
      ).rows[0].content,
      "Retained message",
    );
    await db.query(
      "INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,'new@example.invalid',$2)",
      [id(10), { role: "renter", full_name: "New Person" }],
    );
    assert.equal(
      (
        await db.query(
          "SELECT email FROM public.profile_accounts WHERE id=$1",
          [id(10)],
        )
      ).rows[0].email,
      "new@example.invalid",
    );
  } finally {
    await db.close();
  }
});

test("replay foundation rejects an open signing gate and unknown columns, policies, or identity hooks", async () => {
  const db = await historical();
  try {
    for (const sql of [
      "UPDATE lcr_private.lease_signing_settings SET demo_enabled=true",
      "ALTER TABLE public.profiles ADD COLUMN unexpected text",
      "CREATE POLICY unexpected ON public.profiles FOR SELECT USING(true)",
      "CREATE TRIGGER unexpected AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user()",
      "GRANT UPDATE(property_id,renter_id) ON public.leads TO authenticated",
    ]) {
      await db.exec("BEGIN");
      try {
        await db.exec(sql);
        await assert.rejects(
          db.exec(source("supabase/migrations/" + name)),
          /gate|Unexpected/,
        );
      } finally {
        await db.exec("ROLLBACK");
      }
      assert.equal(
        (
          await db.query(
            "SELECT to_regprocedure('lcr_private.app_actor()') AS helper",
          )
        ).rows[0].helper,
        null,
      );
    }
  } finally {
    await db.close();
  }
});

test("already reconciled demo is refused unchanged before and after privacy rollout", async () => {
  const db = new PGlite();
  try {
    await db.exec(source("supabase/tests/fixtures/demo-foundation.sql"));
    await db.exec(
      "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role",
    );
    for (const file of [
      "20261010000000_restrict_payment_client_writes.sql",
      "20261011000000_private_lease_downloads.sql",
      "20261011010000_immutable_lease_uploads.sql",
      "20261011021000_server_managed_lease_terms.sql",
      "20261011022000_preserve_property_agent_assignment.sql",
      "20261012010000_finalize_lease_signature.sql",
      "20261012020000_property_photo_authorization.sql",
    ])
      await apply(db, file);
    await db.exec(source("supabase/demo/reconcile-app-schema.sql"));
    await apply(db, "20261012030000_two_party_lease_signing.sql");
    await apply(db, "20261012040000_remove_payments.sql");
    const fingerprints = async () =>
      (
        await db.query(
          "SELECT n.nspname,p.proname,pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='lcr_private' ORDER BY p.proname,p.oid",
        )
      ).rows;
    const before = await fingerprints();
    const beforeRows = await rows(db);
    await assert.rejects(
      apply(db, name),
      /Already reconciled application foundation/,
    );
    assert.deepEqual(await fingerprints(), before);
    assert.deepEqual(await rows(db), beforeRows);
    for (const file of files.filter((file) => file > name))
      await apply(db, file);
    const after = await fingerprints();
    const afterRows = await rows(db);
    await assert.rejects(
      apply(db, name),
      /Already reconciled application foundation/,
    );
    assert.deepEqual(await fingerprints(), after);
    assert.deepEqual(await rows(db), afterRows);
  } finally {
    await db.close();
  }
});

for (const drift of [
  "DROP POLICY app_message_insert ON public.messages",
  "ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY",
]) {
  test(`reconciled foundation is safely refused with drift: ${drift}`, async () => {
    const db = await historical();
    try {
      await apply(db, name);
      for (const file of files.filter((file) => file > name))
        await apply(db, file);
      await db.exec("BEGIN");
      try {
        await db.exec(drift);
        await assert.rejects(
          db.exec(source("supabase/migrations/" + name)),
          /Already reconciled application foundation/,
        );
      } finally {
        await db.exec("ROLLBACK");
      }
      await assert.rejects(
        apply(db, name),
        /Already reconciled application foundation/,
      );
    } finally {
      await db.close();
    }
  });
}

test("reconciled foundation safely refuses privilege, policy, hook, and function drift", async () => {
  const db = await historical();
  try {
    await apply(db, name);
    for (const file of files.filter((file) => file > name))
      await apply(db, file);
    for (const drift of [
      "GRANT SELECT(email) ON public.profile_accounts TO anon",
      "GRANT UPDATE ON public.profiles TO authenticated",
      "GRANT UPDATE ON public.properties TO authenticated",
      "GRANT UPDATE(renter_id) ON public.leads TO authenticated",
      "GRANT INSERT ON public.leases TO authenticated",
      "DROP POLICY app_avatar_update_guard ON storage.objects",
      "ALTER TABLE storage.objects DISABLE ROW LEVEL SECURITY",
      "ALTER POLICY app_message_insert ON public.messages WITH CHECK(true)",
      "DROP TRIGGER sync_profile_email ON auth.users",
      "DROP TRIGGER lease_renter_id_immutable ON public.leases",
      "ALTER TABLE public.profiles ADD COLUMN unexpected text",
      "CREATE OR REPLACE FUNCTION lcr_private.can_manage_property(property uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS 'SELECT true'",
    ]) {
      await db.exec("BEGIN");
      try {
        await db.exec(drift);
        await assert.rejects(
          db.exec(source("supabase/migrations/" + name)),
          /Already reconciled application foundation/,
        );
      } finally {
        await db.exec("ROLLBACK");
      }
    }
    await assert.rejects(
      apply(db, name),
      /Already reconciled application foundation/,
    );
  } finally {
    await db.close();
  }
});
