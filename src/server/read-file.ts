import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PDFiumLibrary } from "@hyzyla/pdfium";
import sharp from "sharp";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { parseReceiptQr, type Receipt } from "@/lib/receipt";

export type FileType = "application/pdf" | "image/jpeg" | "image/png" | "image/webp";

const MAX_PAGES = 5;
const MAX_SIDE = 3000;
const MAX_PIXELS = 50_000_000;

/** Decides the type by content. The name and type sent by the browser are ignored. */
export function detectFileType(bytes: Buffer): FileType | null {
  if (bytes.subarray(0, 1024).includes("%PDF-")) return "application/pdf";
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

let zxingReady = false;
function prepareZxing() {
  if (zxingReady) return;
  // Read from disk: by default the library downloads this file from a CDN.
  const wasm = readFileSync(path.join(process.cwd(), "node_modules/zxing-wasm/dist/reader/zxing_reader.wasm"));
  prepareZXingModule({ overrides: { wasmBinary: new Uint8Array(wasm).buffer } });
  zxingReady = true;
}

type Pixels = { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };

async function findReceipt(pixels: Pixels): Promise<Receipt | null> {
  prepareZxing();
  const codes = await readBarcodes({ ...pixels, colorSpace: "srgb" } as ImageData, {
    formats: ["QRCode"],
    tryHarder: true,
    tryRotate: true,
    tryInvert: true,
    tryDownscale: true,
    maxNumberOfSymbols: 8,
  });
  for (const code of codes) {
    const receipt = parseReceiptQr(code.text);
    if (receipt) return receipt;
  }
  return null;
}

async function fromImage(bytes: Buffer) {
  const { data, info } = await sharp(bytes, { limitInputPixels: MAX_PIXELS })
    .rotate() // honours the orientation written by phone cameras
    .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return findReceipt({ data: new Uint8ClampedArray(data), width: info.width, height: info.height });
}

let pdfium: Promise<PDFiumLibrary> | undefined;

async function fromPdf(bytes: Buffer) {
  const library = await (pdfium ??= PDFiumLibrary.init());
  const document = await library.loadDocument(bytes);
  try {
    const pages = Math.min(document.getPageCount(), MAX_PAGES);
    for (let i = 0; i < pages; i++) {
      const page = document.getPage(i);
      const { originalWidth, originalHeight } = page.getOriginalSize();
      const scale = Math.min(3, MAX_SIDE / Math.max(originalWidth, originalHeight));
      const image = await page.render({ scale, render: "bitmap" });
      const receipt = await findReceipt({
        data: new Uint8ClampedArray(image.data),
        width: image.width,
        height: image.height,
      });
      page.close();
      if (receipt) return receipt;
    }
    return null;
  } finally {
    document.destroy();
  }
}

/** Looks for the invoice QR. Unreadable files simply have no receipt. */
export async function readReceipt(bytes: Buffer, type: FileType): Promise<Receipt | null> {
  try {
    return type === "application/pdf" ? await fromPdf(bytes) : await fromImage(bytes);
  } catch (error) {
    // No file contents or names here: they are personal data.
    console.warn("Could not read an uploaded file", error instanceof Error ? error.name : "");
    return null;
  }
}
