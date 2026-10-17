import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const xcode = require("xcode");
// Resolve the dependency used by xcode, including a possible nested override.
const xcodeRequire = createRequire(require.resolve("xcode"));
const uuid = xcodeRequire("uuid");
const uuidVersion = xcodeRequire("uuid/package.json").version;
const {
  addFileToGroupAndLink,
} = require("@expo/config-plugins/build/ios/utils/Xcodeproj");
const rootId = "A11111111111111111111111";
const groupId = "B22222222222222222222222";
const fixture = `// !$*UTF8*$!
{
  archiveVersion = 1;
  classes = {};
  objectVersion = 56;
  objects = {
    /* Begin PBXBuildFile section */
    /* End PBXBuildFile section */
    /* Begin PBXFileReference section */
    /* End PBXFileReference section */
    /* Begin PBXGroup section */
    ${groupId} = { isa = PBXGroup; children = (); name = Fixture; path = Fixture; sourceTree = "<group>"; };
    /* End PBXGroup section */
    /* Begin PBXProject section */
    ${rootId} = { isa = PBXProject; mainGroup = ${groupId}; targets = (); };
    /* End PBXProject section */
  };
  rootObject = ${rootId};
}
`;

test("xcode and Expo mutate and round-trip project references with the resolved UUID", async () => {
  const directory = await mkdtemp(join(tmpdir(), "lcr-xcode-dependency-"));
  try {
    const path = join(directory, "project.pbxproj");
    await writeFile(path, fixture);
    const project = xcode.project(path).parseSync();
    const existing = new Set(project.allUuids());
    const generated = Array.from({ length: 1000 }, () =>
      project.generateUuid(),
    );
    assert.equal(new Set(generated).size, generated.length);
    for (const id of generated) {
      assert.match(id, /^[0-9A-F]{24}$/);
      assert.ok(!existing.has(id));
    }

    const added = project.addPbxGroup(["Probe.m"], "Probe", "Probe");
    project.hash.project.objects.PBXGroup[groupId].children.push({
      value: added.uuid,
      comment: "Probe",
    });
    let expoFile;
    addFileToGroupAndLink({
      filepath: "ExpoProbe.m",
      groupName: "Fixture",
      project,
      targetUuid: rootId,
      addFileToProject({ project: current, file }) {
        expoFile = file;
        current.addToPbxFileReferenceSection(file);
        current.addToPbxBuildFileSection(file);
      },
    });
    assert.ok(expoFile, "Expo must add a file through its real consumer API");
    for (const id of [added.uuid, expoFile.uuid, expoFile.fileRef]) {
      assert.match(id, /^[0-9A-F]{24}$/);
      assert.ok(!existing.has(id));
    }
    await writeFile(path, project.writeSync());
    const reparsed = xcode.project(path).parseSync();
    assert.equal(reparsed.hash.project.rootObject, rootId);
    assert.ok(
      reparsed.hash.project.objects.PBXGroup[groupId].children.some(
        ({ value }) => value === added.uuid,
      ),
    );
    const probeRef =
      reparsed.hash.project.objects.PBXGroup[added.uuid].children[0].value;
    assert.equal(
      reparsed.pbxFileReferenceSection()[probeRef].path.replace(/^"|"$/g, ""),
      "Probe.m",
    );
    assert.ok(
      Object.values(reparsed.pbxBuildFileSection()).some(
        (entry) => entry?.fileRef === probeRef,
      ),
    );
    assert.ok(
      reparsed.hash.project.objects.PBXGroup[groupId].children.some(
        ({ value }) => value === expoFile.fileRef,
      ),
    );
    assert.equal(
      reparsed.pbxBuildFileSection()[expoFile.uuid].fileRef,
      expoFile.fileRef,
    );
    assert.equal(
      reparsed
        .pbxFileReferenceSection()
        [expoFile.fileRef].path.replace(/^"|"$/g, ""),
      "ExpoProbe.m",
    );
  } finally {
    const cleanupPath = resolve(directory);
    assert.equal(
      dirname(cleanupPath),
      resolve(tmpdir()),
      "cleanup must stay directly inside the OS temporary directory",
    );
    assert.ok(
      basename(cleanupPath).startsWith("lcr-xcode-dependency-"),
      "cleanup must target this test's generated fixture directory",
    );
    await rm(cleanupPath, { recursive: true, force: true });
  }
});

for (const api of ["v3", "v5"]) {
  test(`xcode-resolved uuid ${uuidVersion} ${api} rejects invalid output bounds`, () => {
    for (const [length, offset] of [
      [8, 4],
      [16, -1],
      [16, 1],
    ]) {
      const output = new Uint8Array(length).fill(170);
      assert.throws(
        () => uuid[api]("probe", uuid[api].DNS, output, offset),
        RangeError,
        `${api} must reject buffer length ${length} at offset ${offset}`,
      );
      assert.ok(
        output.every((byte) => byte === 170),
        "rejected writes must leave the buffer intact",
      );
    }
  });
}

test(`xcode-resolved uuid ${uuidVersion} exposes patched v6 and rejects invalid output bounds`, () => {
  assert.equal(
    typeof uuid.v6,
    "function",
    "the security override must resolve the patched UUID API",
  );
  for (const [length, offset] of [
    [8, 4],
    [16, -1],
    [16, 1],
  ]) {
    const output = new Uint8Array(length).fill(170);
    assert.throws(() => uuid.v6({}, output, offset), RangeError);
    assert.ok(output.every((byte) => byte === 170));
  }
});
