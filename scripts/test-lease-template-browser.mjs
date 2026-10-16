import { Buffer } from "node:buffer";
// Local browser verification of the real lease renderers/PDF converter.
// No credentials, remote backend, or production app entrypoint are loaded.
// Run: node scripts/test-lease-template-browser.mjs; open http://127.0.0.1:8765.
// Browser automation may await window.runTests({ pdf: true }).
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { build, stop } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sources = [
  "src/utils/formatDateValue.ts",
  "src/templates/leaseTemplate.shared.ts",
  "src/templates/leaseTemplateSafety.ts",
  "src/templates/leaseTemplate.en.ts",
  "src/templates/leaseTemplate.es.ts",
  "src/templates/leaseTemplate.ts",
  "src/services/leasePdf.ts",
  "src/services/leaseDocumentService.ts",
  "src/services/leaseFinalization.ts",
  "src/services/leaseDocumentAccess.ts",
  "src/services/leaseDocumentUploads.ts",
];

function browserBootstrap(modules) {
  const cache = new Map();
  const uploadCalls = [];
  function load(id) {
    if (id === "react-native")
      return {
        Platform: { OS: "web" },
        Linking: {
          openURL() {
            throw new Error("Unexpected native call");
          },
        },
      };
    if (id === "html2pdf.js/src/index.js")
      return {
        default: () => {
          const worker = (
            window.lcrHtml2pdfOverride || window.LcrPdfRuntime.html2pdf
          )();
          (window.lcrPdfWorkers ||= []).push(worker);
          return worker;
        },
      };
    if (id === "src/lib/supabase.ts")
      return {
        supabase: {
          storage: {
            from(bucket) {
              return {
                async upload(path, body, options) {
                  if (bucket !== "leases")
                    throw new Error("Unexpected storage bucket");
                  uploadCalls.push({ bucket, path, body, options });
                  return { error: null };
                },
              };
            },
          },
          from() {
            throw new Error("Database access is prohibited in this fixture");
          },
        },
      };
    if (cache.has(id)) return cache.get(id).exports;
    if (!(id in modules)) throw new Error(`Fixture module unavailable: ${id}`);
    const module = { exports: {} };
    cache.set(id, module);
    const require = (name) => {
      if (!name.startsWith(".")) return load(name);
      const parts = id.split("/").slice(0, -1);
      for (const part of name.split("/")) {
        if (part === "..") parts.pop();
        else if (part !== ".") parts.push(part);
      }
      return load(`${parts.join("/").replace(/\.ts$/, "")}.ts`);
    };
    new Function("require", "module", "exports", modules[id])(
      require,
      module,
      module.exports,
    );
    return module.exports;
  }
  window.lcrFixture = {
    ...load("src/templates/leaseTemplate.ts"),
    ...load("src/templates/leaseTemplate.en.ts"),
    ...load("src/templates/leaseTemplate.es.ts"),
    ...load("src/templates/leaseTemplateSafety.ts"),
    ...load("src/services/leasePdf.ts"),
    uploadSignature: load("src/services/leaseDocumentService.ts")
      .uploadSignature,
    createLeaseDocumentVersion: load("src/services/leaseDocumentUploads.ts")
      .createLeaseDocumentVersion,
    uploadCalls,
  };
}

