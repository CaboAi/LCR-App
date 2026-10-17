import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const root = new URL("../", import.meta.url);
const source = (path) => readFileSync(new URL(path, root), "utf8");
const names = readdirSync(new URL("supabase/migrations/", root))
  .filter((name) => name.endsWith(".sql"))
  .sort();
assert(names.length > 0);
assert(
  names.every((name) => /^\d{14}_.+\.sql$/.test(name)),
  "Every migration needs a sortable timestamp",
);
assert.equal(
  new Set(names.map((name) => name.slice(0, 14))).size,
  names.length,
  "Migration timestamps must be unique",
);
const db = new PGlite();
const completed = [];
const modeledStatements = [];
try {
  await db.exec(source("supabase/tests/fixtures/replay-provider.sql"));
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'",
      )
    ).rows[0].n,
    0,
    "Provider fixture must not hide missing application DDL",
  );
  for (const name of names) {
    const original = source(`supabase/migrations/${name}`);
    let sql = original;
    // PGlite cannot load pg_net. Model only installation; HTTP calls still fail.
    const extension =
      "CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;";
    if (
      name === "20260213173000_add_deletion_webhook.sql" &&
      sql.includes(extension)
    ) {
      sql = sql.replace(
        extension,
        "-- pg_net installation modeled explicitly; no network transport.",
      );
      modeledStatements.push({ migration: name, statement: extension });
    }
    await db.exec("BEGIN");
    try {
      await db.exec(sql);
      await db.exec("COMMIT");
    } catch (error) {
      await db.exec("ROLLBACK");
      throw new Error(
        `Migration ${name} failed after ${completed.length} files (${error.code}): ${error.message}`,
        { cause: error },
      );
    }
    completed.push({
      name,
      sha256: createHash("sha256")
        .update(original.replace(/\r\n/g, "\n"))
        .digest("hex"),
    });
  }
  assert.deepEqual(
    completed.map((file) => file.name),
    names,
    "Every discovered migration must execute",
  );
  assert.equal(
    modeledStatements.length,
    1,
    "Only the known pg_net installation may be modeled",
  );
  assert.equal(
    (await db.query("SELECT to_regclass('public.payments') IS NULL AS removed"))
      .rows[0].removed,
    true,
  );
  assert.equal(
    (
      await db.query(
        "SELECT demo_enabled FROM lcr_private.lease_signing_settings",
      )
    ).rows[0].demo_enabled,
    false,
  );
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public' AND NOT rowsecurity",
      )
    ).rows[0].n,
    0,
    "All exposed public tables must enable RLS",
  );
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS n FROM pg_trigger WHERE tgrelid='public.properties'::regclass AND tgname='on_property_deleted_trigger'",
      )
    ).rows[0].n,
    0,
    "Legacy HTTP cleanup must be retired",
  );
  console.log(
    JSON.stringify(
      {
        passed: true,
        mode: "PGlite provider model; pg_net installation modeled, HTTP/Auth/Storage services unverified",
        hashEncoding: "UTF-8 with LF newlines",
        migrations: completed.length,
        modeledStatements,
        completed,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
