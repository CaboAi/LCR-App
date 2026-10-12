import assert from "node:assert/strict";
import { test } from "node:test";
import type { PropertyPhotoDependencies } from "./propertyPhotoSubmission";

const {
  createPropertyPhotoSubmission,
  savePropertyPhotos,
  requireSavedPropertyId,
  requirePropertyPhotoContext,
} = (await import(
  new URL("./propertyPhotoSubmission.ts", import.meta.url).href
)) as typeof import("./propertyPhotoSubmission");

const ownerId = "7abc0000-0000-4000-8000-000000000001";
const agentId = "7abc0000-0000-4000-8000-000000000002";
const propertyId = "8abc0000-0000-4000-8000-000000000001";
const fileId = "9abc0000-0000-4000-8000-000000000001";
const secondFileId = "9abc0000-0000-4000-8000-000000000002";

test("affected row confirms the exact property", () => {
  assert.doesNotThrow(() =>
    requireSavedPropertyId({ id: propertyId }, propertyId),
  );
});

for (const row of [
  null,
  undefined,
  {},
  [],
  { id: ownerId },
  { id: null },
  propertyId,
]) {
  test(`missing or mismatched affected row fails: ${JSON.stringify(row)}`, () => {
    assert.throws(() => requireSavedPropertyId(row, propertyId));
  });
}

function fixture(propertyExists = false, actorId = ownerId) {
  const calls: unknown[] = [];
  const submission = createPropertyPhotoSubmission({
    propertyId,
    landlordId: ownerId,
    actorId,
    propertyExists,
  });
  let generated = 0;
  const dependencies: PropertyPhotoDependencies = {
    async createProperty(property) {
      calls.push(["create", property]);
    },
    async uploadPhoto(uri, path) {
      calls.push(["upload", uri, path]);
      return `https://photos.invalid/${path}`;
    },
    async saveProperty(photos) {
      calls.push(["save", photos]);
    },
    generateUUID() {
      return generated++ === 0 ? fileId : secondFileId;
    },
  };
  const selection = {
    actorId,
    selectedImageUris: ["synthetic://one", "synthetic://two"],
    existingPhotoUrls: [] as string[],
  };
  return { calls, submission, dependencies, selection };
}

test("failed edit cannot be reused as a new listing", async () => {
  const f = fixture(true);
  f.dependencies.saveProperty = async () => {
    throw new Error("Retry");
  };
  await assert.rejects(
    savePropertyPhotos(f.submission, f.selection, f.dependencies),
  );
  assert.throws(() => requirePropertyPhotoContext(f.submission, ownerId));
});

test("created provisional row keeps create mode on retry", async () => {
  const f = fixture();
  f.dependencies.saveProperty = async () => {
    throw new Error("Retry");
  };
  await assert.rejects(
    savePropertyPhotos(f.submission, f.selection, f.dependencies),
  );
  assert.equal(f.submission.propertyExists, true);
  assert.doesNotThrow(() => requirePropertyPhotoContext(f.submission, ownerId));
  assert.throws(() =>
    requirePropertyPhotoContext(f.submission, ownerId, {
      id: propertyId,
      landlord_id: ownerId,
    }),
  );
});

test("unchanged edit context remains valid", () => {
  const f = fixture(true, agentId);
  assert.doesNotThrow(() =>
    requirePropertyPhotoContext(f.submission, agentId, {
      id: propertyId,
      landlord_id: ownerId,
    }),
  );
});

for (const initialProperty of [
  { id: fileId, landlord_id: ownerId },
  { id: propertyId, landlord_id: agentId },
]) {
  test(`changed edit identity rejects: ${JSON.stringify(initialProperty)}`, () => {
    const f = fixture(true);
    assert.throws(() =>
      requirePropertyPhotoContext(f.submission, ownerId, initialProperty),
    );
  });
}

test("changed current actor fails context validation", () => {
  const f = fixture(true);
  assert.throws(() =>
    requirePropertyPhotoContext(f.submission, agentId, {
      id: propertyId,
      landlord_id: ownerId,
    }),
  );
});

test("new listing exists in paused state before canonical uploads and final publication", async () => {
  const f = fixture();
  await savePropertyPhotos(f.submission, f.selection, f.dependencies);
  assert.deepEqual(f.calls, [
    [
      "create",
      { id: propertyId, landlord_id: ownerId, status: "paused", photos: [] },
    ],
    ["upload", "synthetic://one", `${ownerId}/${propertyId}/${fileId}.jpg`],
    [
      "upload",
      "synthetic://two",
      `${ownerId}/${propertyId}/${secondFileId}.jpg`,
    ],
    [
      "save",
      [
        `https://photos.invalid/${ownerId}/${propertyId}/${fileId}.jpg`,
        `https://photos.invalid/${ownerId}/${propertyId}/${secondFileId}.jpg`,
      ],
    ],
  ]);
});

