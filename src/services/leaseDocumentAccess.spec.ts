import assert from "node:assert/strict";
import { test } from "node:test";
import type { LeaseDownloadTab, LeaseStorage } from "./leaseDocumentAccess";

const {
  getLeaseDownloadUrl,
  LEASE_DOWNLOAD_SECONDS,
  resolveLeaseObjectPath,
  openLeaseDownload,
} = (await import(
  new URL("./leaseDocumentAccess.ts", import.meta.url).href
)) as typeof import("./leaseDocumentAccess");

const backend = "https://kcabxjlytexswalqdvut.supabase.co";
const leaseId = "20000000-0000-4000-8000-000000000001";
const otherLease = "20000000-0000-4000-8000-000000000002";
const documentPath = `${leaseId}/lease-signed.pdf`;
const signaturePath = `${leaseId}/signature.png`;
const legacyPrefix = `${backend}/storage/v1/object/public/leases/`;
const signedPrefix = `${backend}/storage/v1/object/sign/leases/`;
const internalDetail = "sensitive_storage_internal_detail";

function storageFixture(
  options: {
    error?: unknown;
    missingData?: boolean;
    signedUrl?: string;
    throws?: boolean;
  } = {},
) {
  const calls = {
    buckets: [] as string[],
    signatures: [] as {
      path: string;
      seconds: number;
      options: { download: boolean };
    }[],
  };
  const storage: LeaseStorage = {
    from(bucket) {
      calls.buckets.push(bucket);
      return {
        async createSignedUrl(path, seconds, signOptions) {
          calls.signatures.push({ path, seconds, options: signOptions });
          if (options.throws) throw new Error(internalDetail);
          return {
            data: options.missingData
              ? null
              : {
                  signedUrl:
                    options.signedUrl ??
                    `${signedPrefix}${path}?token=synthetic-${calls.signatures.length}`,
                },
            error: options.error ?? null,
          };
        },
      };
    },
  };
  return { storage, calls };
}

for (const path of [documentPath, signaturePath]) {
  test(`lease reference accepts canonical object key ${path}`, () => {
    assert.equal(resolveLeaseObjectPath(leaseId, path, backend), path);
  });
  test(`lease reference accepts same-backend legacy public URL for ${path}`, () => {
    assert.equal(
      resolveLeaseObjectPath(leaseId, `${legacyPrefix}${path}`, backend),
      path,
    );
  });
}

