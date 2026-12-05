import "server-only";
import { sniffImageType } from "@/features/admin/image-upload";
import { MAX_DESIGN_BYTES, type DesignMime } from "./design-schema";

/**
 * A creator's design file, checked on the server: the real type comes from the bytes (the
 * browser's type and file name are not trusted), pixel size read from the header for PNG, JPEG
 * and WebP (SVG and PDF have none). The file is stored privately and never shown on the site.
 */
const EXTENSIONS: Record<DesignMime, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "application/pdf": "pdf",
};

export type DesignFile = { bytes: Uint8Array; mime: DesignMime; extension: string; name: string; size: number; width: number | null; height: number | null };
export type DesignFileError = "file_required" | "file_too_large" | "file_type";

// TextDecoder drops a leading byte-order mark itself.
function isSvg(bytes: Uint8Array): boolean {
  const head = new TextDecoder("utf-8", { fatal: false }).decode(bytes.slice(0, 1024)).trimStart().toLowerCase();
  return head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"));
}

/** Pixel size from the file header (PNG, JPEG, WebP); null when unknown. */
export function dimensions(bytes: Uint8Array, mime: string): { width: number | null; height: number | null } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const none = { width: null, height: null };
  try {
    if (mime === "image/png" && bytes.length >= 24) return { width: view.getUint32(16), height: view.getUint32(20) };
    if (mime === "image/webp" && bytes.length >= 30) {
      const chunk = String.fromCharCode(...bytes.slice(12, 16));
      if (chunk === "VP8X") return { width: 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16)), height: 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16)) };
      if (chunk === "VP8 ") return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
      if (chunk === "VP8L") {
        const b = view.getUint32(21, true);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
      return none;
    }
    if (mime === "image/jpeg") {
      let offset = 2;
      while (offset + 9 < bytes.length) {
        if (bytes[offset] !== 0xff) return none;
        const marker = bytes[offset + 1]!;
        const length = view.getUint16(offset + 2);
        // SOF0–SOF15 except DHT (C4), JPG (C8) and DAC (CC).
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
        }
        offset += 2 + length;
      }
    }
  } catch {
    return none;
  }
  return none;
}

export async function checkDesignFile(value: FormDataEntryValue | null): Promise<DesignFile | DesignFileError> {
  if (!(value instanceof File) || value.size === 0) return "file_required";
  if (value.size > MAX_DESIGN_BYTES) return "file_too_large";
  const bytes = new Uint8Array(await value.arrayBuffer());
  const image = sniffImageType(bytes);
  const mime: DesignMime | null =
    image && image !== "image/avif" ? image : String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-" ? "application/pdf" : isSvg(bytes) ? "image/svg+xml" : null;
  if (!mime) return "file_type";
  const extension = EXTENSIONS[mime];
  const name = value.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 200) || `design.${extension}`;
  const { width, height } = dimensions(bytes, mime);
  const valid = (n: number | null) => (n !== null && n >= 1 && n <= 100000 ? n : null);
  return { bytes, mime, extension, name, size: value.size, width: valid(width), height: valid(height) };
}
