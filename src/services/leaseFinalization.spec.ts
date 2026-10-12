import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  LeaseFinalizationClient,
  LeaseSignatureConsent,
} from "./leaseFinalization";

const {
  finalizeLeaseSignature,
  canSignLeaseSignature,
  leaseSignatureConsentContext,
  LEASE_SIGNATURE_CONSENT_VERSION,
} = (await import(
  new URL("./leaseFinalization.ts", import.meta.url).href
)) as typeof import("./leaseFinalization");

const version = {
  leaseId: "2abc0000-0000-4000-8000-000000000001",
  versionId: "5def0000-0000-4000-8000-000000000001",
};
const consent: LeaseSignatureConsent = {
  version: "lcr-demo-signature-v1",
  language: "en",
  accepted: true,
};
const result = {
  lease_id: version.leaseId,
  version_id: version.versionId,
  status: "signed",
  signed_at: "2026-10-11T12:34:56.123456+00:00",
};
const privateDetail = "sensitive_database_detail";

function fixture(...response: [unknown?, unknown?]) {
  const [data, error] = response.length ? response : [result, null];
  const calls: { name: string; args: unknown }[] = [];
  const client: LeaseFinalizationClient = {
    async rpc(name, args) {
      calls.push({ name, args });
      return { data, error };
    },
  };
  return { client, calls };
}

function safeError(error: unknown) {
  assert.ok(error instanceof Error);
  assert.equal(error.message, "Unable to finalize lease signature");
  assert.ok(!error.message.includes(privateDetail));
  return true;
}

test("signing eligibility: only the nonanonymous lease renter can sign the expected state", () => {
  const user = { id: "renter-id", is_anonymous: false };
  const lease = { renter_id: user.id, status: "sent_for_signature" };
  assert.equal(canSignLeaseSignature(lease, user), true);
  assert.equal(canSignLeaseSignature(lease, { id: user.id }), true);
  for (const actor of [
    null,
    { id: "" },
    { id: "owner-id" },
    { id: "agent-id" },
    { ...user, is_anonymous: true },
  ]) {
    assert.equal(canSignLeaseSignature(lease, actor), false);
  }
  for (const state of [
    "pending",
    "signed",
    "active",
    "cancelled",
    "completed",
    "unknown",
    null,
  ]) {
    assert.equal(
      canSignLeaseSignature({ ...lease, status: state }, user),
      false,
    );
  }
  assert.equal(canSignLeaseSignature(null, user), false);
});

test("consent context: late party/property changes invalidate agreement on the same lease", () => {
  const shown = {
    leaseId: version.leaseId,
    actorId: "renter-id",
    language: "en",
    previewHtml:
      "<p>Landlord: Loading; Tenant: Loading; Property: Marina 123</p>",
  };
  const acceptedContext = leaseSignatureConsentContext(shown);
  assert.equal(acceptedContext, leaseSignatureConsentContext({ ...shown }));
  for (const previewHtml of [
    "<p>Landlord: Carlos; Tenant: Loading; Property: Marina 123</p>",
    "<p>Landlord: Loading; Tenant: Maria; Property: Marina 123</p>",
    "<p>Landlord: Loading; Tenant: Loading; Property: Marina 456</p>",
    "<p>Landlord: Loading; Tenant: Loading; Property: Marina 123; Rent: 30000</p>",
  ]) {
    assert.notEqual(
      acceptedContext,
      leaseSignatureConsentContext({ ...shown, previewHtml }),
    );
  }
});

test("consent context: lease, actor and language changes invalidate even identical preview text", () => {
  const shown = {
    leaseId: version.leaseId,
    actorId: "renter-id",
    language: "en",
    previewHtml: "<p>Demo lease</p>",
  };
  const acceptedContext = leaseSignatureConsentContext(shown);
  for (const changed of [
    { ...shown, leaseId: "other-lease" },
    { ...shown, actorId: "other-renter" },
    { ...shown, language: "en-US" },
    { ...shown, language: "es" },
  ])
    assert.notEqual(acceptedContext, leaseSignatureConsentContext(changed));
});

