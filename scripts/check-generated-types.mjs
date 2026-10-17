import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const source = (path) => readFileSync(new URL(path, root), "utf8");
const hash = (text) =>
  createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex");
const receipt = JSON.parse(
  source("docs/generated-database-types-provenance.json"),
);
try {
  const current = readdirSync(new URL("supabase/migrations/", root))
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      name,
      sha256: hash(source(`supabase/migrations/${name}`)),
    }));
  assert.deepEqual(
    current,
    receipt.migrations,
    "Migration history changed: regenerate database types from a reviewed disposable local replay",
  );
  assert.equal(
    hash(source("src/types/database.generated.ts")),
    receipt.generatedSha256,
    "Generated types changed: regenerate and record their local schema provenance",
  );
  console.log(
    `Generated types match their ${current.length}-migration provenance.`,
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
