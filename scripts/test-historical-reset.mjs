import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migration = (name) =>
  readFileSync(
    new URL(`../supabase/migrations/${name}`, import.meta.url),
    "utf8",
  );
const reset = migration("20260212151500_fresh_start.sql");
const userId = "11111111-1111-4111-8111-111111111111";
const propertyId = "22222222-2222-4222-8222-222222222222";

async function foundation() {
  const db = new PGlite();
  await db.exec(`
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
  `);
  await db.exec(migration("20260212145500_create_profiles_and_properties.sql"));
  await db.exec(migration("20260212150000_security_policies.sql"));
  return db;
}

async function runReset(db) {
  await db.exec("BEGIN");
  try {
    await db.exec(reset);
    await db.exec("COMMIT");
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}

async function retainedState(db) {
  return (
    await db.query(`
      SELECT 'auth' AS kind, row_to_json(u)::text AS value FROM auth.users u
      UNION ALL SELECT 'profile', row_to_json(p)::text FROM public.profiles p
      UNION ALL SELECT 'property', row_to_json(p)::text FROM public.properties p
      UNION ALL SELECT 'lease', row_to_json(l)::text FROM public.leases l
      UNION ALL SELECT 'function', pg_get_functiondef('public.handle_new_user()'::regprocedure)
      UNION ALL SELECT 'trigger', pg_get_triggerdef(oid) FROM pg_trigger
        WHERE tgname = 'on_auth_user_created' AND tgrelid = 'auth.users'::regclass
      ORDER BY kind, value
    `)
  ).rows;
}

for (const mode of ["auth-only", "populated"]) {
  test(`historical reset refuses ${mode} state and preserves rows and signup objects`, async () => {
    const db = await foundation();
    try {
      await db.query("INSERT INTO auth.users(id) VALUES ($1)", [userId]);
      if (mode === "auth-only") {
        await db.exec("DELETE FROM public.profiles");
      } else {
        await db.query(
          `INSERT INTO public.properties
            (id, landlord_id, address, city, property_type, bedrooms, bathrooms, monthly_rent_mxn)
            VALUES ($1, $2, 'Probe', 'Probe', 'apartment', 1, 1, 100)`,
          [propertyId, userId],
        );
        await db.query(
          `INSERT INTO public.leases(property_id, renter_id, start_date, end_date)
            VALUES ($1, $2, '2026-01-01', '2026-12-31')`,
          [propertyId, userId],
        );
      }
      const before = await retainedState(db);
      await assert.rejects(
        runReset(db),
        /Historical reset requires an empty database/,
      );
      assert.deepEqual(await retainedState(db), before);
    } finally {
      await db.close();
    }
  });
}

test("historical reset succeeds on an empty foundation and retains working signup", async () => {
  const db = await foundation();
  try {
    await runReset(db);
    await db.query("INSERT INTO auth.users(id) VALUES ($1)", [userId]);
    assert.deepEqual(
      (await db.query("SELECT id, role FROM public.profiles")).rows,
      [{ id: userId, role: "renter" }],
    );
    assert.deepEqual(
      (
        await db.query(
          "SELECT (SELECT count(*)::int FROM public.properties) AS properties, (SELECT count(*)::int FROM public.leases) AS leases",
        )
      ).rows,
      [{ properties: 0, leases: 0 }],
    );
  } finally {
    await db.close();
  }
});