const invalidReferences: [string, string][] = [
  ["empty", ""],
  ["bare filename", "lease-signed.pdf"],
  ["other lease", `${otherLease}/lease-signed.pdf`],
  ["other lease legacy URL", `${legacyPrefix}${otherLease}/lease-signed.pdf`],
  ["other filename", `${leaseId}/lease.pdf`],
  ["other extension", `${leaseId}/lease-signed.html`],
  ["uppercase object path", `${leaseId.toUpperCase()}/LEASE-SIGNED.PDF`],
  ["bucket-prefixed key", `leases/${documentPath}`],
  ["leading slash key", `/${documentPath}`],
  ["trailing slash key", `${documentPath}/`],
  [
    "other bucket URL",
    `${backend}/storage/v1/object/public/avatars/${documentPath}`,
  ],
  ["wrong public path", `${backend}/storage/v1/object/public/${documentPath}`],
  [
    "external origin",
    `https://synthetic.invalid/storage/v1/object/public/leases/${documentPath}`,
  ],
  ["HTTP origin", `${legacyPrefix.replace("https:", "http:")}${documentPath}`],
  [
    "protocol-relative URL",
    `//kcabxjlytexswalqdvut.supabase.co/storage/v1/object/public/leases/${documentPath}`,
  ],
  [
    "userinfo with same host",
    `${legacyPrefix.replace("https://", "https://name:password@")}xxx/../${documentPath}`,
  ],
  [
    "userinfo without traversal",
    `${legacyPrefix.replace("https://", "https://name:password@")}${documentPath}`,
  ],
  [
    "alternate port",
    `${legacyPrefix.replace(".co/", ".co:8443/")}${documentPath}`,
  ],
  [
    "explicit default port",
    `${legacyPrefix.replace(".co/", ".co:443/")}${documentPath}`,
  ],
  ["key query", `${documentPath}?download=true`],
  ["key fragment", `${documentPath}#fragment`],
  ["legacy URL query", `${legacyPrefix}${documentPath}?download=true`],
  ["legacy URL fragment", `${legacyPrefix}${documentPath}#fragment`],
  [
    "existing signed token URL",
    `${signedPrefix}${documentPath}?token=old-token`,
  ],
  [
    "authenticated object URL",
    `${backend}/storage/v1/object/authenticated/leases/${documentPath}`,
  ],
  ["leading whitespace", ` ${documentPath}`],
  ["trailing whitespace", `${documentPath} `],
  ["URL leading whitespace", ` ${legacyPrefix}${documentPath}`],
  ["URL trailing newline", `${legacyPrefix}${documentPath}\n`],
  [
    "tab in URL host",
    `${legacyPrefix.replace(".co/", ".c\to/")}${documentPath}`,
  ],
  ["null byte", `${leaseId}/lease-signed.pdf\0`],
  ["backslash key", `${leaseId}\\lease-signed.pdf`],
  ["backslash URL", `${legacyPrefix}${leaseId}\\lease-signed.pdf`],
  ["encoded separator key", `${leaseId}%2flease-signed.pdf`],
  ["encoded separator URL", `${legacyPrefix}${leaseId}%2Flease-signed.pdf`],
  ["encoded backslash", `${legacyPrefix}${leaseId}%5Clease-signed.pdf`],
  ["encoded filename", `${legacyPrefix}${leaseId}/lease%2Dsigned.pdf`],
  [
    "double encoded separator",
    `${legacyPrefix}${leaseId}%252Flease-signed.pdf`,
  ],
  ["key dot traversal", `${otherLease}/../${documentPath}`],
  ["legacy dot traversal", `${legacyPrefix}${otherLease}/../${documentPath}`],
  ["legacy current-directory traversal", `${legacyPrefix}./${documentPath}`],
  ["encoded dot traversal", `${legacyPrefix}%2e%2e/leases/${documentPath}`],
  ["extra URL slash", `${legacyPrefix}/${documentPath}`],
];

for (const [label, reference] of invalidReferences) {
  test(`lease reference rejects ${label} before storage access`, async () => {
    assert.throws(() => resolveLeaseObjectPath(leaseId, reference, backend));
    const context = storageFixture();
    await assert.rejects(() =>
      getLeaseDownloadUrl(context.storage, backend, leaseId, reference),
    );
    assert.deepEqual(context.calls, { buckets: [], signatures: [] });
  });
}

for (const invalidLease of [
  "",
  "not-a-uuid",
  `${leaseId} `,
  `${leaseId}\n`,
  `${leaseId}/../${otherLease}`,
]) {
  test(`lease reference rejects invalid lease identifier ${JSON.stringify(invalidLease)}`, async () => {
    assert.throws(() =>
      resolveLeaseObjectPath(invalidLease, documentPath, backend),
    );
    const context = storageFixture();
    await assert.rejects(() =>
      getLeaseDownloadUrl(context.storage, backend, invalidLease, documentPath),
    );
    assert.deepEqual(context.calls, { buckets: [], signatures: [] });
  });
}

test("private downloads request sixty-second download URLs from the leases bucket", async () => {
  const context = storageFixture();
  const url = await getLeaseDownloadUrl(
    context.storage,
    backend,
    leaseId,
    `${legacyPrefix}${documentPath}`,
  );
  assert.equal(LEASE_DOWNLOAD_SECONDS, 60);
  assert.equal(url, `${signedPrefix}${documentPath}?token=synthetic-1`);
  assert.deepEqual(context.calls, {
    buckets: ["leases"],
    signatures: [
      { path: documentPath, seconds: 60, options: { download: true } },
    ],
  });
});

