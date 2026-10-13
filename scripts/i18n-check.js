#!/usr/bin/env node
/**
 * i18n parity check.
 * Fails (exit 1) if en.json and es.json do not have the identical leaf-key set.
 * Run via `npm run i18n:check`. Safe to use as a CI gate (no dependencies).
 */
/* global __dirname */
const fs = require("fs");
const path = require("path");

const localesDir = path.join(__dirname, "..", "src", "i18n", "locales");
const files = ["en.json", "es.json"];

function flatten(obj, prefix, out) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      flatten(v, key, out);
    } else {
      out[key] = true;
    }
  }
  return out;
}

function loadKeys(file) {
  const full = path.join(localesDir, file);
  const json = JSON.parse(fs.readFileSync(full, "utf8"));
  return flatten(json, "", {});
}

const [en, es] = files.map(loadKeys);
const enKeys = Object.keys(en);
const esKeys = Object.keys(es);

const missingInEs = enKeys.filter((k) => !(k in es)).sort();
const missingInEn = esKeys.filter((k) => !(k in en)).sort();

if (missingInEs.length === 0 && missingInEn.length === 0) {
  console.log(
    `i18n parity OK — ${enKeys.length} keys in both en.json and es.json`,
  );
  process.exit(0);
}

console.error("i18n parity FAILED\n");
if (missingInEs.length) {
  console.error(`Missing in es.json (${missingInEs.length}):`);
  missingInEs.forEach((k) => console.error(`  - ${k}`));
}
if (missingInEn.length) {
  if (missingInEs.length) console.error("");
  console.error(`Missing in en.json (${missingInEn.length}):`);
  missingInEn.forEach((k) => console.error(`  - ${k}`));
}
process.exit(1);