async function browserTests({ pdf = true } = {}) {
  const fixture = window.lcrFixture;
  const results = [];
  const assert = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const check = async (name, task) => {
    try {
      const detail = await task();
      results.push({ name, passed: true, detail });
    } catch (error) {
      results.push({
        name,
        passed: false,
        error: error.message,
        ...(error.diagnostic ? { diagnostic: error.diagnostic } : {}),
      });
    }
  };
  const wait = () => new Promise((done) => setTimeout(done, 80));
  const navigationConfig = {
    screens: { Listing: "listing/:id", Sign: "sign/:leaseId" },
  };
  const parseNavigation = (path) =>
    window.LcrNavigationRuntime.getStateFromPath(path, navigationConfig)
      .routes[0];
  await check("navigation retains listing and lease route IDs", () => {
    assert(
      parseNavigation("/listing/home-1").params.id === "home-1",
      "Listing ID changed",
    );
    assert(
      parseNavigation("/sign/lease-1").params.leaseId === "lease-1",
      "Lease ID changed",
    );
  });
  await check(
    "navigation retains bilingual text and repeated query values",
    () => {
      const params = parseNavigation(
        "/listing/home-1?city=San+Jos%C3%A9&name=%C3%81ngela&tag=one&tag=two",
      ).params;
      assert(
        params.city === "San José" && params.name === "Ángela",
        "Unicode query changed",
      );
      assert(
        JSON.stringify(params.tag) === '["one","two"]',
        "Repeated query values changed",
      );
    },
  );
  await check(
    "navigation handles long malformed UTF-8 queries promptly",
    () => {
      const start = performance.now();
      for (const bytes of ["%FF", "%C0%AF"]) {
        assert(
          parseNavigation("/listing/home-1?bad=" + bytes.repeat(2048)).params
            .id === "home-1",
          "Malformed query changed route",
        );
      }
      const elapsedMs = performance.now() - start;
      assert(elapsedMs < 1000, "Malformed query blocked browser execution");
      return { elapsedMs };
    },
  );
  await check("installed PDF security versions reach the browser", () => {
    const versions = window.LcrPdfRuntime.versions;
    assert(versions.jspdf === "4.2.1", "Wrong jsPDF runtime");
    assert(versions.dompurify === "3.4.17", "Wrong DOMPurify runtime");
    return versions;
  });
  window.__leaseProbe = 0;
  const canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 80;
  const pen = canvas.getContext("2d");
  pen.strokeStyle = "#000080";
  pen.lineWidth = 3;
  pen.beginPath();
  pen.moveTo(10, 55);
  pen.bezierCurveTo(60, 0, 90, 75, 150, 25);
  pen.lineTo(220, 45);
  pen.stroke();
  const signature = canvas.toDataURL("image/png");
  const marker = `Ángela & O'Neil <img data-lease-probe src="/injection-probe" onerror="window.__leaseProbe++">`;
  const base = {
    landlordName: marker,
    renterName: marker,
    propertyAddress: marker,
    propertyCity: marker,
    monthlyRent: 25000,
    startDate: "2026-10-11",
    endDate: "2027-10-11",
    leaseMonths: 12,
    signatureBase64: signature,
    signedDate: "2026-10-11T12:00:00.000Z",
  };
  function inspect(element, { signed, hostile = true } = {}) {
    assert(
      !element.querySelector(
        "[data-lease-probe],script,iframe,base,form,object,embed,link",
      ),
      "Injected element reached HTML sink",
    );
    for (const node of element.querySelectorAll("*")) {
      assert(
        ![...node.attributes].some((attr) => /^on/i.test(attr.name)),
        "Event attribute reached HTML sink",
      );
    }
    const images = [...element.querySelectorAll("img")];
    assert(images.length === (signed ? 1 : 0), "Unexpected image count");
    for (const image of images)
      assert(
        image.getAttribute("src") === signature,
        "Signature source changed or external image present",
      );
    if (hostile)
      assert(
        element.textContent.includes(marker),
        "Source markup was not preserved as literal text",
      );
    assert(
      element.textContent.includes("Ángela & O'Neil"),
      "Unicode or text punctuation changed",
    );
    assert(window.__leaseProbe === 0, "Synthetic injected event executed");
  }
  for (const locale of ["en", "es"]) {
    for (const direct of [false, true]) {
      await check(
        `${locale} ${direct ? "direct renderer" : "selector"} signed DOM`,
        async () => {
          const html = direct
            ? fixture[locale === "en" ? "renderLeaseEn" : "renderLeaseEs"](base)
            : fixture.getLeaseTemplate(locale, base);
          const container = document.createElement("div");
          container.innerHTML = html;
          document.body.appendChild(container);
          try {
            await wait();
            inspect(container, { signed: true });
          } finally {
            container.remove();
          }
        },
      );
    }
    await check(`${locale} unsigned preview DOM`, async () => {
      const container = document.createElement("div");
      container.innerHTML = fixture.getLeaseTemplatePreview(locale, base);
      document.body.appendChild(container);
      try {
        await wait();
        inspect(container, { signed: false });
      } finally {
        container.remove();
      }
    });
  }
  await check("real canvas PNG validates and decodes", async () => {
    const parsed = fixture.parseLeaseSignaturePng(signature);
    assert(
      parsed.width === 240 && parsed.height === 80,
      "PNG dimensions changed",
    );
    const image = new Image();
    image.src = parsed.dataUrl;
    await image.decode();
    assert(
      image.naturalWidth === 240 && image.naturalHeight === 80,
      "Browser PNG decode failed",
    );
    return {
      bytes: parsed.bytes.length,
      width: image.naturalWidth,
      height: image.naturalHeight,
    };
  });
  await check("upload uses the exact validated PNG bytes", async () => {
    fixture.uploadCalls.length = 0;
    const version = fixture.createLeaseDocumentVersion(
      "20000000-0000-4000-8000-000000000001",
      () => "50000000-0000-4000-8000-000000000001",
    );
    await fixture.uploadSignature(version, signature);
    assert(
      fixture.uploadCalls.length === 1,
      "Expected one stubbed storage upload",
    );
    const bytes = new Uint8Array(
      await fixture.uploadCalls[0].body.arrayBuffer(),
    );
    const expected = fixture.parseLeaseSignaturePng(signature).bytes;
    assert(
      bytes.length === expected.length &&
        bytes.every((value, index) => value === expected[index]),
      "Uploaded PNG bytes differ from validated bytes",
    );
    assert(
      fixture.uploadCalls[0].options.upsert === false,
      "Upload overwrite enabled",
    );
    return { bytes: bytes.length, path: fixture.uploadCalls[0].path };
  });
  const invalid = [
    "data:image/svg+xml;base64," +
      btoa('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
    "data:image/png;base64," + btoa("not a PNG"),
    signature + '" onerror="window.__leaseProbe++',
  ];
  for (const [index, value] of invalid.entries()) {
    await check(
      `invalid signature ${index + 1} rejected before DOM/upload`,
      async () => {
        const original = document.body.appendChild;
        let offscreenAppends = 0;
        document.body.appendChild = function (child) {
          if (child.style?.left === "-9999px") offscreenAppends++;
          return original.call(this, child);
        };
        fixture.uploadCalls.length = 0;
        let renderRejected = false,
          pdfRejected = false,
          uploadRejected = false;
        try {
          try {
            fixture.getLeaseTemplate("en", { ...base, signatureBase64: value });
          } catch {
            renderRejected = true;
          }
          // The override prevents accidentally running an accepted invalid image through PDF conversion.
          window.lcrHtml2pdfOverride = () => {
            throw new Error("Unexpected conversion of invalid signature");
          };
          try {
            await fixture.generateLeasePdf(
              { ...base, signatureBase64: value },
              "en",
            );
          } catch {
            pdfRejected = true;
          }
          const version = fixture.createLeaseDocumentVersion(
            "20000000-0000-4000-8000-000000000001",
            () => "50000000-0000-4000-8000-000000000001",
          );
          try {
            await fixture.uploadSignature(version, value);
          } catch {
            uploadRejected = true;
          }
          assert(
            renderRejected && pdfRejected && uploadRejected,
            "Invalid signature accepted by a public entrypoint",
          );
          assert(
            offscreenAppends === 0 && fixture.uploadCalls.length === 0,
            "Invalid signature reached DOM/storage side effect",
          );
        } finally {
          document.body.appendChild = original;
          delete window.lcrHtml2pdfOverride;
        }
      },
    );
  }
  if (pdf) {
    for (const locale of ["en", "es"]) {
      await check(
        `${locale} actual PDF conversion and sink cleanup`,
        async () => {
          const original = document.body.appendChild;
          const containers = [];
          let sinkError;
          document.body.appendChild = function (child) {
            if (child.style?.left === "-9999px") {
              containers.push(child);
              try {
                inspect(child, { signed: true });
              } catch (error) {
                sinkError = error;
              }
            }
            return original.call(this, child);
          };
          let blob;
          try {
            blob = await fixture.generateLeasePdf(base, locale);
          } finally {
            document.body.appendChild = original;
          }
          (window.lcrGeneratedPdfs ||= {})[locale] = blob;
          if (sinkError) throw sinkError;
          assert(
            containers.length === 1 && !containers[0].isConnected,
            "Offscreen PDF container leaked",
          );
          assert(blob instanceof Blob && blob.size > 1000, "Missing PDF blob");
          const content = await blob.text();
          assert(
            content.startsWith("%PDF-") && content.includes("%%EOF"),
            "Invalid PDF envelope",
          );
          assert(
            content.includes("/Producer (jsPDF 4.2.1)"),
            "Generated PDF did not use the patched jsPDF runtime",
          );
          const pages = (content.match(/\/Type\s*\/Page\b/g) || []).length;
          const images = (content.match(/\/Subtype\s*\/Image\b/g) || []).length;
          const raster = window.lcrPdfWorkers.at(-1)?.prop?.canvas;
          const diagnostic = {
            bytes: blob.size,
            pages,
            images,
            canvasWidth: raster?.width ?? null,
            canvasHeight: raster?.height ?? null,
            nonwhiteSamples: 0,
            signatureBlueSamples: 0,
          };
          const assertPdf = (ok, message) => {
            if (!ok) {
              const error = new Error(message);
              error.diagnostic = diagnostic;
              throw error;
            }
          };
          assertPdf(
            pages >= 1 && images >= 1,
            "PDF pages/raster content missing",
          );
          assertPdf(
            raster?.width > 0 && raster?.height > 0,
            "PDF conversion produced an empty canvas",
          );
          const pixels = raster
            .getContext("2d")
            .getImageData(0, 0, raster.width, raster.height).data;
          // Sample every fourth pixel; transparent and white pixels do not count.
          for (let offset = 0; offset < pixels.length; offset += 16) {
            const red = pixels[offset],
              green = pixels[offset + 1],
              blue = pixels[offset + 2],
              alpha = pixels[offset + 3];
            if (alpha > 128 && Math.min(red, green, blue) < 230)
              diagnostic.nonwhiteSamples++;
            // Only the synthetic signature uses navy; contract text is black and its banner red.
            if (alpha > 128 && blue > red + 30 && blue > green + 30)
              diagnostic.signatureBlueSamples++;
          }
          assertPdf(
            diagnostic.nonwhiteSamples > 20,
            "PDF canvas contains no meaningful rendered content",
          );
          assertPdf(
            diagnostic.signatureBlueSamples > 5,
            "Synthetic navy signature missing from PDF canvas",
          );
          assert(
            window.__leaseProbe === 0,
            "Synthetic event executed during PDF generation",
          );
          return { ...diagnostic, type: blob.type };
        },
      );
    }
    await check(
      "PDF failure removes the real offscreen container",
      async () => {
        const original = document.body.appendChild;
        const containers = [];
        document.body.appendChild = function (child) {
          if (child.style?.left === "-9999px") containers.push(child);
          return original.call(this, child);
        };
        window.lcrHtml2pdfOverride = () => ({
          set() {
            return this;
          },
          from() {
            return this;
          },
          outputPdf() {
            return Promise.reject(new Error("Synthetic converter failure"));
          },
        });
        let rejected = false;
        try {
          await fixture.generateLeasePdf(base, "en");
        } catch {
          rejected = true;
        } finally {
          document.body.appendChild = original;
          delete window.lcrHtml2pdfOverride;
        }
        assert(
          rejected && containers.length === 1 && !containers[0].isConnected,
          "Failure cleanup did not run",
        );
      },
    );
  }
  await wait();
  await check("no injection event or unexpected local resource request", () => {
    assert(window.__leaseProbe === 0, "Synthetic injected event executed");
    const unexpected = performance
      .getEntriesByType("resource")
      .filter((entry) => {
        const url = new URL(entry.name, location.href);
        return (
          url.protocol !== "data:" &&
          !["/bundle.js", "/favicon.ico"].includes(url.pathname)
        );
      });
    assert(
      unexpected.length === 0,
      "Unexpected resource request: " +
        unexpected.map((entry) => entry.name).join(", "),
    );
  });
  const report = {
    passed: results.every((item) => item.passed),
    checks: results.length,
    results,
  };
  window.lcrBrowserResults = report;
  document.getElementById("summary").textContent =
    `${report.passed ? "PASS" : "FAIL"}: ${report.checks} checks · ` +
    `${window.innerWidth} × ${window.innerHeight} · EN / es-MX`;
  const preview = document.getElementById("preview");
  preview.replaceChildren();
  for (const locale of ["en", "es"]) {
    const worker = window.lcrPdfWorkers?.find(
      (item) => item.prop?.pdf && item.prop?.canvas,
    );
    const blob = window.lcrGeneratedPdfs?.[locale];
    if (!blob || !worker) continue;
    const link = document.createElement("a");
    link.textContent = `Download synthetic ${locale} PDF`;
    link.href = URL.createObjectURL(blob);
    link.download = `synthetic-lease-${locale}.pdf`;
    preview.appendChild(link);
  }
  const raster = window.lcrPdfWorkers?.find((item) => item.prop?.canvas)?.prop
    .canvas;
  if (raster) {
    const image = document.createElement("img");
    image.alt = "Synthetic lease raster with test signature";
    image.src = raster.toDataURL("image/png");
    preview.appendChild(image);
  }
  document.getElementById("results").textContent = JSON.stringify(
    report,
    null,
    2,
  );
  return report;
}

async function buildBundle() {
  const navigation = await build({
    absWorkingDir: root,
    entryPoints: [
      "node_modules/@react-navigation/core/lib/module/getStateFromPath.js",
    ],
    bundle: true,
    platform: "browser",
    format: "iife",
    globalName: "LcrNavigationRuntime",
    write: false,
  });
  // Avoid the package's prebuilt dist bundle: its embedded dependencies ignore
  // lockfile updates. Match the source entry used by the real lease PDF service.
  const runtime = await build({
    absWorkingDir: root,
    stdin: {
      contents: `import html2pdf from "html2pdf.js/src/index.js";
        import { jsPDF } from "jspdf";
        import DOMPurify from "dompurify";
        export { html2pdf };
        export const versions = { jspdf: jsPDF.version, dompurify: DOMPurify.version };`,
      resolveDir: root,
    },
    bundle: true,
    platform: "browser",
    format: "iife",
    globalName: "LcrPdfRuntime",
    write: false,
  });
  const modules = Object.fromEntries(
    sources.map((name) => [
      name,
      ts.transpileModule(readFileSync(resolve(root, name), "utf8"), {
        fileName: name,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
        },
      }).outputText,
    ]),
  );
  return `${runtime.outputFiles[0].text}\n${navigation.outputFiles[0].text}\n(${browserBootstrap})(${JSON.stringify(modules)});window.runTests=${browserTests};`;
}

