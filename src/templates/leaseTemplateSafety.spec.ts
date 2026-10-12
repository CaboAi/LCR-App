import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import {
  escapeLeaseText,
  parseLeaseSignaturePng,
  MAX_SIGNATURE_BYTES,
  MAX_SIGNATURE_DIMENSION,
  MAX_SIGNATURE_PIXELS,
} from "./leaseTemplateSafety";

// The PNG fixture is generated independently with real zlib bytes and CRCs.
// Mutants exercise envelope validation; these tests do not claim a full decoder.
const magic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
function chunk(type: string, data: Uint8Array = Buffer.alloc(0)): Buffer {
  const name = Buffer.from(type, "ascii");
  const content = Buffer.concat([name, data]);
  let crc = 0xffffffff;
  for (const byte of content) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const header = Buffer.alloc(4);
  header.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([header, content, tail]);
}
function header(
  options: {
    width?: number;
    height?: number;
    depth?: number;
    color?: number;
    compression?: number;
    filter?: number;
    interlace?: number;
  } = {},
): Buffer {
  const bytes = Buffer.alloc(13);
  bytes.writeUInt32BE(options.width ?? 1, 0);
  bytes.writeUInt32BE(options.height ?? 1, 4);
  bytes[8] = options.depth ?? 8;
  bytes[9] = options.color ?? 6;
  bytes[10] = options.compression ?? 0;
  bytes[11] = options.filter ?? 0;
  bytes[12] = options.interlace ?? 0;
  return bytes;
}
const ihdr = chunk("IHDR", header());
const idat = chunk("IDAT", deflateSync(Buffer.from([0, 0, 0, 0, 255])));
const iend = chunk("IEND");
const png = Buffer.concat([magic, ihdr, idat, iend]);
const dataUrl = (bytes: Uint8Array) =>
  `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
const valid = dataUrl(png);

function cappedPng(): Buffer {
  const text = Buffer.alloc(MAX_SIGNATURE_BYTES - png.length - 12, 97);
  text.set(Buffer.from("Comment\0", "ascii"));
  return Buffer.concat([magic, ihdr, chunk("tEXt", text), idat, iend]);
}

test("signature accepts a real PNG at the byte cap without recursive base64 validation", () => {
  const nearCap = cappedPng();
  assert.equal(nearCap.length, MAX_SIGNATURE_BYTES);
  const result = parseLeaseSignaturePng(dataUrl(nearCap));
  assert.equal(result.bytes.length, MAX_SIGNATURE_BYTES);
  assert.deepEqual(Buffer.from(result.bytes), nearCap);
  assert.equal(result.width, 1);
  assert.equal(result.height, 1);
});

test("signature rejects malformed base64 at the byte cap with a generic error", () => {
  const nearCap = dataUrl(cappedPng());
  assert.throws(
    () => parseLeaseSignaturePng(`${nearCap.slice(0, -1)}!`),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.ok(!(error instanceof RangeError));
      assert.equal(error.message, "Invalid lease signature image");
      return true;
    },
  );
});

for (const [type, size] of [
  ["acTL", 8],
  ["fcTL", 26],
  ["fdAT", 8],
  ["ABCD", 0],
] as const) {
  test(`signature envelope rejects unsupported ${type} chunk`, () => {
    const bytes = Buffer.concat([
      magic,
      ihdr,
      chunk(type, Buffer.alloc(size)),
      idat,
      iend,
    ]);
    assert.throws(() => parseLeaseSignaturePng(dataUrl(bytes)));
  });
}

for (const [input, output] of [
  ["<&>\"'", "&lt;&amp;&gt;&quot;&#39;"],
  ["&lt;script&gt; &amp;", "&amp;lt;script&amp;gt; &amp;amp;"],
  ["José Núñez — Los Cabos", "José Núñez — Los Cabos"],
  [12, "12"],
  [0, "0"],
  ["", ""],
] as const) {
  test(`lease text escapes ${JSON.stringify(input)} without decoding entities`, () => {
    assert.equal(escapeLeaseText(input), output);
  });
}

test("signature limits remain bounded to the agreed browser envelope", () => {
  assert.equal(MAX_SIGNATURE_BYTES, 1024 * 1024);
  assert.equal(MAX_SIGNATURE_DIMENSION, 4096);
  assert.equal(MAX_SIGNATURE_PIXELS, 4 * 1024 * 1024);
});
test("signature accepts canonical real 1px PNG and returns the original bytes", () => {
  const result = parseLeaseSignaturePng(valid);
  assert.equal(result.dataUrl, valid);
  assert.deepEqual(Buffer.from(result.bytes), png);
  assert.equal(result.width, 1);
  assert.equal(result.height, 1);
  assert.ok(result.bytes instanceof Uint8Array);
});

for (const [label, value] of [
  ["empty", ""],
  ["external", "https://synthetic.invalid/signature.png"],
  ["protocol relative", "//synthetic.invalid/signature.png"],
  ["SVG", "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="],
  ["HTML", "data:text/html;base64,PHNjcmlwdD4="],
  ["wrong MIME", valid.replace("image/png", "image/jpeg")],
  ["uppercase MIME", valid.replace("image/png", "IMAGE/PNG")],
  ["parameter", valid.replace(";base64", ";charset=utf-8;base64")],
  ["URL encoded", "data:image/png,%89PNG"],
  ["leading whitespace", ` ${valid}`],
  ["trailing newline", `${valid}\n`],
  ["base64 whitespace", valid.replace(",", ", ")],
  ["invalid alphabet", valid.replace(/.$/, "!")],
  ["missing padding", valid.replace(/=+$/, "")],
  ["extra padding", `${valid}=`],
  ["attribute injection", `${valid}\" onerror=\"alert(1)`],
] as const) {
  test(`signature rejects ${label}`, () =>
    assert.throws(() => parseLeaseSignaturePng(value)));
}
// A nonzero unused base64 pad bit decodes to the same bytes, but is not canonical.
test("signature rejects noncanonical base64 pad bits", () => {
  const bytes = Buffer.concat([
    png,
    Buffer.alloc((1 - (png.length % 3) + 3) % 3),
  ]);
  const canonical = bytes.toString("base64");
  assert.ok(canonical.endsWith("=="));
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const index = canonical.length - 3;
  const altered =
    canonical.slice(0, index) +
    alphabet[alphabet.indexOf(canonical[index]) + 1] +
    "==";
  assert.deepEqual(Buffer.from(altered, "base64"), bytes);
  assert.throws(() =>
    parseLeaseSignaturePng(`data:image/png;base64,${altered}`),
  );
});

