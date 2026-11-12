import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseLeaseContractSnapshot } from "./leaseSnapshot";

const saved = {
  landlordName: "Owner",
  renterName: "Renter",
  propertyAddress: "Calle Marina",
  propertyCity: "Cabo",
};
describe("parseLeaseContractSnapshot", () => {
  test("preserves recorded terms and treats absent snapshots as absent", () => {
    assert.deepEqual(
      parseLeaseContractSnapshot({ ...saved, landlord_id: "owner-id" }),
      saved,
    );
    assert.equal(parseLeaseContractSnapshot(null), null);
  });
  for (const value of [
    undefined,
    [],
    "text",
    {},
    { ...saved, renterName: null },
    { ...saved, propertyAddress: 1 },
  ]) {
    test(`rejects malformed saved terms ${JSON.stringify(value)}`, () => {
      assert.throws(
        () => parseLeaseContractSnapshot(value),
        /Invalid lease snapshot/,
      );
    });
  }
});
