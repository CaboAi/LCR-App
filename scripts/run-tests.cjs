const { spawnSync } = require("node:child_process");
const { readdirSync } = require("node:fs");
const { join } = require("node:path");

function specs(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory()
      ? specs(path)
      : /\.(spec|test)\.ts$/.test(entry.name)
        ? [path]
        : [];
  });
}
const result = spawnSync(
  process.execPath,
  [
    "--import",
    "tsx",
    "--test",
    ...specs("src"),
    ...specs("supabase/functions/tests"),
  ],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
