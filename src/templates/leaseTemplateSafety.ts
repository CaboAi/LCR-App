export const MAX_SIGNATURE_BYTES = 1024 * 1024;
export const MAX_SIGNATURE_DIMENSION = 4096;
export const MAX_SIGNATURE_PIXELS = 4 * 1024 * 1024;

export function escapeLeaseText(value: string | number): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return String(value).replace(/[&<>"']/g, (character) => entities[character]);
}

export function parseLeaseSignaturePng(value: string): {
  dataUrl: string;
  bytes: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
} {
  const invalid = () => new Error("Invalid lease signature image");
  const prefix = "data:image/png;base64,";
  if (typeof value !== "string" || !value.startsWith(prefix)) throw invalid();
  const encoded = value.slice(prefix.length);
  if (
    !encoded ||
    encoded.length % 4 !== 0 ||
    encoded.length > Math.ceil(MAX_SIGNATURE_BYTES / 3) * 4 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
  )
    throw invalid();
  let decoded: string;
  try {
    decoded = atob(encoded);
  } catch {
    throw invalid();
  }
  if (
    decoded.length > MAX_SIGNATURE_BYTES ||
    decoded.length < 45 ||
    btoa(decoded) !== encoded
  )
    throw invalid();
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
  const magic = [137, 80, 78, 71, 13, 10, 26, 10];
  if (magic.some((byte, index) => bytes[index] !== byte)) throw invalid();
  const view = new DataView(bytes.buffer);
  const width = view.getUint32(16),
    height = view.getUint32(20);
  const validDepths: Record<number, number[]> = {
    0: [1, 2, 4, 8, 16],
    2: [8, 16],
    3: [1, 2, 4, 8],
    4: [8, 16],
    6: [8, 16],
  };
  if (
    view.getUint32(8) !== 13 ||
    String.fromCharCode(...bytes.subarray(12, 16)) !== "IHDR" ||
    !width ||
    !height ||
    width > MAX_SIGNATURE_DIMENSION ||
    height > MAX_SIGNATURE_DIMENSION ||
    width * height > MAX_SIGNATURE_PIXELS ||
    !validDepths[bytes[25]]?.includes(bytes[24]) ||
    bytes[26] !== 0 ||
    bytes[27] !== 0 ||
    bytes[28] > 1
  )
    throw invalid();

  // Bound the PNG envelope; decoding compressed pixels and verifying CRCs is left to the image decoder.
  let offset = 33,
    imageBytes = 0,
    imageEnded = false,
    palette = false;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const end = offset + 12 + length;
    if (
      end > bytes.length ||
      !/^[A-Za-z]{4}$/.test(type) ||
      type === "IHDR" ||
      ["acTL", "fcTL", "fdAT"].includes(type)
    )
      throw invalid();
    if (type === "IEND") {
      if (
        length !== 0 ||
        imageBytes === 0 ||
        end !== bytes.length ||
        (bytes[25] === 3 && !palette)
      )
        throw invalid();
      return { dataUrl: value, bytes, width, height };
    }
    if (type === "IDAT") {
      if (imageEnded) throw invalid();
      imageBytes += length;
    } else {
      if (imageBytes > 0) imageEnded = true;
      if (type === "PLTE") {
        if (
          palette ||
          imageBytes > 0 ||
          length === 0 ||
          length > 768 ||
          length % 3 !== 0
        )
          throw invalid();
        palette = true;
      } else if (type[0] === type[0].toUpperCase()) throw invalid();
    }
    offset = end;
  }
  throw invalid();
}