test("failed property creation cannot upload or publish", async () => {
  const f = fixture();
  f.dependencies.createProperty = async () => {
    throw new Error("Denied");
  };
  await assert.rejects(
    savePropertyPhotos(f.submission, f.selection, f.dependencies),
    /Denied/,
  );
  assert.deepEqual(
    {
      calls: f.calls,
      exists: f.submission.propertyExists,
      saving: f.submission.saving,
    },
    { calls: [], exists: false, saving: false },
  );
});

test("partial upload retry retains same property and known successful file", async () => {
  const f = fixture();
  const upload = f.dependencies.uploadPhoto;
  let fail = true;
  f.dependencies.uploadPhoto = async (uri, path) => {
    if (uri === "synthetic://two" && fail) {
      fail = false;
      throw new Error("Network unavailable");
    }
    return upload(uri, path);
  };
  await assert.rejects(
    savePropertyPhotos(f.submission, f.selection, f.dependencies),
    /Network unavailable/,
  );
  assert.equal(f.submission.propertyExists, true);
  await savePropertyPhotos(f.submission, f.selection, f.dependencies);
  assert.deepEqual(
    f.calls.map((call) => (call as string[]).slice(0, 2)),
    [
      [
        "create",
        { id: propertyId, landlord_id: ownerId, status: "paused", photos: [] },
      ],
      ["upload", "synthetic://one"],
      ["upload", "synthetic://two"],
      [
        "save",
        [
          `https://photos.invalid/${ownerId}/${propertyId}/${fileId}.jpg`,
          `https://photos.invalid/${ownerId}/${propertyId}/${secondFileId}.jpg`,
        ],
      ],
    ],
  );
});

test("metadata retry reuses every known upload", async () => {
  const f = fixture();
  const save = f.dependencies.saveProperty;
  let fail = true;
  f.dependencies.saveProperty = async (photos) => {
    if (fail) {
      fail = false;
      throw new Error("No affected property");
    }
    return save(photos);
  };
  await assert.rejects(
    savePropertyPhotos(f.submission, f.selection, f.dependencies),
    /No affected property/,
  );
  await savePropertyPhotos(f.submission, f.selection, f.dependencies);
  assert.deepEqual(
    f.calls.map((call) => (call as string[])[0]),
    ["create", "upload", "upload", "save"],
  );
});

test("assigned agent uploads into property owner's folder", async () => {
  const f = fixture(true, agentId);
  f.selection.selectedImageUris = ["synthetic://one"];
  f.selection.existingPhotoUrls = ["https://photos.invalid/retained.jpg"];
  await savePropertyPhotos(f.submission, f.selection, f.dependencies);
  assert.deepEqual(f.calls, [
    ["upload", "synthetic://one", `${ownerId}/${propertyId}/${fileId}.jpg`],
    [
      "save",
      [
        "https://photos.invalid/retained.jpg",
        `https://photos.invalid/${ownerId}/${propertyId}/${fileId}.jpg`,
      ],
    ],
  ]);
});

test("changed selection excludes cached but unselected photos", async () => {
  const f = fixture(true);
  f.dependencies.saveProperty = async () => {
    throw new Error("Retry");
  };
  await assert.rejects(
    savePropertyPhotos(f.submission, f.selection, f.dependencies),
    /Retry/,
  );
  f.selection.selectedImageUris = ["synthetic://two"];
  f.dependencies.saveProperty = async (photos) => {
    f.calls.push(["save", photos]);
  };
  await savePropertyPhotos(f.submission, f.selection, f.dependencies);
  assert.deepEqual(f.calls.at(-1), [
    "save",
    [`https://photos.invalid/${ownerId}/${propertyId}/${secondFileId}.jpg`],
  ]);
});

test("session changes cannot reuse a previous actor's submission", async () => {
  const f = fixture();
  f.selection.actorId = agentId;
  await assert.rejects(
    savePropertyPhotos(f.submission, f.selection, f.dependencies),
  );
  assert.deepEqual(f.calls, []);
});

test("agent cannot create an unsaved owner's property", () => {
  assert.throws(() => fixture(false, agentId));
});

for (const invalidId of [
  "",
  "owner/other",
  `${ownerId}\n`,
  ownerId.toUpperCase(),
]) {
  test(`invalid identity rejects before any IO: ${JSON.stringify(invalidId)}`, () => {
    assert.throws(() =>
      createPropertyPhotoSubmission({
        propertyId,
        landlordId: invalidId,
        actorId: ownerId,
        propertyExists: true,
      }),
    );
  });
}

test("invalid filename rejects before upload and does not publish", async () => {
  const f = fixture(true);
  f.dependencies.generateUUID = () => "../foreign";
  await assert.rejects(
    savePropertyPhotos(f.submission, f.selection, f.dependencies),
  );
  assert.deepEqual(f.calls, []);
});

test("duplicate submit cannot overlap creation or uploads", async () => {
  const f = fixture();
  let release: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  f.dependencies.createProperty = async () => {
    await pending;
  };
  const first = savePropertyPhotos(f.submission, f.selection, f.dependencies);
  await assert.rejects(
    savePropertyPhotos(f.submission, f.selection, f.dependencies),
  );
  release();
  await first;
  assert.equal(f.submission.saving, false);
});
