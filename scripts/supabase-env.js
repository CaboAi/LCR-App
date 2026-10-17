/**
 * Link a reviewed project reference only. Schema rollout requires its own review.
 */
const { readFileSync, existsSync } = require("fs");
const { join } = require("path");
const { spawnSync } = require("child_process");

// Refuse legacy remote mutation shortcuts before reading configuration or spawning.
const cmd = process.argv[2];
if (cmd === "push" || cmd === "setup") {
  console.error(
    "Automatic Supabase push/setup is disabled. Follow docs/rollout-preflight.md and docs/demo-schema-reconciliation.md; linked hosted history differs from local replay.",
  );
  process.exit(1);
}
if (cmd !== "link" || process.argv.length !== 3) {
  console.error("Usage: node scripts/supabase-env.js link");
  process.exit(1);
}

const root = process.cwd();
let ref = process.env.SUPABASE_PROJECT_REF;
const envPath = join(root, ".env");
if (!ref && existsSync(envPath)) {
  const content = readFileSync(envPath, "utf8");
  for (const line of content.split("\n")) {
    const m = line.match(/^\s*SUPABASE_PROJECT_REF\s*=\s*(.+?)\s*$/);
    if (m) {
      ref = m[1].replace(/^["']|["']$/g, "").trim();
      break;
    }
  }
}
if (!ref || !/^[a-z]{20}$/.test(ref)) {
  console.error(
    "Set SUPABASE_PROJECT_REF to the reviewed 20-letter project reference in the environment or .env.",
  );
  process.exit(1);
}
const result = spawnSync("npx", ["supabase", "link", "--project-ref", ref], {
  stdio: "inherit",
  cwd: root,
  // Windows npm exposes npx as a command shim. Arguments are fixed except for
  // the strictly validated alphabetic project reference above.
  shell: process.platform === "win32",
});
if (result.status !== 0) process.exit(result.status ?? 1);