test("private downloads create a fresh signed URL for every request", async () => {
  const context = storageFixture();
  const first = await getLeaseDownloadUrl(
    context.storage,
    backend,
    leaseId,
    documentPath,
  );
  const second = await getLeaseDownloadUrl(
    context.storage,
    backend,
    leaseId,
    documentPath,
  );
  assert.notEqual(first, second);
  assert.equal(context.calls.signatures.length, 2);
});

test("private signature download uses its validated canonical key", async () => {
  const context = storageFixture();
  const url = await getLeaseDownloadUrl(
    context.storage,
    backend,
    leaseId,
    signaturePath,
  );
  assert.equal(url, `${signedPrefix}${signaturePath}?token=synthetic-1`);
  assert.deepEqual(context.calls.signatures, [
    { path: signaturePath, seconds: 60, options: { download: true } },
  ]);
});

for (const [label, options] of [
  ["returned storage error", { error: { message: internalDetail } }],
  ["thrown storage error", { throws: true }],
  ["missing signed data", { missingData: true }],
  ["empty signed URL", { signedUrl: "" }],
] as const) {
  test(`private downloads fail generically on ${label}`, async () => {
    const context = storageFixture(options);
    await assert.rejects(
      () =>
        getLeaseDownloadUrl(context.storage, backend, leaseId, documentPath),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.ok(error.message.length > 0);
        assert.ok(!error.message.includes(internalDetail));
        return true;
      },
    );
  });
}

for (const [label, signedUrl] of [
  [
    "external origin",
    `https://synthetic.invalid/storage/v1/object/sign/leases/${documentPath}?token=test`,
  ],
  [
    "HTTP origin",
    `${signedPrefix.replace("https:", "http:")}${documentPath}?token=test`,
  ],
  [
    "userinfo",
    `${signedPrefix.replace("https://", "https://user@")}${documentPath}?token=test`,
  ],
  [
    "alternate port",
    `${signedPrefix.replace(".co/", ".co:8443/")}${documentPath}?token=test`,
  ],
  ["wrong lease", `${signedPrefix}${otherLease}/lease-signed.pdf?token=test`],
  ["wrong object", `${signedPrefix}${signaturePath}?token=test`],
  ["public URL", `${legacyPrefix}${documentPath}?token=test`],
  [
    "wrong bucket",
    `${backend}/storage/v1/object/sign/avatars/${documentPath}?token=test`,
  ],
  ["missing token", `${signedPrefix}${documentPath}`],
  ["empty token", `${signedPrefix}${documentPath}?token=`],
  ["fragment", `${signedPrefix}${documentPath}?token=test#fragment`],
  [
    "normalized traversal",
    `${signedPrefix}${otherLease}/../${documentPath}?token=test`,
  ],
  [
    "encoded path separator",
    `${signedPrefix}${leaseId}%2Flease-signed.pdf?token=test`,
  ],
] as const) {
  test(`private downloads reject returned ${label}`, async () => {
    const context = storageFixture({ signedUrl });
    await assert.rejects(() =>
      getLeaseDownloadUrl(context.storage, backend, leaseId, documentPath),
    );
  });
}

test("private downloads accept the provider's optional download query", async () => {
  const signedUrl = `${signedPrefix}${documentPath}?token=synthetic-token&download=`;
  const context = storageFixture({ signedUrl });
  assert.equal(
    await getLeaseDownloadUrl(context.storage, backend, leaseId, documentPath),
    signedUrl,
  );
});

function navigationFixture(options: { navigationThrows?: boolean } = {}) {
  const events: string[] = [];
  let opener: unknown = "original-opener";
  const tab: LeaseDownloadTab = {
    get opener() {
      return opener;
    },
    set opener(value) {
      opener = value;
      events.push("clear-opener");
    },
    location: {
      replace(url) {
        events.push(`replace:${url}`);
        if (options.navigationThrows) throw new Error(internalDetail);
      },
    },
    close() {
      events.push("close");
    },
  };
  return { tab, events };
}

function genericNavigationError(error: unknown): boolean {
  assert.ok(error instanceof Error);
  assert.ok(error.message.length > 0);
  assert.ok(!error.message.includes(internalDetail));
  return true;
}