for (const [label, bytes] of [
  ["wrong magic", Buffer.concat([Buffer.alloc(8), ihdr, idat, iend])],
  ["magic only", magic],
  ["truncated header", png.subarray(0, 20)],
  [
    "short IHDR",
    Buffer.concat([magic, chunk("IHDR", header().subarray(0, 12)), idat, iend]),
  ],
  ["IHDR not first", Buffer.concat([magic, chunk("tEXt"), ihdr, idat, iend])],
  ["repeated IHDR", Buffer.concat([magic, ihdr, ihdr, idat, iend])],
  ["missing IDAT", Buffer.concat([magic, ihdr, iend])],
  ["empty IDAT", Buffer.concat([magic, ihdr, chunk("IDAT"), iend])],
  ["missing IEND", Buffer.concat([magic, ihdr, idat])],
  [
    "nonempty IEND",
    Buffer.concat([magic, ihdr, idat, chunk("IEND", Buffer.from([0]))]),
  ],
  ["trailing bytes", Buffer.concat([png, Buffer.from([0])])],
  ["truncated final CRC", png.subarray(0, png.length - 1)],
  [
    "chunk length exceeds input",
    Buffer.concat([
      magic,
      ihdr,
      Buffer.from([255, 255, 255, 255]),
      Buffer.from("IDAT"),
      iend,
    ]),
  ],
  [
    "oversize",
    Buffer.concat([
      magic,
      ihdr,
      chunk("tEXt", Buffer.alloc(MAX_SIGNATURE_BYTES)),
      idat,
      iend,
    ]),
  ],
] as const) {
  test(`signature envelope rejects ${label}`, () =>
    assert.throws(() => parseLeaseSignaturePng(dataUrl(bytes))));
}

for (const [label, options] of [
  ["zero width", { width: 0 }],
  ["zero height", { height: 0 }],
  ["width limit", { width: MAX_SIGNATURE_DIMENSION + 1 }],
  ["height limit", { height: MAX_SIGNATURE_DIMENSION + 1 }],
  ["pixel limit", { width: 2049, height: 2048 }],
  ["huge unsigned dimensions", { width: 0xffffffff, height: 0xffffffff }],
  ["zero bit depth", { depth: 0 }],
  ["invalid bit depth", { depth: 3 }],
  ["truecolor low depth", { depth: 4, color: 2 }],
  ["indexed sixteen bit", { depth: 16, color: 3 }],
  ["gray alpha low depth", { depth: 4, color: 4 }],
  ["rgba low depth", { depth: 4, color: 6 }],
  ["invalid color", { color: 5 }],
  ["compression", { compression: 1 }],
  ["filter", { filter: 1 }],
  ["interlace", { interlace: 2 }],
] as const) {
  test(`signature IHDR rejects ${label}`, () => {
    assert.throws(() =>
      parseLeaseSignaturePng(
        dataUrl(
          Buffer.concat([magic, chunk("IHDR", header(options)), idat, iend]),
        ),
      ),
    );
  });
}