test("finalization: sends only version and explicit versioned consent to the RPC", async () => {
  assert.equal(LEASE_SIGNATURE_CONSENT_VERSION, consent.version);
  for (const language of ["en", "es"] as const) {
    const context = fixture();
    assert.deepEqual(
      await finalizeLeaseSignature(context.client, version, {
        ...consent,
        language,
      }),
      result,
    );
    assert.deepEqual(context.calls, [
      {
        name: "finalize_lease_signature",
        args: {
          p_lease_id: version.leaseId,
          p_version_id: version.versionId,
          p_consent_version: consent.version,
          p_language: language,
          p_accepted: true,
        },
      },
    ]);
  }
});

for (const field of ["leaseId", "versionId"] as const) {
  for (const invalid of [
    "",
    "invalid",
    version[field].toUpperCase(),
    `${version[field]}\n`,
    `${version[field]}/signature.png`,
  ]) {
    test(`finalization: rejects invalid ${field} ${JSON.stringify(invalid)} before the RPC`, async () => {
      const context = fixture();
      await assert.rejects(
        finalizeLeaseSignature(
          context.client,
          { ...version, [field]: invalid },
          consent,
        ),
        safeError,
      );
      assert.equal(context.calls.length, 0);
    });
  }
}

for (const invalid of [
  null,
  undefined,
  {},
  { ...consent, accepted: false },
  { ...consent, accepted: "true" },
  { ...consent, version: "unknown" },
  { ...consent, language: "en-US" },
  { ...consent, language: "fr" },
]) {
  test(`finalization: rejects invalid consent ${JSON.stringify(invalid)} before the RPC`, async () => {
    const context = fixture();
    await assert.rejects(
      finalizeLeaseSignature(
        context.client,
        version,
        invalid as LeaseSignatureConsent,
      ),
      safeError,
    );
    assert.equal(context.calls.length, 0);
  });
}

for (const invalid of [
  null,
  undefined,
  [],
  {},
  [result],
  { ...result, lease_id: "2abc0000-0000-4000-8000-000000000002" },
  { ...result, version_id: "5def0000-0000-4000-8000-000000000002" },
  { ...result, status: "active" },
  { ...result, status: "sent_for_signature" },
  { ...result, signed_at: null },
  { ...result, signed_at: "" },
  { ...result, signed_at: "2026-10-11" },
  { ...result, signed_at: "2026-02-30T12:34:56Z" },
  { ...result, signed_at: "2026-10-11T25:34:56Z" },
]) {
  test(`finalization: rejects an incomplete or mismatched result ${JSON.stringify(invalid)}`, async () => {
    const context = fixture(invalid);
    await assert.rejects(
      finalizeLeaseSignature(context.client, version, consent),
      safeError,
    );
    assert.equal(context.calls.length, 1);
  });
}

test("finalization: accepts a valid UTC server timestamp and returns only the contract", async () => {
  const utcResult = { ...result, signed_at: "2026-10-11T12:34:56Z" };
  const context = fixture({ ...utcResult, internal_detail: privateDetail });
  assert.deepEqual(
    await finalizeLeaseSignature(context.client, version, consent),
    utcResult,
  );
});

test("finalization: a returned error never becomes success even when data is populated", async () => {
  const context = fixture(result, { message: privateDetail });
  await assert.rejects(
    finalizeLeaseSignature(context.client, version, consent),
    safeError,
  );
});

test("finalization: synchronous and asynchronous RPC errors are sanitized", async () => {
  for (const client of [
    {
      rpc() {
        throw new Error(privateDetail);
      },
    },
    {
      async rpc() {
        throw new Error(privateDetail);
      },
    },
  ]) {
    await assert.rejects(
      finalizeLeaseSignature(client, version, consent),
      safeError,
    );
  }
});

test("finalization: retry reuses the same operation after a lost response", async () => {
  const calls: unknown[] = [];
  const client: LeaseFinalizationClient = {
    async rpc(_name, args) {
      calls.push(args);
      if (calls.length === 1) throw new Error(privateDetail);
      return { data: result, error: null };
    },
  };
  await assert.rejects(
    finalizeLeaseSignature(client, version, consent),
    safeError,
  );
  assert.deepEqual(
    await finalizeLeaseSignature(client, version, consent),
    result,
  );
  assert.deepEqual(calls[0], calls[1]);
});
