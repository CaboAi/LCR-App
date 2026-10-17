import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import vm from "node:vm";
import test from "node:test";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = readFileSync(join(root, "scripts/supabase-env.js"), "utf8");
const fixtureRef = "abcdefghijklmnopqrst";

// Isolated fake CLI: script child-process calls are captured, never executed.
function run(args, { ref, envFile, cliStatus = 0, forbidRead = false } = {}) {
  const calls = [],
    errors = [],
    reads = [];
  const stop = new Error("fake process exit");
  let status = 0;
  const fakeFs = {
    existsSync(path) {
      reads.push(path);
      if (forbidRead) throw new Error("configuration read before refusal");
      return envFile !== undefined;
    },
    readFileSync(path) {
      reads.push(path);
      if (forbidRead) throw new Error("configuration read before refusal");
      return envFile;
    },
  };
  try {
    vm.runInNewContext(source, {
      require(name) {
        if (name === "fs") return fakeFs;
        if (name === "path") return { join };
        if (name === "child_process")
          return {
            spawnSync(...values) {
              calls.push(values);
              return { status: cliStatus };
            },
          };
        throw new Error(`Unexpected module ${name}`);
      },
      process: {
        argv: ["node", "supabase-env.js", ...args],
        env: { SUPABASE_PROJECT_REF: ref },
        cwd: () => root,
        exit(code) {
          status = code;
          throw stop;
        },
      },
      console: {
        error(message) {
          errors.push(message);
        },
      },
    });
  } catch (error) {
    if (error !== stop) throw error;
  }
  return { calls, errors, reads, status };
}

for (const args of [
  ["push"],
  ["setup"],
  ["push", "--db-url", "postgres://shared.invalid/db"],
  ["setup", "--linked"],
  [],
  ["unknown"],
  ["link", "--db-url", "postgres://shared.invalid/db"],
]) {
  test(`refuses ${JSON.stringify(args)} before reading configuration or spawning CLI`, () => {
    const result = run(args, { ref: fixtureRef, forbidRead: true });
    assert.equal(result.status, 1);
    assert.deepEqual(result.calls, []);
    assert.deepEqual(result.reads, []);
  });
}

test("link invokes only the fake link CLI and environment wins over .env", () => {
  const result = run(["link"], {
    ref: fixtureRef,
    envFile: "SUPABASE_PROJECT_REF=zyxwvutsrqponmlkjihg",
    forbidRead: true,
  });
  assert.equal(result.status, 0);
  assert.equal(result.calls.length, 1);
  assert.equal(result.calls[0][0], "npx");
  assert.equal(
    JSON.stringify(result.calls[0][1]),
    JSON.stringify(["supabase", "link", "--project-ref", fixtureRef]),
  );
  assert.deepEqual(result.reads, []);
});

test("link reads a valid quoted .env reference only when needed", () => {
  const result = run(["link"], {
    envFile: `SUPABASE_PROJECT_REF="${fixtureRef}"\n`,
  });
  assert.equal(result.status, 0);
  assert.equal(result.calls.length, 1);
  assert.equal(result.calls[0][1][3], fixtureRef);
});

for (const ref of [
  undefined,
  "",
  "https://shared.supabase.co",
  "--linked",
  "bad;command",
]) {
  test(`invalid reference ${JSON.stringify(ref)} never spawns CLI`, () => {
    const result = run(["link"], { ref });
    assert.equal(result.status, 1);
    assert.deepEqual(result.calls, []);
  });
}

test("link propagates fake CLI failure", () => {
  assert.equal(run(["link"], { ref: fixtureRef, cliStatus: 7 }).status, 7);
});

test("legacy PowerShell setup refuses without reaching isolated fake CLI", () => {
  const script = join(root, "scripts/supabase-setup.ps1").replaceAll("'", "''");
  const result = spawnSync(
    "pwsh",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `function global:npx { throw 'FAKE_CLI_MUST_NOT_RUN' }; & '${script}'`,
    ],
    { encoding: "utf8", cwd: root },
  );
  assert.equal(result.status, 1, result.error?.message);
  assert.match(result.stderr, /Automatic Supabase setup\/push is disabled/);
  assert.doesNotMatch(result.stderr, /FAKE_CLI_MUST_NOT_RUN/);
});

test("default seed is disabled and contains no executable SQL", () => {
  const config = readFileSync(join(root, "supabase/config.toml"), "utf8");
  const seedSection = config.match(/\[db\.seed\]([\s\S]*?)(?=\n\[|$)/)?.[1];
  assert.match(seedSection, /^enabled = false$/m);
  const seed = readFileSync(join(root, "supabase/seed.sql"), "utf8");
  assert.equal(
    seed
      .split(/\r?\n/)
      .filter((line) => line.trim() && !line.trim().startsWith("--")).length,
    0,
  );
});
