import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { buildNavigationRuntime } from "./navigation-runtime.mjs";

const bundle = await buildNavigationRuntime();
const parser = await buildNavigationRuntime({ parserOnly: true });

// Run the real navigation parser in a disposable child. A regression must not
// stall the test runner itself when hostile query strings exhaust the CPU.
const result = spawnSync(process.execPath, [], {
  input: `${bundle.outputFiles[0].text}
    (() => {
    const assert = require('node:assert/strict');
    const config = { screens: { Listing: 'listing/:id', Sign: 'sign/:leaseId' } };
    const parse = (path) => module.exports.getStateFromPath(path, config).routes[0];
    assert.equal(parse('/listing/home-1').params.id, 'home-1');
    assert.equal(parse('/sign/lease-1').params.leaseId, 'lease-1');
    assert.equal(parse('/listing/home-1?city=San+Jos%C3%A9').params.city, 'San José');
    assert.equal(parse('/listing/home-1?name=%C3%81ngela').params.name, 'Ángela');
    assert.deepEqual(parse('/listing/home-1?tag=one&tag=two').params.tag, ['one', 'two']);
    assert.equal(parse('/listing/home-1?redirect=https%3A%2F%2Fexample.test%2F').params.redirect, 'https://example.test/');
    assert.equal(parse('/listing/home-1?bad=' + '%FF'.repeat(2048)).params.id, 'home-1');
    assert.equal(parse('/listing/home-1?bad=' + '%C0%AF'.repeat(2048)).params.id, 'home-1');
    assert.equal(parse('/listing/home-1?bad=%E0%A4%A&other=ok').params.other, 'ok');
    const state = module.exports.getStateFromPath('/listing/home-1?city=San+Jos%C3%A9&tag=one&tag=two', config);
    const path = module.exports.getPathFromState(state, config);
    assert.equal(parse(path).params.city, 'San José');
    assert.deepEqual(parse(path).params.tag, ['one', 'two']);
    assert.equal(parse(path).params.id, 'home-1');
    assert.throws(() => module.exports.getStateFromPath('/listing/home-1', { screens: 'invalid' }), /screens/);
    console.log(JSON.stringify({passed: true, checks: 13}));
    })();
  `,
  encoding: "utf8",
  timeout: 2000,
  maxBuffer: 1024 * 1024,
});
assert.equal(
  result.status,
  0,
  `Navigation parser failed or exceeded its 2-second child-process budget: ${result.error?.message || result.stderr}`,
);
const inputs = Object.keys(parser.metafile.inputs);
assert(
  inputs.includes("node_modules/expo-router/build/fork/getStateFromPath.js"),
  "Navigation checks must execute the incoming parser used by Expo Router",
);
assert(
  inputs.includes("node_modules/expo-router/build/fork/validatePathConfig.js"),
  "Navigation checks must retain Expo Router's real configuration validator",
);
assert(
  !inputs.some((input) =>
    /node_modules\/(query-string|decode-uri-component)\//.test(input),
  ),
  "The incoming navigation parser must not include the vulnerable query decoder",
);
assert(
  !Object.keys(bundle.metafile.inputs).some((input) =>
    /node_modules\/(query-string|decode-uri-component)\/|expo-router\/build\/react-navigation\//.test(
      input,
    ),
  ),
  "Navigation parsing and serialization must exclude the legacy decoder and vendored navigation copy",
);
console.log(result.stdout.trim());
console.log(
  JSON.stringify({
    parserModules: inputs.length,
    legacyDecoderInParser: false,
    legacyDecoderInSerializer: Object.keys(bundle.metafile.inputs).some(
      (input) => /node_modules\/decode-uri-component\//.test(input),
    ),
  }),
);
