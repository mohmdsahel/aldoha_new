import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Admin-uploaded product photography, stored as files under the persistent
 * `data/` volume (bind-mounted in production) and served back through
 * `/api/product-image/<sku>`.
 *
 * Nothing is generated here: if a product has no uploaded image the catalogue
 * keeps the neutral placeholder.
 */

const MIME_EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
const EXTENSION_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

const MAX_BYTES = 6 * 1024 * 1024;

export const uploadsDir = () =>
  resolve(process.cwd(), process.env["UPLOADS_DIR"]?.trim() || "data/uploads/products");

/** Map of SKU -> stored file name for every product that has an uploaded image. */
export const loadImageIndex = (): Map<string, string> => {
  const dir = uploadsDir();
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return new Map();
  }
  const index = new Map<string, string>();
  for (const entry of entries) {
    const dot = entry.lastIndexOf(".");
    if (dot <= 0) continue;
    const sku = entry.slice(0, dot);
    const ext = entry.slice(dot + 1).toLowerCase();
    if (EXTENSION_MIME[ext]) index.set(sku, entry);
  }
  return index;
};

export const productImageUrl = (sku: string) => `/api/product-image/${encodeURIComponent(sku)}`;

export const productImageMime = (fileName: string): string => {
  const ext = fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase();
  return EXTENSION_MIME[ext] ?? "application/octet-stream";
};

export const readProductImage = (sku: string): { bytes: Buffer; mime: string } | null => {
  const fileName = loadImageIndex().get(sku);
  if (!fileName) return null;
  try {
    return { bytes: readFileSync(resolve(uploadsDir(), fileName)), mime: productImageMime(fileName) };
  } catch {
    return null;
  }
};

export const saveProductImage = (sku: string, mime: string, base64: string): void => {
  const ext = MIME_EXTENSION[mime.toLowerCase()];
  if (!ext) throw new Error("Unsupported image type. Use JPEG, PNG, WebP, GIF or AVIF.");
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length === 0) throw new Error("The uploaded image was empty.");
  if (bytes.length > MAX_BYTES) throw new Error("The image is larger than 6 MB.");
  const dir = uploadsDir();
  mkdirSync(dir, { recursive: true });
  // Remove any previous file for this SKU so one SKU maps to exactly one image.
  for (const fileName of loadImageIndex().values()) {
    if (fileName.slice(0, fileName.lastIndexOf(".")) === sku) {
      try {
        unlinkSync(resolve(dir, fileName));
      } catch {
        // Ignore — it will be overwritten below.
      }
    }
  }
  writeFileSync(resolve(dir, `${sku}.${ext}`), bytes);
};

export const deleteProductImage = (sku: string): void => {
  const dir = uploadsDir();
  const fileName = loadImageIndex().get(sku);
  if (!fileName) return;
  try {
    unlinkSync(resolve(dir, fileName));
  } catch {
    // Already gone.
  }
};