test("lease navigation: web opens and detaches its tab synchronously before signing", async () => {
  const context = navigationFixture();
  const signedUrl = `${signedPrefix}${documentPath}?token=synthetic-token`;
  const task = openLeaseDownload(
    async () => {
      context.events.push("get-url");
      assert.equal(context.tab.opener, null);
      return signedUrl;
    },
    {
      openTab() {
        context.events.push("open-tab");
        return context.tab;
      },
    },
  );
  void task.catch(() => {});
  assert.deepEqual(context.events, ["open-tab", "clear-opener", "get-url"]);
  await task;
  assert.deepEqual(context.events, [
    "open-tab",
    "clear-opener",
    "get-url",
    `replace:${signedUrl}`,
  ]);
});

test("lease navigation: blocked popup rejects without requesting a signed URL", async () => {
  let requests = 0;
  await assert.rejects(() =>
    openLeaseDownload(
      async () => {
        requests += 1;
        return `${signedPrefix}${documentPath}?token=unused`;
      },
      { openTab: () => null },
    ),
  );
  assert.equal(requests, 0);
});

for (const failure of ["rejected promise", "synchronous throw"] as const) {
  test(`lease navigation: web closes its tab on URL retrieval ${failure}`, async () => {
    const context = navigationFixture();
    const getUrl =
      failure === "synchronous throw"
        ? () => {
            context.events.push("get-url");
            throw new Error(internalDetail);
          }
        : async () => {
            context.events.push("get-url");
            throw new Error(internalDetail);
          };
    await assert.rejects(
      () =>
        openLeaseDownload(getUrl, {
          openTab() {
            context.events.push("open-tab");
            return context.tab;
          },
        }),
      genericNavigationError,
    );
    assert.deepEqual(context.events, [
      "open-tab",
      "clear-opener",
      "get-url",
      "close",
    ]);
  });
}

test("lease navigation: web closes its tab on navigation failure without exposing details", async () => {
  const context = navigationFixture({ navigationThrows: true });
  const signedUrl = `${signedPrefix}${documentPath}?token=synthetic-token`;
  await assert.rejects(
    () =>
      openLeaseDownload(async () => signedUrl, {
        openTab() {
          context.events.push("open-tab");
          return context.tab;
        },
      }),
    genericNavigationError,
  );
  assert.deepEqual(context.events, [
    "open-tab",
    "clear-opener",
    `replace:${signedUrl}`,
    "close",
  ]);
});

test("lease navigation: web signs through the real download helper after reserving the tab", async () => {
  const context = navigationFixture();
  const storage = storageFixture();
  await openLeaseDownload(
    () => {
      assert.deepEqual(context.events, ["open-tab", "clear-opener"]);
      return getLeaseDownloadUrl(
        storage.storage,
        backend,
        leaseId,
        documentPath,
      );
    },
    {
      openTab() {
        context.events.push("open-tab");
        return context.tab;
      },
    },
  );
  assert.deepEqual(storage.calls.signatures, [
    { path: documentPath, seconds: 60, options: { download: true } },
  ]);
  assert.equal(
    context.events.at(-1),
    `replace:${signedPrefix}${documentPath}?token=synthetic-1`,
  );
});

test("lease navigation: native obtains the URL first and awaits platform navigation", async () => {
  const events: string[] = [];
  const signedUrl = `${signedPrefix}${documentPath}?token=synthetic-token`;
  let release = () => {};
  let signalStarted = () => {};
  const pendingOpen = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started = new Promise<void>((resolve) => {
    signalStarted = resolve;
  });
  let settled = false;
  const task = openLeaseDownload(
    async () => {
      events.push("get-url");
      return signedUrl;
    },
    {
      async openUrl(url) {
        events.push(`open-url:${url}`);
        signalStarted();
        await pendingOpen;
        events.push("platform-navigation-finished");
      },
    },
  ).then(() => {
    settled = true;
  });
  await Promise.race([started, task]);
  try {
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(settled, false, "The navigation helper must await openUrl");
    assert.deepEqual(events, ["get-url", `open-url:${signedUrl}`]);
  } finally {
    release();
  }
  await task;
  assert.equal(settled, true);
  assert.equal(events.at(-1), "platform-navigation-finished");
});

