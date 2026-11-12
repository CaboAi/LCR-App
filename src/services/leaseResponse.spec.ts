import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { leaseIdFromResponse } from "./leaseResponse";

describe("leaseIdFromResponse", () => {
  test("extracts an identifier from the Edge function's lease response", () => {
    assert.equal(
      leaseIdFromResponse({ lease: { id: "lease-123" } }),
      "lease-123",
    );
  });

  for (const value of [
    null,
    {},
    { lease: null },
    { lease: {} },
    { lease: { id: "" } },
    { lease: { id: 123 } },
  ]) {
    test(`rejects malformed Edge response ${JSON.stringify(value)}`, () => {
      assert.equal(leaseIdFromResponse(value), null);
    });
  }
});
