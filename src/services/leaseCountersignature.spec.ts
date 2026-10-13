import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canSignLeaseSignature,
  finalizeLeaseSignature,
} from "./leaseFinalization";
const lease = {
  renter_id: "renter",
  status: "signed",
  signed_at: "2026-10-12T12:00:00Z",
  landlord_signed_at: null,
  properties: { landlord_id: "owner", agent_id: "agent" },
};
test("only the landlord personally can countersign after renter assent", () => {
  assert.equal(canSignLeaseSignature(lease, { id: "owner" }), true);
  assert.equal(canSignLeaseSignature(lease, { id: "agent" }), false);
  for (const id of ["renter", "outsider"])
    assert.equal(canSignLeaseSignature(lease, { id }), false);
  for (const status of [
    "pending",
    "sent_for_signature",
    "active",
    "cancelled",
    "completed",
  ])
    assert.equal(
      canSignLeaseSignature({ ...lease, status }, { id: "owner" }),
      false,
    );
  assert.equal(
    canSignLeaseSignature({ ...lease, signed_at: null }, { id: "owner" }),
    false,
  );
  assert.equal(
    canSignLeaseSignature(lease, { id: "owner", is_anonymous: true }),
    false,
  );
});
test("the finalization wire contract accepts atomic activation from the second signature", async () => {
  const version = {
    leaseId: "2abc0000-0000-4000-8000-000000000001",
    versionId: "5def0000-0000-4000-8000-000000000001",
  };
  const expected = {
    lease_id: version.leaseId,
    version_id: version.versionId,
    status: "active",
    signed_at: "2026-10-12T12:00:00Z",
  };
  assert.deepEqual(
    await finalizeLeaseSignature(
      { rpc: async () => ({ data: expected, error: null }) },
      version,
      { version: "lcr-demo-signature-v1", language: "en", accepted: true },
    ),
    expected,
  );
});