test("lease navigation: native URL retrieval failure never opens a platform URL", async () => {
  let opened = 0;
  await assert.rejects(
    () =>
      openLeaseDownload(
        async () => {
          throw new Error(internalDetail);
        },
        {
          async openUrl() {
            opened += 1;
          },
        },
      ),
    genericNavigationError,
  );
  assert.equal(opened, 0);
});

test("lease navigation: native platform failure rejects without exposing details", async () => {
  await assert.rejects(
    () =>
      openLeaseDownload(
        async () => `${signedPrefix}${documentPath}?token=test`,
        {
          async openUrl() {
            throw new Error(internalDetail);
          },
        },
      ),
    genericNavigationError,
  );
});

const versionId = "5def0000-0000-4000-8000-000000000001";
const versionPrefix = `${leaseId}/versions/${versionId}`;
for (const filename of ["signature.png", "lease-signed.pdf"]) {
  const path = `${versionPrefix}/${filename}`;
  test(`versioned lease reference accepts canonical ${filename} path`, async () => {
    assert.equal(resolveLeaseObjectPath(leaseId, path, backend), path);
    const context = storageFixture();
    assert.equal(
      await getLeaseDownloadUrl(context.storage, backend, leaseId, path),
      `${signedPrefix}${path}?token=synthetic-1`,
    );
    assert.deepEqual(context.calls.signatures, [
      { path, seconds: 60, options: { download: true } },
    ]);
  });
  test(`versioned lease reference accepts same-backend public-style ${filename} reference`, () => {
    assert.equal(
      resolveLeaseObjectPath(leaseId, `${legacyPrefix}${path}`, backend),
      path,
    );
  });
}

for (const [label, reference] of [
  ["other lease", `${otherLease}/versions/${versionId}/lease-signed.pdf`],
  [
    "other lease public URL",
    `${legacyPrefix}${otherLease}/versions/${versionId}/lease-signed.pdf`,
  ],
  [
    "uppercase version",
    `${leaseId}/versions/${versionId.toUpperCase()}/lease-signed.pdf`,
  ],
  ["invalid version", `${leaseId}/versions/invalid/lease-signed.pdf`],
  ["missing version", `${leaseId}/versions/lease-signed.pdf`],
  ["extra path segment", `${versionPrefix}/nested/lease-signed.pdf`],
  ["unsupported file", `${versionPrefix}/lease.html`],
  [
    "dot traversal",
    `${leaseId}/versions/other/../${versionId}/lease-signed.pdf`,
  ],
  [
    "public dot traversal",
    `${legacyPrefix}${leaseId}/versions/other/../${versionId}/lease-signed.pdf`,
  ],
  [
    "encoded version",
    `${leaseId}/versions/${versionId.replace("d", "%64")}/lease-signed.pdf`,
  ],
  ["encoded separator", `${leaseId}/versions/${versionId}%2Flease-signed.pdf`],
  ["backslash", `${leaseId}/versions/${versionId}\\lease-signed.pdf`],
  ["query", `${versionPrefix}/lease-signed.pdf?token=old`],
  ["fragment", `${versionPrefix}/lease-signed.pdf#fragment`],
  ["trailing whitespace", `${versionPrefix}/lease-signed.pdf `],
  ["token URL", `${signedPrefix}${versionPrefix}/lease-signed.pdf?token=old`],
  [
    "external public origin",
    `https://synthetic.invalid/storage/v1/object/public/leases/${versionPrefix}/lease-signed.pdf`,
  ],
] as const) {
  test(`versioned lease reference rejects ${label} before storage`, async () => {
    assert.throws(() => resolveLeaseObjectPath(leaseId, reference, backend));
    const context = storageFixture();
    await assert.rejects(() =>
      getLeaseDownloadUrl(context.storage, backend, leaseId, reference),
    );
    assert.deepEqual(context.calls, { buckets: [], signatures: [] });
  });
}
