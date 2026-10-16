import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  absWorkingDir: root,
  entryPoints: ["src/services/leasePdf.ts"],
  bundle: true,
  platform: "browser",
  format: "iife",
  write: false,
  metafile: true,
});
const inputs = Object.keys(bundle.metafile.inputs);
assert(
  inputs.includes("node_modules/html2pdf.js/src/index.js"),
  "Lease PDFs must use html2pdf source so lockfile security updates reach the browser",
);
assert(
  !inputs.some((name) => name.startsWith("node_modules/html2pdf.js/dist/")),
  "Prebuilt html2pdf distributions contain stale embedded dependencies",
);
const versions = {};
for (const [name, expected] of Object.entries({
  jspdf: "4.2.1",
  dompurify: "3.4.17",
  fflate: "0.8.3",
})) {
  assert(
    inputs.some((input) => input.startsWith(`node_modules/${name}/`)),
    `The real lease PDF bundle must include installed ${name}`,
  );
  const { version } = JSON.parse(
    readFileSync(resolve(root, `node_modules/${name}/package.json`), "utf8"),
  );
  assert.equal(
    version,
    expected,
    `${name} must match the reviewed security version`,
  );
  versions[name] = version;
}
console.log(JSON.stringify({ passed: true, versions, modules: inputs.length }));