const bundle = await buildBundle();
// The server serves an in-memory bundle. Release esbuild's Windows executable
// instead of holding a file lock for the lifetime of the browser fixture.
stop();
if (process.argv.includes("--check")) {
  new Function(bundle);
  console.log(
    JSON.stringify({
      modules: sources.length,
      bundleBytes: Buffer.byteLength(bundle),
      syntax: "passed",
    }),
  );
} else {
  const server = createServer((request, response) => {
    const headers = {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    };
    try {
      if (request.method !== "GET") {
        response.writeHead(405, headers);
        response.end();
        return;
      }
      if (request.url === "/") {
        response.writeHead(200, {
          ...headers,
          "Content-Type": "text/html; charset=utf-8",
        });
        response.end(
          '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lease template browser verification</title><style>body{font-family:system-ui;margin:20px}#summary{font-weight:700}#preview a{display:block;margin:8px 0}#preview img{max-width:100%;width:440px;border:1px solid #ccc}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body><h1>Local lease verification</h1><p>Synthetic data; storage is stubbed.</p><button id="run">Run render and PDF checks</button><p id="summary">Ready</p><div id="preview"></div><details><summary>Check details</summary><pre id="results">Ready</pre></details><script src="/bundle.js"></script><script>document.getElementById("run").onclick=async()=>{try{await window.runTests({pdf:true})}catch(error){document.getElementById("results").textContent="FAILED: "+error.message;document.getElementById("summary").textContent="FAILED: "+error.message}}</script></body></html>',
        );
      } else if (request.url === "/bundle.js") {
        response.writeHead(200, {
          ...headers,
          "Content-Type": "application/javascript; charset=utf-8",
        });
        response.end(bundle);
      } else {
        response.writeHead(404, headers);
        response.end();
      }
    } catch {
      response.writeHead(500, headers);
      response.end("Fixture unavailable");
    }
  });
  server.listen(8765, "127.0.0.1", () =>
    console.log(
      "Lease browser fixture ready: http://127.0.0.1:8765 (no remote services)",
    ),
  );
}
